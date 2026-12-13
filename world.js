import {T,V,Q,U,shader,config,rnd,clamp,mix,smooth,random,noise,TAU,disposeTree} from './core.js';
import {atmosphere} from './weather.js';
import {Terrain,Plants} from './terrain.js';
import {lighting,skyDome,water} from './light.js';
const up=V(0,1,0),m4=new T.Matrix4(),zero=new T.Matrix4().makeScale(0,0,0);
const {sin,cos,hypot,abs,max,min}=Math;
const white=[1,1,1],dark=[.074,.063,.055],gold=[1.14,.727,.219],slate=[.225,.239,.27];
const gray=(v)=>[v,v,v];
function pointed(){
 const p=new T.Shape();
 p.moveTo(-.5,-.5);p.lineTo(.5,-.5);p.lineTo(.5,.16);p.quadraticCurveTo(.46,.37,0,.5);p.quadraticCurveTo(-.46,.37,-.5,.16);p.closePath();
 return new T.ShapeGeometry(p,3)
}
function pennant(){
 const g=new T.PlaneGeometry(1,1,10,4);
 const attr=g.attributes.position;
 for(let i=0;i<attr.count;i++)attr.setX(i,attr.getX(i)-Math.max(0,attr.getX(i)+.5)*(.5-abs(attr.getY(i)))*.48);
 return g
}
function course(){
 const g=new T.BoxGeometry(1,1,1),p=g.attributes.position;
 for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(.87+p.getZ(i)*.26));
 g.computeVertexNormals();return g
}
const cube=new T.Box3(V(-.5,-.5,-.5),V(.5,.5,.5)),ray=new T.Ray(),v=V(),v2=V(),inv=Q();
const tint=new T.Color();
export class World{
 constructor(id,assets,clock,fx){
  this.c=config[id];this.assets=assets;this.clock=clock;this.fx=fx;
  this.root=new T.Group();
  this.surface=new T.Scene();this.root.add(this.surface);
  this.depthCamera=new T.OrthographicCamera(-93,93,93,-93,.5,362);
  this.target=new T.WebGLRenderTarget(2048,2048);
  this.target.depthTexture=new T.DepthTexture(2048,2048,T.UnsignedIntType);
  this.depthMaterial=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  this.plantDepth=new T.MeshBasicMaterial({map:assets.get('flora'),alphaTest:.46,side:T.DoubleSide,colorWrite:false});
  this.lighting=lighting(this.c,assets,this.target,this.depthCamera,clock);
  this.ground=new Terrain(this.c,this.lighting.land);
  this.surface.add(this.ground.mesh);
  this.weather=atmosphere(this);this.root.add(this.weather);
  this.root.add(this.ground.far,skyDome(this.lighting.all),water(this.lighting.all,assets,this.ground));
  this.batches={};this.mills=[];this.items=[];this.statues=[];this.props=[];this.buildings=[];this.anchors=[];
  this.r=random(967+id*53);this.dirty=true;this.falling=[];this.treesDown=0;this.rubble=0;this.found=0;
  this.build();
  this.plants=new Plants(this,this.lighting.plants);
  this.surface.add(this.plants.mesh);
  this.fillBatches();this.prepareCull()
 }
 get pos(){return this.ground.viewer}
 get time(){return this.clock.value}
 height(x,z){return this.ground.height(x,z)}
 define(name,g,kind,map){
  this.batches[name]={g,mat:this.lighting.solid(kind,map),items:[]}
 }
 piece(name,x,y,z,w,h,d,angle=0,color=white,kind='stone',floor=null,rot=null){
   const b=this.batches[name];
   const q=rot||Q().setFromAxisAngle(up,angle);
   const row={b,name,id:b.items.length,p:V(x,y,z),s:V(w,h,d),q,color,kind,floor,r:hypot(w,h,d)*.5,
    dead:false,solid:!['trim','flag','pin'].includes(kind)};
   this.items.push(row);b.items.push(row);if(floor)floor.parts.push(row);return row
 }
 fillBatches(){
  for(const b of Object.values(this.batches)){
   if(!b.items.length){b.g.dispose();continue}
   const mesh=b.mesh=new T.InstancedMesh(b.g,b.mat,b.items.length);
   mesh.frustumCulled=false;
   for(const o of b.items){
     mesh.setMatrixAt(o.id,m4.compose(o.p,o.q,o.s));mesh.setColorAt(o.id,tint.setRGB(...o.color))
   }
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.surface.add(mesh)
  }
 }
 updateMatrix(o){
  if(o.renderId===-1)return;
  o.b.mesh.setMatrixAt(o.renderId??o.id,o.dead?zero:m4.compose(o.p,o.q,o.s));
  o.b.mesh.instanceMatrix.needsUpdate=true
 }
 // A stereo frame only needs the nearby patches and objects in the combined eye frustum.
 // An expanded margin covers motion between updates. Rebuild the full list for the sun.
 prepareCull(){
  this.frustum=new T.Frustum();this.lastView=Q();this.lastEye=V(0,1e4,0);
  this.tmpSphere=new T.Sphere();this.viewMatrix=new T.Matrix4();
  const land=this.ground.geometry,src=land.index.array;
  this.patchIndex=src.slice();this.patches=[];land.index.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<64;i++)this.patches.push({indices:[],bounds:new T.Box3()});
  const p=land.attributes.position;
  for(let k=0;k<src.length;k+=3){
   let v=src[k],patch=this.patches[Math.min(7,Math.floor((p.getZ(v)+96)/24))*8+Math.min(7,Math.floor((p.getX(v)+96)/24))];
   for(let j=0;j<3;j++){let ix=src[k+j];patch.indices.push(ix);patch.bounds.expandByPoint(v2.fromBufferAttribute(p,ix))}
  }
  for(let patch of this.patches){
   patch.bounds.min.y=-15;patch.bounds.max.y+=5;
   patch.bounds.expandByScalar(3.5+patch.bounds.getCenter(v).length()*.12);
   patch.indices=Uint16Array.from(patch.indices)
  }
 }
 batchView(camera){
  const landing=this.ground.geometry;
  const f=camera?this.frustum:null;
  if(camera){
    camera.matrixWorld.decompose(v,inv,v2);
    if(abs(inv.dot(this.lastView))>.99935&&this.lastEye.distanceToSquared(v)<.175)return;
    this.lastView.copy(inv);this.lastEye.copy(v);
    f.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let change=false,count=0;
    for(let t of this.patches){
      let visible=f.intersectsBox(t.bounds);
      change||=visible!==t.draw;t.draw=visible
    }
    if(change){
     for(let t of this.patches)if(t.draw){
      landing.index.array.set(t.indices,count);count+=t.indices.length
     }
     landing.setDrawRange(0,count);landing.index.needsUpdate=true
    }
  }else{
    this.lastEye.y=1e4;landing.index.array.set(this.patchIndex);
    landing.setDrawRange(0,this.patchIndex.length);landing.index.needsUpdate=true;
    for(let t of this.patches)t.draw=true
  }
  const ball=this.tmpSphere;
  for(let key in this.batches){
   const batch=this.batches[key],mesh=batch.mesh;if(!mesh)continue;
   let n=0;
   for(let o of batch.items){
    if(o.dead)continue;
    if(f){
     ball.center.copy(o.p);ball.radius=o.r+1+o.p.distanceTo(this.lastEye)*.107;
     if(!f.intersectsSphere(ball)){o.renderId=-1;continue}
    }
    mesh.setMatrixAt(n,m4.compose(o.p,o.q,o.s));mesh.setColorAt(n,tint.setRGB(...o.color));o.renderId=n++
   }
   mesh.count=n;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
  }
 }
 reserved(x,z,r=0){return this.anchors.some(p=>(x-p.x)**2+(z-p.z)**2<(p.r+r)**2)}
 build(){
  const {id}=this.c,r=this.r;
  this.define('masonry',new T.BoxGeometry(),'MASON');
  this.define('ringstone',course(),'MASON');
  this.define('flat',new T.BoxGeometry(),'PLAIN');
  this.define('window',pointed(),'PLAIN');
  this.define('lamp',pointed(),'RUNE');
  this.define('roof',new T.ConeGeometry(.5,1,16),'MASON','dark_rock_02');
  this.define('flag',pennant(),'CLOTH');
  this.define('pillar',new T.CylinderGeometry(.455,.5,1,6,1,false),'MASON','dark_rock_02');
  this.define('glint',new T.LatheGeometry([[0,-.5],[.5,-.35],[.46,.257],[0,.5]].map(x=>new T.Vector2(...x)),6).toNonIndexed(),'QUARTZ');
  this.batches.glint.g.computeVertexNormals();
  for(let n=0;n<3;n++)this.define('beast'+n,this.assets.beasts[n],'MARBLE','mossy_rock');
  this.define('finial',new T.SphereGeometry(.5,9,6),'METAL');
  this.define('gold',new T.CylinderGeometry(.5,.5,1,10),'METAL');
  for(let i of [0,1,2,3,4,5,6,7,12,13])this.define('rock'+i,this.assets.shapes[i],'SCAN',id===1?'rock_face_03':'mossy_rock');
  if(id===0){
   this.castle(16,-46,1.0);
   this.mill(-39,-54,2.759,11.6);
   this.tower(-48,-57,2.19,6,false);this.wall(-39,-54,-48,-57,5);
   this.wall(-21,-22,-31,-25,3.8);this.tower(-31,-25,2.1,7,false,true);
   this.circle(-16,-24,6.3,5.2,8);this.circle(8,29,9,8.4,11);
   this.mill(-18,41,2.81,12.5);this.tower(-32,39,3.1,14,true,true);this.tower(32,30,3.3,11,false,true);
   this.bridge(-18,-41,9,-41,6.6,3);
   this.statue(-16,-24,3.45,1.11);this.statue(0,-41,4.84,0,6.65);this.statue(19.4,-25.7,3.62,-.22)
  }else if(id===1){
   for(const [x,z,w,h] of [[-28,-34,6,23],[-44,-49,6,15],[24,-25,5,14],[13,-52,6,21],[1,-71,5,16],[-38,3,5,11],[29,42,7,18],[-26,30,5,15],[2,24,4,10],[52,-4,5,12]])this.columns(x,z,w,h);
   this.circle(-4,-34,11.6,6.3,10);this.circle(-7,47,11,9.3,10);
   for(const [x,z,s] of [[-22,-29,2.6],[19,-46,3.26],[25,-19,2.13],[1,-57,2.36],[-19,25,3.25],[46,10,3.13],[-8,-18,1.916]])this.gem(x,max(0,this.height(x,z)),z,s);
   this.statue(-15,-20,3.6,.81);this.statue(-4,-32,4.83,.12);this.statue(18,-23,3.83,-.36)
  }else{
   this.bridge(-32,-32,30,-32,10.4,6);
   this.tower(-26,-33,3.11,16,true,true);this.tower(27,-33,3.21,14,true,true);
   this.tower(-12,-56,3.79,23,true,true);this.tower(-2,-62,3.08,15,true,true);
   this.tower(-22,-61,2.69,13,true);this.wall(-21,-60,-2,-61,9.6);
   this.mill(42,19,3.48,13.2);this.tower(-38,7,2.69,14,true,true);this.tower(13,36,3.31,15,true,true);this.circle(-16,21,8,8.6,9);
   this.columns(39,23,5.6,12);
   this.statue(-18,-25,4.5,.78,2.16);this.statue(-1,-32,4.58,0,10.65);this.statue(20,-25,4.55,-.18,2.16)
  }
  for(let i=0;i<27;i++){
   let a=r(0,TAU),d=r(35,85),x=sin(a)*d,z=-cos(a)*d,y=this.height(x,z);
   if(y<.55||this.reserved(x,z,6)||Math.abs(x)<13&&z<0)continue;
   if(i<11){
    const h=r(5,14),w=r(13,27);
    this.piece('rock12',x,y+h*.215,z,w,h,w*.41,-a+r(-.26,.26),id===1?[.57,.56,.6]:[.825,.817,.769],'cliff');
   }else if(id===1||z>0)this.gem(x,y,z,1.22)
  }
  for(let i=0;i<500;i++){
   const a=r(0,TAU),d=2.2+Math.pow(r(),1.38)*78,x=d*sin(a),z=d*cos(a),h=this.height(x,z);
   if(h<-.66||this.reserved(x,z,.75))continue;
   const sz=clamp(Math.pow(r(),3)*d*.19,.39,d*.22)*r(.57,1.35),w=sz*r(.8,1.27),b=sz*r(.7,1.51);
   const k=(i%17===0&&d<18)?13:(d<14&&sz>.97?Math.floor(r(6,8)):Math.floor(r(0,6)));
   let v=r(.78,1.19)*(id===1?.6:1);
   let tall=k===13?sz*.35:sz*r(.49,1.03);
   if(d<7)tall=Math.min(tall,.82);
   const o=this.piece('rock'+k,x,h+tall*r(-.12,.2),z,w,tall,b,r(0,TAU),[v,v,v*.98],d<3.5?'pin':'rock');
   o.q.multiply(Q().setFromEuler(new T.Euler(r(-.28,.28),0,r(-.22,.22))));
   if(w<.63)o.solid=false
  }
 }
 floor(building,threshold=1){
  const f={parts:[],threshold,building};building.floors.push(f);return f
 }
 structure(x,z,width){
  const b={x,z,width,base:this.height(x,z),floors:[]};
  this.buildings.push(b);this.anchors.push({x,z,r:width});return b
 }
 castle(x,z,k){
  this.tower(x-6,z+5,3.25*k,13*k,false,true);
  this.tower(x+6,z+5,3.21*k,11*k,false,true);
  this.tower(x-.46,z-3,4.18*k,18.4*k,true,true);
  this.tower(x+8.4,z-6,2.36*k,14*k,true);
  this.tower(x-7.5,z-7,2.48*k,11.6*k,true);
  this.wall(x-7,z+5,x+7,z+5,8.2*k);this.wall(x-6,z+6,x-7.5,z-7,7.5*k);
  this.wall(x+6,z+6,x+8.4,z-6,6.7*k);
  this.wall(x+8,z-6,x-7,z-7,7.6*k);
 }
 tower(x,z,r,tall,roof=false,flag=false){
  const b=this.structure(x,z,r+.31),y=max(0,b.base),n=r>3.6?14:11,hi=y+tall;
  const levels=Math.ceil((tall+3)/2.64),h=(tall+3)/levels;
  const w=2*r*Math.tan(Math.PI/n),rand=this.r;
  let top;
  for(let j=0;j<levels;j++){
   top=this.floor(b,Math.ceil(n*.32));
   const cy=y-3+(j+.5)*h;
   for(let i=0;i<n;i++){
    const a=i*TAU/n,dx=sin(a),dz=cos(a),c=rand(.876,1.16)*(j===0?.64:1);
    this.piece('ringstone',x+dx*(r-.51),cy,z+dz*(r-.51),w*1.06,h,1.11,a,[c,c,c*.985],'stone',top);
    if((j===levels-2||j===levels-4&&i%2===0)&&j>1){
     this.piece('window',x+dx*(r+.062),cy,z+dz*(r+.062),w*.276,h*.667,.05,a,dark,'trim',top);
     if(rand()>.53)this.piece('lamp',x+dx*(r+.069),cy,z+dz*(r+.069),w*.123,h*.482,.05,a,[1,.568,.186],'trim',top)
    }
    if(j===levels-1||j===1||j===levels-3&&r>3){
     this.piece('ringstone',x+dx*(r-.16),cy+h*.391,z+dz*(r-.16),w*1.13,.317,.71,a,gray(1.11),'trim',top)
    }
   }
  }
  if(!roof){
   for(let i=0;i<n;i++){
    const a=i*TAU/n;
    this.piece('masonry',x+(r-.38)*sin(a),hi+.508,z+(r-.38)*cos(a),w*.567,1.11,.931,a,gray(1.08),'stone',top)
   }
  }else{
   const s=this.c.id===2?2.66:2.13;
   this.piece('roof',x,hi+r*s*.5,z,2.32*r,r*s,2.32*r,0,this.c.id===2?[1.14,1.33,1.76]:[.826,1.01,1.28],'roof',top);
   this.piece('gold',x,hi+r*s+.33,z,.117,1.47,.117,0,gold,'trim',top)
  }
  if(flag){
   const fy=hi+(roof?r*(this.c.id===2?2.66:2.13):0);
   this.piece('flat',x,fy+1.912,z,.109,4.53,.109,0,dark,'flag',top);
   this.piece('flag',x+1.693,fy+3.27,z,3.42,1.427,.153,0,this.c.id===2?[.136,.361,.65]:[.807,.083,.048],'flag',top);
   this.piece('finial',x,fy+4.239,z,.285,.35,.285,0,gold,'trim',top)
  }
 }
 mill(x,z,r,tall){
  this.tower(x,z,r,tall,true,false);
  const structure=this.buildings.at(-1),top=structure.floors.at(-1);
  const a=Math.atan2(-x,-z)-.321,frame=Q().setFromAxisAngle(up,a);
  const y=max(structure.base,0)+tall-.512;
  const hub=V(x+(r+1.176)*sin(a),y,z+(r+1.176)*cos(a));
  const wood=[.254,.152,.081],canvas=[.89,.803,.627],boards=[.413,.277,.146];
  this.piece('flat',hub.x-sin(a)*.724,hub.y,hub.z-cos(a)*.724,.673,.66,2.184,a,wood,'stone',top);
  const orn=this.piece('finial',hub.x,hub.y,hub.z,.979,.987,.849,a,gold,'trim',top);
  const shells=[];
  for(let j=0;j<4;j++){
   const base=j*Math.PI/2;
   const add=(x,y,z,w,h,d,col,type)=>{
    const o=this.piece('flat',hub.x,hub.y,hub.z,w,h,d,0,col,type,top);
    o.local=V(x,y,z);o.phase=base;
    shells.push(o)
   };
   let len=r*2.548;
   add(0,len*.5,0,.222,len,.238,wood,'blade');
   add(.719,len*.643,0,1.206,len*.706,.087,canvas,'blade');
   add(1.342,len*.643,0,.141,len*.723,.138,boards,'trim');
   for(let k=0;k<=7;k++)add(.684,len*(.288+k*.101),.059,1.658,.077,.097,boards,'trim')
  }
  this.mills.push({hub,frame,shells,orn});
  this.turnMills(this.time)
 }
 turnMills(t){
  for(const {hub,frame,shells,orn} of this.mills){
   if(orn.dead)continue;
   for(let o of shells){
    if(o.dead)continue;
    o.q.setFromAxisAngle(v.set(0,0,1),o.phase+t*.572+.139).premultiply(frame);
    o.p.copy(o.local).applyQuaternion(o.q).add(hub);
    if(o.b.mesh&&o.renderId!==-1)this.updateMatrix(o)
   }
  }
 }
 wall(x,z,u,v,h){
  let dist=hypot(x-u,z-v),n=Math.ceil(dist/2.7),a=Math.atan2(z-v,u-x);
  const top=max(0,this.height(x,z),this.height(u,v))+h;
  for(let i=0;i<n;i++){
   const f=(i+.5)/n,bx=mix(x,u,f),bz=mix(z,v,f),b=this.structure(bx,bz,1.22),
    base=min(b.base-2,top-2),levels=Math.ceil((top-base)/2.43),step=(top-base)/levels;
   let floor;
   for(let j=0;j<levels;j++){
    floor=this.floor(b);
    this.piece('masonry',bx,base+step*(j+.5),bz,dist/n+.038,step,1.54,a,gray(this.r(.887,1.106)),'stone',floor)
   }
   this.piece('masonry',bx,top+.48,bz,dist/n*.492,.98,1.52,a,white,'trim',floor);
   this.piece('masonry',bx,top-.22,bz,dist/n,.41,1.83,a,white,'trim',floor)
  }
 }
 bridge(x,z,u,v,top,n){
  // Individually supported piers and radial voussoirs.
  const w=(u-x)/n,r=w*.5-.772,y=top-r-1.38;
  for(let i=0;i<=n;i++){
   const px=x+i*w,b=this.structure(px,z,1.62),bottom=Math.min(this.height(px,z)-1.6,-2.6),count=Math.ceil((top-bottom)/2.54),step=(top-bottom)/count;
   let f;
   for(let k=0;k<count;k++){
    f=this.floor(b);this.piece('masonry',px,bottom+step*(k+.5),z,1.78,step,3.62,0,gray(.93),'stone',f)
   }
   this.piece('masonry',px,top+.119,z,2.14,.57,3.96,0,white,'trim',f);
   for(let side of [-1,1]){
    if(!i&&side<0||i===n&&side>0)continue;
    for(let j=0;j<6;j++){
     let a=(j+.5)*Math.PI/12,xc=px+side*(w*.5-(r+.2)*cos(a)),yc=y+(r+.2)*sin(a);
     this.piece('masonry',xc,yc,z,1.273,(r+.85)*.274,3.396,0,gray(.986),'stone',f,Q().setFromAxisAngle(V(0,0,1),-side*a));
     const gap=top-yc-.44;
     if(gap>.26)this.piece('masonry',xc,top-.5-gap*.5,z,1.38,gap,3.127,0,gray(.874),'stone',f);
    }
    const bx=px+side*w*.25;
    this.piece('masonry',bx,top-.2,z,w*.504,.634,3.78,0,white,'stone',f);
    for(let dz of [-1.65,1.65])this.piece('masonry',bx,top+.316,z+dz,w*.5,.69,.426,0,white,'trim',f)
   }
  }
 }
 circle(x,z,r,h,n){
  for(let i=0;i<n;i++){
   const a=i*TAU/n,xx=x+r*sin(a),zz=z+r*cos(a),s=this.r(.834,1.072),b=this.structure(xx,zz,1.2);
   const base=max(0,b.base)-1.43,t=h*s;
   const g=this.floor(b);
   this.piece('rock'+(i%6),xx,base+t*.5,zz,t*.352,t,t*.375,a,gray(.735),'pillar',g);
   if(i%2===0)this.piece('rock'+((i+3)%6),x+r*.92*sin(a+Math.PI/n),base+t*.87,z+r*.92*cos(a+Math.PI/n),r*.872,t*.242,t*.34,a+Math.PI/n,gray(.842),'stone',g)
  }
 }
 columns(x,z,extent,tall){
  let r=this.r;
  for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
   const xx=u*2.25+v*1.125,zz=v*1.946,d=hypot(xx,zz);
   if(d>extent)continue;
   let h=tall*(1-d/extent*.64)*r(.775,1.19)+2.2;
   let b=this.structure(x+xx,z+zz,1.15),f;
   const count=Math.ceil(h/4.8),step=h/count,offset=Math.min(-2,b.base-1);
   for(let l=0;l<count;l++){
    f=this.floor(b);
    this.piece('pillar',x+xx,offset+step*(l+.5),z+zz,2.509,step-.025,2.509,0,gray(r(.735,1.136)),'pillar',f)
   }
  }
 }
 gem(x,y,z,s){
  const tone=this.c.id===1?[1.05,.29,.048]:[.335,.835,.926];
  for(let i=-1;i<=1;i++){
    let h=i===0?s*2.1:s*1.525;
    let o=this.piece('glint',x+i*.467*s,y+h*.285,z+i*.165*s,s*.617,h,s*.69,.45,tone,'gem',null,
       Q().setFromEuler(new T.Euler(.093*i,.72*i,-i*.398-.14)));
    if(i===0)this.props.push(o)
  }
 }
 statue(x,z,h,twist,deck=null){
   const n=this.statues.length;
   const a=Math.atan2(-x,-z)+twist,base=this.height(x,z);
   const y=deck===null?Math.max(base,.2):deck;
   const width=h*.657, tone=this.c.id===1?[.823,.757,.72]:this.c.id===2?[.641,.717,.74]:[.865,.847,.774];
   const w=h*[.515,.735,.708][n],d=h*[.799,.474,.65][n];
   const animal=this.piece('beast'+n,x,y+width*.752+h*.5,z,w,h,d,a,tone,'statue');
   animal.index=n;animal.parts=[];animal.base=base;animal.deck=deck;animal.type=['Horse','Lion','Bull'][n];
   const slab=(bottom,top,diameter,shade)=>{
    const o=this.piece('masonry',x,(bottom+top)*.5,z,width*diameter,top-bottom,width*diameter,a,gray(shade),'pedestal');
    o.owner=animal;animal.parts.push(o)
   };
   if(deck!==null&&deck<3)slab(Math.min(base-2,-3),y,.91,.765);
   slab(deck===null?y-1.487:y-.135,y+width*.116,1.21,1.026);
   slab(y+width*.116,y+width*.583,.892,.823);
   slab(y+width*.583,y+width*.686,1.096,1.2);
   slab(y+width*.686,y+width*.76,1.,.82);
   this.statues.push(animal);this.anchors.push({x,z,r:width*.9})
 }
 shadow(renderer){
  if(!this.dirty)return;
  this.dirty=false;this.batchView(null);
  const old=renderer.getRenderTarget(),inXR=renderer.xr.enabled,clear=renderer.autoClear;
  renderer.xr.enabled=false;
  renderer.setRenderTarget(this.target);renderer.autoClear=true;
  const saved=[];
  for(const m of this.surface.children){
   saved.push(m.material);m.material=m===this.plants.mesh?this.plantDepth:this.depthMaterial
  }
  renderer.render(this.surface,this.depthCamera);
  this.surface.children.forEach((m,i)=>m.material=saved[i]);
  renderer.setRenderTarget(old);
  renderer.xr.enabled=inXR;renderer.autoClear=clear;
 }
 hit(p,d){
  let t=this.ground.intersect(p,d),thing=null;
  const test=(o)=>{
    if(!o.solid||o.dead||o.fall)return;
    v.subVectors(o.p,p);
    const u=v.dot(d);
    if(u<2.5||u>t+o.r)return;
    const rr=v.lengthSq()-u*u,r2=o.r*o.r;
    if(rr>r2)return;
    let at;
    if(o.kind==='gem'){
     at=u-Math.sqrt(r2-rr)*.57
    }else{
     inv.copy(o.q).invert();
     ray.origin.subVectors(p,o.p).applyQuaternion(inv).divide(o.s);
     ray.direction.copy(d).applyQuaternion(inv).divide(o.s);
     if(!ray.intersectBox(cube,v2))return;
     at=v2.sub(ray.origin).multiply(o.s).length()
    }
    if(at>2.9&&at<t){t=at;thing=o}
  };
  for(let o of this.items)test(o);
  for(let a of this.plants.clumps){
   if(!a.tree||a.dead)continue;
   v.set(a.x,a.y+a.h*.57,a.z).sub(p);
   const u=v.dot(d);
   if(u<3||u>=t)continue;
   v.addScaledVector(d,-u);
   if((v.x*v.x+v.z*v.z)/(a.w*a.w*.096)+v.y*v.y/(a.h*a.h*.206)<1){t=u;thing=a}
  }
  if(t===Infinity)return null;
  return {p:p.clone().addScaledVector(d,t),thing,t}
 }
 erase(o){
  if(o.dead)return;
  o.dead=true;this.updateMatrix(o);this.dirty=true
 }
 breakPart(o,p,r,power,collapse=false){
  if(o.dead||o.kind==='pin')return;
  this.erase(o);
  if(o.kind==='pedestal'&&!o.owner.dead){this.breakPart(o.owner,p,r,power,collapse)}
  if(o.kind==='statue'){
   this.found++;this.fx.statue(o.p,this.found,o.type);
   for(let t of o.parts)if(!t.dead){this.erase(t);this.fx.fragment(t,p,r,power,collapse)}
  }
  if(o.kind==='gem'){
   if(this.props.includes(o))this.fx.chain(o.p.clone());return
  }
  if(o.kind==='trim'||o.kind==='flag')return;
  this.rubble++;
  this.fx.fragment(o,p,r,power,collapse)
 }
 impact(p,r,power,thing){
  let ground=this.height(p.x,p.z);
  const reach=abs(p.y-ground);
  if(reach<r*1.16){
    this.ground.scar(p.x,p.z,r*(.99-.19*clamp(reach/r)),r*.566*clamp(1.18-reach/r,.2,1),this.time);this.dirty=true
  }
  const size=r*1.13;
  for(let o of this.items){
   if(o.dead||o.kind==='pin')continue;
   let rr=size+min(r*.44,o.r*.55);
   if(o===thing||o.p.distanceToSquared(p)<rr*rr)this.breakPart(o,p,r,power)
  }
  for(let mill of this.mills){
   if(mill.orn.dead||mill.shells.some(o=>o.dead&&o.kind==='blade')){
    for(let o of mill.shells)if(!o.dead)this.breakPart(o,p,r,power)
   }
  }
  this.plants.destroy(p,r*1.27,t=>{this.treesDown++;this.fx.splinters(t,p)});
  for(let b of this.buildings){
    // Only newly unsupported floors need scheduling. A second hit can
    // take down the surviving base of a previously damaged tower.
    const limit=b.fault??b.floors.length;
    if(limit===0)continue;
    const drop=b.base-this.height(b.x,b.z);
    let level=0;
    for(let f of b.floors){
      if(level>=limit)break;
      let intact=0;
      for(let o of f.parts)if(!o.dead&&o.solid)intact++;
      if(level<(b.fault??limit)&&(intact<f.threshold||drop>max(1.65,b.width*.84)))b.fault=level;
      if(b.fault!==undefined&&level>=b.fault){
        for(let o of f.parts)if(!o.dead&&!o.fall){
          o.fall=this.time+.052*(level-b.fault)+rnd(.02,.259);
          this.falling.push(o)
        }
      }
      level++;
    }
  }
  for(let o of this.statues){
   if(o.dead)continue;
   let unsupported=o.deck===null&&o.base-this.height(o.p.x,o.p.z)>1.15;
   if(o.deck>4){
     unsupported=!this.items.some(t=>!t.dead&&!t.fall&&t.kind==='stone'&&Math.abs(t.p.y-o.deck)<.86&&Math.abs(t.p.z-o.p.z)<1.87&&Math.abs(t.p.x-o.p.x)<t.s.x*.5+1.025)
   }
   if(unsupported)this.breakPart(o,p,r,power,true)
  }
 }
 tick(dt){
  const t=this.time;this.turnMills(t);
  for(let i=this.falling.length-1;i>=0;i--){
   const o=this.falling[i];
   if(t<o.fall)continue;
   if(!o.dead)this.breakPart(o,o.p,1,.28,true);
   this.falling[i]=this.falling[this.falling.length-1];this.falling.pop()
  }
 }
 dispose(){
   disposeTree(this.root);this.target.dispose();this.ground.map.dispose();
   this.depthMaterial.dispose();this.plantDepth.dispose()
 }
}
