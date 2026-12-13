import {T,V,Q,U,TAU,rnd,clamp,smooth,mix,shader,disposeTree,magic} from './core.js';
const {sin,cos,exp,pow,sqrt,abs,min,max}=Math;
const mat=new T.Matrix4(),q=Q(),rgb=new T.Color(),v=V(),v2=V(),tmp=V(),scale=V(),up=V(0,1,0),front=V(0,0,1);
const fire=[1,.38,.058],ice=[.26,.69,1],amethyst=[.907,.34,1],gold=[1,.745,.255];
function vec(s=1){return V(rnd(-s,s),rnd(-s,s),rnd(-s,s))}
function pool(array,item,limit){if(array.length>=limit)array.shift();array.push(item);return item}
function expired(array,fn){
 let end=0;
 for(let i=0;i<array.length;i++){let t=array[i];if(!fn(t))array[end++]=t}
 array.length=end
}
function colour(a,j){return rgb.setRGB(a[0]*j,a[1]*j,a[2]*j)}
function instanced(root,g,m,n){
 let mesh=new T.InstancedMesh(g,m,n);
 mesh.frustumCulled=false;mesh.count=0;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 mesh.setColorAt(0,new T.Color());mesh.instanceColor.setUsage(T.DynamicDrawUsage);
 root.add(mesh);return mesh
}
function draw(mesh,p,s,r,c,i=1){
 if(mesh.count>=mesh.instanceMatrix.count)return;
 mesh.setMatrixAt(mesh.count,mat.compose(p,r,s));mesh.setColorAt(mesh.count++,colour(c,i));
 mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
}
function quads(root,n,frag,assets,add=false){
 const geom=new T.InstancedBufferGeometry(),g=new T.PlaneGeometry();
 geom.setIndex(g.index);geom.setAttribute('position',g.attributes.position);geom.setAttribute('uv',g.attributes.uv);
 const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4),b=a.clone(),c=a.clone();
 for(const [key,attr] of [['center',a],['params',b],['tint',c]])geom.setAttribute(key,attr.setUsage(T.DynamicDrawUsage));
 const m=shader(`
 attribute vec4 center,params,tint;
 varying vec2 xy;
 varying vec4 attr,shade;
 void main(){
   xy=uv;attr=params;shade=tint;
   vec4 viewP=viewMatrix*vec4(center.xyz,1.);
   float a=params.x,cs=cos(a),sn=sin(a);
   viewP.xy+=mat2(cs,sn,-sn,cs)*position.xy*center.w;
   gl_Position=projectionMatrix*viewP;
 }
 `,`
 varying vec2 xy;
 varying vec4 attr,shade;
 uniform sampler2D smoke;
 `+frag,{smoke:U(assets.get('billows'))},{transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending});
 const mesh=new T.Mesh(geom,m);geom.instanceCount=0;mesh.frustumCulled=false;mesh.renderOrder=add?19:14;root.add(mesh);
 return {mesh,clear(){geom.instanceCount=0},add(p,size,rotation,k,f,dust,color,alpha){
  let i=geom.instanceCount;if(i>=n||alpha<.006||size<.001)return;
  a.setXYZW(i,p.x,p.y,p.z,size);b.setXYZW(i,rotation,k,f,dust);c.setXYZW(i,color[0],color[1],color[2],alpha);
  geom.instanceCount++;a.needsUpdate=b.needsUpdate=c.needsUpdate=true
 }}
}
const smokeFrag=`
 void main(){
  vec2 index=vec2(mod(attr.y,4.),3.-floor(attr.y/4.));
  vec4 data=texture2D(smoke,(index+.016+xy*.968)*.25);
  float a=data.a*shade.a;
  if(a<.014)discard;
  float heat=attr.z;
  float core=clamp((data.g-.55)*1.48+.49*data.b+heat*1.412-.735,0.,1.28);
  vec3 ash=mix(vec3(.069,.06,.056),vec3(.434,.402,.348),data.r*.94+data.b*.14);
  ash=mix(ash,mix(vec3(.34,.31,.24),vec3(.82,.737,.57),data.r),attr.w);
  if(attr.w<-.3)ash=mix(vec3(.31,.38,.47),vec3(.91,.945,.935),data.r);
  vec3 hot=shade.rgb*vec3(1.77,1.36,1.04)*min(1.3,core*1.51)+vec3(.77,.775,.315)*smoothstep(.56,1.22,core)*1.37;
  vec3 c=mix(ash,hot,smoothstep(.0,.372,core));
  gl_FragColor=vec4(c,a);
 }
`;
const glowFrag=`
 void main(){
  vec2 dp=xy*2.-1.;
  float d=length(dp);
  float light=pow(max(0.,1.-d),3.);
  if(attr.y==1.)light+=.64*exp(-abs(dp.x*dp.y)*53.)*(1.-smoothstep(.18,.91,d));
  if(attr.y==2.)light=exp(-abs(d-.64)*46.);
  gl_FragColor=vec4(shade.rgb,shade.a*light);
 }
`;
// Damage breaks off rough, chamfered masonry. Build one chipped block
// and share it across all flying and settled fragments.
function rubbleGeometry(){
 const pos=[],corners=[],planes=new Map();
 for(let i=0;i<8;i++){
   const cuts=[.083,.19,.136,.058,.267,.157,.216,.124];
   const base=[0,1,2].map(j=>((i>>j)&1)-.5);
   const face=[];
   for(let k=0;k<3;k++){
     const p=V(...base);p.setComponent(k,base[k]*(1-2*cuts[i]));
     face.push(p);
     for(let a=0;a<3;a++)if(k!==a){
       const key=a*2+((i>>a)&1);
       if(!planes.has(key))planes.set(key,[]);
       planes.get(key).push(p)
     }
   }
   corners.push(face)
 }
 for(const poly of [...planes.values(),...corners]){
   const mid=poly.reduce((m,p)=>m.add(p),V()).multiplyScalar(1/poly.length);
   const n=mid.clone().normalize(),x=poly[0].clone().sub(mid).normalize(),y=V().crossVectors(n,x);
   const angle=p=>{const d=p.clone().sub(mid);return Math.atan2(d.dot(y),d.dot(x))};
   poly.sort((a,b)=>angle(a)-angle(b));
   for(let j=1;j<poly.length-1;j++)for(let p of [poly[0],poly[j],poly[j+1]])pos.push(...p.toArray())
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();return geo
}
const solidV=`
 varying vec3 c;
 varying vec2 detail;
 void main(){
   vec3 n=normalize(mat3(instanceMatrix)*normal);
   vec3 d=abs(normal);
   detail=(d.x>d.z&&d.x>d.y?position.yz:d.z>d.y?position.xy:position.xz)*.47+fract(.153*instanceMatrix[0].xy);
   c=instanceColor*(.64+.46*max(0.,dot(n,normalize(vec3(.7,.65,-.31))))+.12*n.y);
   #ifdef WOOL
    c*=color;
   #endif
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }
`,solidF=`varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}`;
const gritF=`
 varying vec3 c;
 varying vec2 detail;
 uniform sampler2D grit;
 void main(){
   vec3 stone=texture2D(grit,detail).rgb;
   float mineral=dot(stone,vec3(.29,.53,.18));
   gl_FragColor=vec4(c*(.298+1.498*min(mineral,.82)),1.);
 }`;
function ram(){
 const pos=[],normal=[],color=[];
 function ball(x,y,z,w,h,d,c,rot=0){
   const g=new T.SphereGeometry(1,7,5).scale(w,h,d).rotateX(rot).translate(x,y,z).toNonIndexed();
   pos.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);
   for(let i=0;i<g.attributes.position.count;i++)color.push(...c);g.dispose()
 }
 let wool=[1.06,1.04,.97],black=[.145,.124,.111];
 ball(0,.22,0,.55,.476,.731,wool);
 for(let i=0;i<10;i++){
  const a=TAU*i/10;
  ball(sin(a)*.38,.334,.563*cos(a),.205,.278,.198,wool)
 }
 ball(0,.386,.676,.245,.296,.31,black,.21);ball(0,.622,.586,.292,.182,.23,wool);
 for(let sign of [1,-1]){
  ball(sign*.278,.482,.637,.158,.073,.096,black);
  ball(sign*.12,.418,.932,.057,.071,.053,wool);
  ball(sign*.12,.418,.978,.027,.034,.021,[.04,.04,.04]);
  for(let end of [-1,1])ball(sign*.262,-.204,end*.374,.087,.32,.094,black,-.15*end)
 }
 const g=new T.BufferGeometry();
 for(let [n,d] of [['position',pos],['normal',normal],['color',color]])g.setAttribute(n,new T.Float32BufferAttribute(d,3));
 return g
}
export class Effects{
 constructor(scene,assets,clock,sound,notify){
  this.lean=false;this.pressure=0;this.comboUntil=0;
  this.root=new T.Group();scene.add(this.root);
  this.sound=sound;this.clock=clock;this.notify=notify;this.eye=V(0,13,0);
  this.puffs=quads(this.root,184,smokeFrag,assets);
  this.gleam=quads(this.root,242,glowFrag,assets,true);
  const debris=shader(solidV,gritF,{grit:U(assets.get('rock_face_03'))});
  this.stones=instanced(this.root,new T.DodecahedronGeometry(.59,0),debris,496);
  this.blocks=instanced(this.root,rubbleGeometry(),debris,380);
  this.sheep=instanced(this.root,ram(),shader(solidV,solidF,{},{vertexColors:true,defines:{WOOL:1}}),10);
  this.sparks=instanced(this.root,new T.OctahedronGeometry(.5,0),shader(`
    varying vec3 light;
    void main(){light=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
  `,`varying vec3 light;void main(){gl_FragColor=vec4(light,1.);}`,{},{transparent:true,depthWrite:false,blending:T.AdditiveBlending}),1720);
  this.sparks.renderOrder=16;
  const ring=new T.RingGeometry(.83,1,64).rotateX(-Math.PI/2);
  this.rings=instanced(this.root,ring,shader(`
   varying vec3 c;varying float t;
   void main(){t=length(position.xz);c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
  `,`varying vec3 c;varying float t;void main(){gl_FragColor=vec4(c,smoothstep(.834,.983,t)*(1.-smoothstep(.972,1.,t)));}`,{},{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),16);
  this.rings.renderOrder=15;
  this.ephemera=[];this.clear()
 }
 get now(){return this.clock.value}
 clear(){
  for(let key of ['flares','dust','particles','debris','rubble','ringsFX','light','arcs','events','herd','meteors','embers'])this[key]=[];
  this.tally=0;this.best=0;this.streak=0;this.last=-10;this.total=0;this.extra=0;this.flock=false;this.comboUntil=0;this.linkTick=0;this.splash=0;this.vent=0;
  this.puffs.clear();this.gleam.clear();
  for(let m of [this.stones,this.blocks,this.sparks,this.sheep,this.rings])m.count=0
 }
 setWorld(world){this.world=world;this.clear();this.sound.zone(world.c.id)}
 after(delay,callback){this.events.push({at:this.now+delay,callback})}
 flare(p,s,color,life=.38,brightness=1.16,kind=0){pool(this.flares,{p:p.clone(),s,color,time:this.now,life,brightness:brightness*(this.gentle?.27:1),kind},192)}
 point(p,size,color,intensity=1,kind=0){this.gleam.add(p,size,0,kind,0,0,color,intensity)}
 lightAt(p,r,color,duration=.64){
  pool(this.light,{p:p.clone(),r:r*(this.gentle?.23:1),color,life:duration,t:this.now},3)
 }
 plume(p,dir,s,color,life,heat=1,dust=0){
   pool(this.dust,{p:p.clone(),dir,size:s,age:0,life,k:Math.floor(rnd(0,16)),a:rnd(0,TAU),rot:rnd(-.44,.44),color,heat,dust,z:0,dist:0},180)
 }
 spark(p,vel,sz,color=fire,life=1.18,gravity=14,drag=.79){
   if((this.gentle||this.pressure)&&Math.random()>(this.gentle?.33:this.pressure===1?.78:.51))return;
   pool(this.particles,{p:p.clone(),vel,sz,color,life,age:0,gravity,drag},1100)
 }
 rock(p,vel,s,color,block=false,time=3.37,spin=6){
  pool(this.debris,{p:p.clone(),vel,s,c:color,block,life:time,age:0,w:vec(spin),e:new T.Euler(rnd(0,2),rnd(0,5),rnd(0,3)),bounce:0},350)
 }
 fragment(o,p,r,power,collapse){
  if(o.kind==='blade'){
   const dir=o.p.clone().sub(p).normalize().multiplyScalar(11).add(vec(5));dir.y+=11;
   this.rock(o.p,dir,o.s.clone(),o.color,true,4.1,4.16);return
  }
  const stone=o.kind==='rock'||o.kind==='cliff'||o.kind==='pillar',b=stone?[.385,.329,.28]:[.453,.435,.389];
  let n=o.kind==='cliff'?19:o.kind==='roof'?11:stone?4:o.s.y>2?2:1;
  if(collapse)n=1;
  if(this.debris.length>240&&Math.random()<.68)return;
  if(this.debris.length>295)n=1;
  const length=clamp(o.s.length()*.209,.154,1.58);
  for(let i=0;i<n;i++){
   const s=length*rnd(.47,1.31),source=o.p.clone().add(vec(length*.56)),dir=source.clone().sub(p).normalize();
   if(collapse)dir.copy(vec(1.48)).setY(rnd(-2,.01));
   else dir.multiplyScalar(rnd(5,16)*(power+.57)).add(vec(4)).y+=rnd(1,12);
   this.rock(source,dir,V(s*1.43,s*.93,s*1.18),b,!stone,rnd(2.13,4.5),collapse?2.06:6.8)
  }
  if(collapse&&this.dust.length<87&&Math.random()<.19)this.plume(o.p,V(rnd(-1,1),2,rnd(-1,1)),6,fire,2.18,0,.78)
 }
 splinters(tree,p){
  const center=V(tree.x,tree.y+tree.h*.48,tree.z);
  for(let i=0;i<7;i++){
   const vel=center.clone().sub(p).normalize().multiplyScalar(7).add(vec(6));vel.y+=10;
   this.rock(center,vel,V(.15,rnd(.31,2.27),.119),[.338,.229,.15],true,3.1,8)
  }
 }
 chain(p){
   this.after(.161,()=>this.blast(p,4.6,.36,1,null,true))
 }
 statue(p,n,type){
  this.sound.chime(n,p);
  for(let i=0;i<38;i++)this.spark(p,vec(16).setY(rnd(6,23)),rnd(.04,.122),gold,rnd(.75,2.16),18,.24);
  this.flare(p,15,gold,.819,1.46,1);
  this.notify('statue',n,type);
  if(n===3){
    this.flock=true;
    this.after(.95,()=>this.notify('flock'));
    const a=Math.atan2(p.x,-p.z);
    for(let i=0;i<9;i++){
     const angle=a*.44+rnd(-.72,.72),d=rnd(17,38);
     this.after(1.1+i*.319,()=>this.ramAt(V(sin(angle)*d,0,-cos(angle)*d)))
    }
  }
 }
 ramAt(p){
   const o={p:p.clone(),v:V(rnd(-2,2),-7,rnd(-2,2)),bounced:false,spin:rnd(-1.5,1.5),yaw:Math.atan2(-p.x,-p.z),age:0};
   o.p.y=max(0,this.world.height(p.x,p.z))+rnd(25,35);
   pool(this.herd,o,10);this.sound.sheep(o.p)
 }
 beam(start,end,color,noise,life=.122,width=.058,branches=0){
   const points=[start.clone()],delta=end.clone().sub(start),n=Math.max(7,Math.ceil(delta.length()*.64));
   for(let i=1;i<n;i++){
     let f=i/n;
     const p=start.clone().lerp(end,f).add(vec(noise*(.35+.65*sin(f*Math.PI))));
     points.push(p);
     if(branches&&Math.random()<.097)this.beam(p,p.clone().add(vec(4)).addScaledVector(delta,.137),color,noise*.69,.119,width*.43)
   }
   points.push(end.clone());
   pool(this.arcs,{points,color,t:this.now,life,width},19)
 }
 link(a,b,progress){
   if(!a||!b||this.now<this.linkTick)return;
   this.linkTick=this.now+.062;
   this.beam(a.p,b.p,gold,.053+.164*progress,.104,.045+.066*progress);
   for(let v of [a,b])this.flare(v.p,1.1+3.6*progress,gold,.157,.739,2)
 }
 fault(a,b){
   this.total++;this.sound.cast(2);
   const d=a.p.distanceTo(b.p),count=clamp(Math.ceil(d/5),3,12),path=[];
   for(let i=0;i<=count;i++){
     let t=i/count,p=a.p.clone().lerp(b.p,t);
     if(i&&i<count){
      const floor=Math.max(0,this.world.height(p.x,p.z));
      p.y=Math.max(floor+.1,p.y-1.109*Math.sin(t*Math.PI));
      if(!this.world.items.some(o=>o.solid&&!o.dead&&o.p.distanceToSquared(p)<(o.r+.65)**2))p.y=floor+.05
     }
     path.push(p)
   }
   this.beam(a.p,b.p,gold,.35,.48,.15,1);
   for(let i=0;i<path.length;i++){
     const p=path[i],edge=i===0||i===count;
     this.after(i*.102,()=>{
       if(i)this.beam(path[i-1],p,gold,.284,.229,.26,1);
       this.blast(p,edge?8.62:5.376,edge?1:.61,3,i===0?a.thing:i===count?b.thing:null,!edge)
     })
   }
 }
 cast(start,hit,dir,mode,strength){
  const p=hit?.p||start.clone().addScaledVector(dir,62),color=magic[mode].rgb;
  this.sound.cast(mode);this.total++;
  this.flare(start,.55,color,.132,.885,1);
  if(!hit){
   this.beam(start,p,color,.056);
   for(let i=0;i<36;i++)this.spark(p,vec(17),rnd(.051,.132),color,1.6,9);
   this.flare(p,15,color,.69,1.437,1);
   this.sound.chime(mode,p);return
  }
  if(mode===0){
   this.beam(start,p,color,.036,.103,.037);
   this.blast(p,4.61+strength*5.99,strength,0,hit.thing)
  }else if(mode===1){
   this.beam(start,p,color,.217,.174,.039,1);
   const candidates=this.world.items.filter(o=>!o.dead&&o.solid&&!o.fall&&o.p.distanceToSquared(p)<705&&o.p.y>.4);
   let last=p;
   const targets=[{p,thing:hit.thing}];
   for(let i=0;i<2+Math.floor(strength*3.1);i++){
     let best,score=1e6;
     for(const obj of candidates){
       let ds=obj.p.distanceToSquared(last);
       if(ds>552||targets.some(t=>t.p.distanceToSquared(obj.p)<42))continue;
       let s=ds+rnd(0,85)-(obj.kind==='gem'?165:0);
       if(score>s){best=obj;score=s}
     }
     if(!best)break;
     last=best.p.clone();targets.push({p:last,thing:best})
   }
   targets.forEach((target,i)=>{
     const at=target.p,from=i===0?at.clone().add(V(-9,52,-3)):targets[i-1].p;
     this.after(i*.13,()=>{
      this.beam(from,at,ice,i===0?.91:.432,.229,.097,1);
      this.blast(at,(i===0?4.62:3.13)+2.24*strength,strength*.84,1,target.thing)
     })
   })
  }else{
   this.beam(start,p,color,.046,.17,.035);
   this.flare(p,7.4,color,.722,1.18,2);
   const n=3+Math.floor(strength*4.05);
   for(let j=0;j<n;j++){
    const angle=j*2.39996,dist=j?sqrt(j)*4.989:0,
      end=p.clone().add(V(sin(angle)*dist,0,cos(angle)*dist));
    if(j)end.y=max(0,this.world.height(end.x,end.z));
    this.after(j*.197,()=>{
      const from=end.clone().add(V(rnd(-27,-9),rnd(34,55),rnd(-12,4)));
      pool(this.meteors,{from,end,p:from.clone(),t:this.now,life:rnd(.48,.66),size:j?.775:1,strength,thing:j?null:hit.thing,tick:0},29)
    })
   }
  }
 }
 blast(p,r,power,mode,thing,chain=false){
   let c=magic[mode]?.rgb||gold,t=this.now;
   const world=this.world,wet=p.y<.34&&world.c.id!==1&&world.height(p.x,p.z)<.04;
   if(mode===3)c=gold;
   const lava=p.y<.45&&world.c.id===1;
   if(wet||lava){
     world.lighting.all.ripples.value[this.splash++%3].set(p.x,p.z,t,r*1.42);
     for(let k=0;k<(this.lean?36:62);k++){
       const a=rnd(0,TAU),h=rnd(.3,1.12),speed=r*(2.2-h*1.76),s=rnd(.024,.119);
       this.spark(p,V(sin(a)*speed,9+h*r*2.7,cos(a)*speed),s,lava?fire:[.457,.722,.838],rnd(.835,2.742),23,.615)
     }
   }
   const height=max(.29,r*.204),center=p.clone().add(V(0,height,0));
   const before=world.rubble+world.treesDown;
   expired(this.rubble,o=>{
    if(o.p.distanceToSquared(p)<r*r*1.453){
     this.rock(o.p,vec(11).setY(rnd(6,15)),o.s,o.c,o.block,2.344,8);
     return true
    }
   });
   world.impact(p,r,power,thing);
   let pieces=world.rubble+world.treesDown-before;
   this.streak=t-this.last<2?this.streak+1:1;this.last=t;this.best=max(this.best,this.streak);
   this.tally+=Math.round((12+pieces*4+power*28)*Math.min(this.streak,10));
   this.notify('impact',pieces,this.streak);
   this.lightAt(center,r*(.29+power*.16),c,.82);
   this.flare(center,r*4.72,c,.358,this.lean&&center.distanceToSquared(this.eye)<80?.54:1.25);
   this.flare(center,r*2.53,[1,.812,.57],.172,this.lean?.923:1.4,1);
   this.sound.strike(p,power,mode,wet);
   pool(this.ringsFX,{p:p.clone().add(V(0,.314,0)),r:r*2.43,t,c:wet?[.68,.92,1]:c},15);
   const sparks=chain?24:Math.floor((62+power*59)*(this.lean?.68:1));
   for(let i=0;i<sparks;i++){
     const velo=vec(r*3.94).setY(rnd(1,r*5.12));
     this.spark(center,velo,rnd(.019,.097),i%3?c:[1,.83,.451],rnd(.346,1.68),rnd(10,25),rnd(.5,1.9))
   }
   for(let i=0;i<(chain?11:26);i++){
     const s=rnd(.087,.623)*sqrt(r/6),dir=vec(r*2.16);
     dir.y=rnd(7,19+power*9);
     this.rock(center,dir,V(s,s*rnd(.6,1.42),s*rnd(.66,1.5)),wet?[.59,.773,.85]:[.271,.208,.164],false,rnd(1.43,3.1),9.56);
   }
   const count=chain?5:(this.lean?8:10)+Math.floor(power*4);
   let frost=wet?-1:world.c.id===2?-.65:0;
   for(let i=0;i<count;i++){
     let angle=i*2.4,dist=r*rnd(.09,.83),rising=r*rnd(.49,1.406);
     let velocity=V(dist*sin(angle),rising,dist*cos(angle));
     this.plume(center.clone().addScaledVector(velocity,.162),velocity,r*rnd(1.15,1.927),c,rnd(1.765,3.91),wet?.39:rnd(.95,1.275),frost)
   }
   for(let j=0;j<(chain?3:this.lean?5:7);j++){
     let a=TAU*j/(chain?3:this.lean?5:7);
     this.plume(p.clone().add(V(0,.455,0)),V(sin(a)*r*1.35,rnd(.764,2.2),cos(a)*r*1.35),r*1.17,c,2.29,.18,wet||world.c.id===2?-1:.77)
   }
   if(!wet&&Math.abs(p.y-world.height(p.x,p.z))<r*1.139)pool(this.embers,{p:p.clone(),r,t,next:t,life:5.6,c},18)
 }
 tick(dt,eye){
   const now=this.now;
   this.eye.copy(eye);this.puffs.clear();this.gleam.clear();
   for(let m of [this.stones,this.blocks,this.sparks,this.sheep,this.rings])m.count=0;
   for(let i=this.events.length-1;i>=0;i--){
    if(now>=this.events[i].at){const [a]=this.events.splice(i,1);a.callback()}
   }
   const world=this.world;
   if(world.c.id===1&&this.vent<now&&this.dust.length<55){
    this.vent=now+rnd(.251,.657);
    let x=rnd(-17,17),z=rnd(-47,-11);
    if(world.height(x,z)<-.28){
     const p=V(x,.23,z);
     this.plume(p,V(.283,2.7,.06),rnd(2.12,4.1),fire,3.24,.65,.043);
     for(let i=0;i<12;i++)this.spark(p,vec(1.763).setY(rnd(1.55,8.14)),rnd(.025,.054),fire,1.547,10,.047);
     this.flare(p,4.47,fire,.491,.734,0)
    }
   }
   expired(this.meteors,o=>{
     let f=clamp((now-o.t)/o.life);
     o.p.copy(o.from).lerp(o.end,f);
     if(f>=1){this.blast(o.end,(4.47+o.strength*2.93)*o.size,o.strength,2,o.thing);return true}
     this.point(o.p,8*o.size,amethyst,2,1);
     draw(this.stones,o.p,scale.setScalar(1.5*o.size),q.setFromAxisAngle(up,now*9),[1.6,.954,1.714]);
     // Draw a continuous core with a tapering wake, independent of frame rate.
     const tail=tmp.subVectors(o.from,o.p),len=Math.min(tail.length(),13.6*o.size);
     if(len>.05){
       tail.normalize();
       q.setFromUnitVectors(front,tail);
       for(let i=0;i<3;i++){
         const w=(1-.286*i)*o.size;
         v.copy(o.p).addScaledVector(tail,len*(i+.33)/3);
         draw(this.sparks,v,scale.set(w,w,len*.71),q,amethyst,1.5-i*.33);
         this.point(v,4.5*w,amethyst,.93-i*.273)
       }
     }
     // Sample smoke by distance so slower devices do not leave gaps.
     const distance=o.from.distanceTo(o.p);
     if(o.trail===undefined)o.trail=0;
     while(o.trail<distance){
       v.lerpVectors(o.from,o.p,o.trail/distance);
       this.plume(v,V(.29,1.06,.11),rnd(4.97,6.79)*o.size,amethyst,.547,.984);
       o.trail+=1.58*o.size
     }
     if(now>o.tick){
       o.tick=now+.047;
       for(let i=0;i<4;i++)this.spark(o.p,vec(5),.069,amethyst,.42,7)
     }
   });
   expired(this.herd,o=>{
     o.age+=dt;o.v.y-=18*dt;o.p.addScaledVector(o.v,dt);
     const h=max(0,world.height(o.p.x,o.p.z));
     if(!o.bounced&&o.p.y<h+1.4){
       o.bounced=true;o.v.y=27;o.v.x=rnd(-10,10);o.v.z-=13;
       this.blast(o.p.clone(),5.1,.6,0);this.sound.sheep(o.p)
     }
     q.setFromEuler(new T.Euler(o.bounced?now*4:sin(o.age*4)*.27,o.yaw,o.age*o.spin*.31));
     draw(this.sheep,o.p,scale.setScalar(2.62),q,[1.21,1.21,1.21]);
     if(o.age>4.05){this.plume(o.p,up,4,gold,.94,.26,-1);return true}
   });
   expired(this.debris,o=>{
     o.age+=dt;
     if(o.age>o.life||o.bounce>=3){
      const h=world.height(o.p.x,o.p.z);
      if(o.s.lengthSq()>.181&&o.s.lengthSq()<7.4&&h>-.056&&o.p.x**2+o.p.z**2>16&&o.bounce>=1){
       o.p.y=h+o.s.y*.093;o.s.multiplyScalar(.817);o.rotation=Q().setFromEuler(o.e);
       pool(this.rubble,o,this.lean?102:174)
      }
      return true
     }
     if(o.bounce<3){
      o.vel.y-=18.4*dt;o.p.addScaledVector(o.vel,dt);
      const floor=world.height(o.p.x,o.p.z)+.24*o.s.y;
      if(o.p.y<floor&&o.vel.y<0){
       o.p.y=floor;o.bounce++;o.vel.multiplyScalar(.481);o.vel.y*=-.773;o.w.multiplyScalar(.49);
       if(o.bounce===1&&o.s.x>.7&&Math.random()>.75&&this.dust.length<82)this.plume(o.p,V(0,3,0),3.7,fire,1.5,0,.7)
      }
      o.e.x+=dt*o.w.x;o.e.y+=dt*o.w.y;o.e.z+=dt*o.w.z;
     }
     let f=clamp((o.life-o.age)*2.5);
     if(o.p.distanceToSquared(eye)<2.6)return;
     draw(o.block?this.blocks:this.stones,o.p,scale.copy(o.s).multiplyScalar(f),q.setFromEuler(o.e),o.c,1+max(0,.43-o.age))
   });
   for(let o of this.rubble){
     o.p.y=world.height(o.p.x,o.p.z)+o.s.y*.12;
     if(o.p.y>.023)draw(o.block?this.blocks:this.stones,o.p,o.s,o.rotation,o.c,.795)
   }
   expired(this.embers,o=>{
     if(now-o.t>o.life)return true;
     if(now<o.next)return;
     o.next=now+rnd(.051,.138);
     let a=rnd(0,TAU),rad=rnd(.362,.839)*o.r,x=o.p.x+sin(a)*rad,z=o.p.z+cos(a)*rad;
     let p=V(x,world.height(x,z)+.218,z);
     if(p.y<.23)return;
     this.spark(p,vec(2).setY(rnd(1.16,5.86)),.051,o.c,rnd(.51,1.384),.6,.45);
     if(this.dust.length<96&&now-o.t<3.1)this.plume(p,V(1.25,2.36,.39),rnd(1.33,3.1),o.c,1.43,1.18,0)
   });
   expired(this.particles,o=>{
    o.age+=dt;if(o.age>=o.life)return true;
    o.vel.y-=o.gravity*dt;o.vel.multiplyScalar(exp(-o.drag*dt));o.p.addScaledVector(o.vel,dt);
    const s=o.sz*clamp((o.life-o.age)*3.5);
    scale.set(s,s,s+o.vel.length()*.032);
    draw(this.sparks,o.p,scale,q.setFromUnitVectors(front,v.copy(o.vel).normalize()),o.color,1.57)
   });
   expired(this.arcs,o=>{
     const a=(now-o.t)/o.life;if(a>1)return true;
     const width=o.width*(1-a*.717);
     for(let i=1;i<o.points.length;i++){
       v.copy(o.points[i-1]);v2.copy(o.points[i]);tmp.subVectors(v2,v);
       const l=tmp.length();v.lerp(v2,.5);
       q.setFromUnitVectors(front,tmp.normalize());
       draw(this.sparks,v,scale.set(width*2.22,width*2.22,l*1.8),q,o.color,1.66);
       if(i%3===0)this.point(v,width*24,o.color,.45*(1-a))
     }
   });
   expired(this.dust,o=>{
     o.age+=dt;if(o.age>=o.life)return true;
     const f=o.age/o.life,d=1-exp(-o.age*2.74);
     o.pos??=V();
     o.pos.copy(o.p).addScaledVector(o.dir,d);o.pos.y+=o.age*.843;o.pos.x+=o.age*1.062;
     o.dist=o.pos.distanceToSquared(eye)
   });
   this.dust.sort((a,b)=>b.dist-a.dist);
   // Transparent effects are fill-rate limited in stereo. Keep the detailed cores,
   // then spend the remaining screen area on the strongest smoke and dust.
   let areaBudget=this.gentle?2.66:this.lean?4.7:20;
   if(this.pressure)areaBudget*=this.pressure===1?.77:.54;
   for(let phase=0;phase<2;phase++)for(let i=this.dust.length-1;i>=0;i--){
     const o=this.dust[i],t=o.age,f=t/o.life;
     if((phase===0)!==(o.heat>.92&&t<.87))continue;
     let size=o.size*(.14+.66*(1-exp(-t*5.62))+.48*f);
     const area=Math.min(1.6,size*size/Math.max(o.dist,.42));
     o.cull=areaBudget<0||o.dist<2.35||f>.964;
     if(!o.cull)areaBudget-=area
   }
   for(let o of this.dust){
     if(o.cull)continue;
     const t=o.age,f=t/o.life,s=o.size*(.14+.66*(1-exp(-t*5.62))+.48*f);
     const alpha=(1-smooth(.313,1,f))*smooth(1.6,s*.55+2.2,sqrt(o.dist))*(o.dust>.5?.626:.95);
     this.puffs.add(o.pos,s,o.a+t*o.rot,o.k,o.heat*exp(-t*1.87)*(this.gentle?.681:1),o.dust,o.color,alpha)
   }
   expired(this.flares,o=>{
     let f=(now-o.time)/o.life;if(f>=1)return true;
     this.point(o.p,o.s*(.76+.44*f),o.color,(1-f)**2*o.brightness,o.kind)
   });
   expired(this.ringsFX,o=>{
     let f=(now-o.t)/.54;if(f>=1)return true;
     draw(this.rings,o.p,scale.setScalar(o.r*(.13+.87*sqrt(f))),q.identity(),o.c,(this.gentle?.242:.786)*(1-f)**2)
   });
   const {blasts,flames}=world.lighting.all;
   for(let i=0;i<3;i++){
    let o=this.light[i];
    if(!o){blasts.value[i].w=0;continue}
    let f=(now-o.t)/o.life;
    blasts.value[i].set(o.p.x,o.p.y,o.p.z,o.r*max(0,1-f)**2);flames.value[i].set(...o.color)
   }
   for(let o of world.props)if(!o.dead)this.point(o.p,o.s.y*1.92,o.color,.415+.117*sin(now*1.68+o.id),0);
 }
}
