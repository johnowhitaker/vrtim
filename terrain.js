import {T,V,fbm,noise,clamp,mix,smooth,random,TAU} from './core.js';

const R=96, N=R*2+1;
const hyp=Math.hypot,sin=Math.sin,cos=Math.cos,exp=Math.exp;
function ridge(x,z,u,v,r,h){
 return h*exp(-((x-u)*(x-u)+(z-v)*(z-v))/(r*r))
}
// The near terrain is a mutable height field. Each sample is one metre apart.
export class Terrain{
 constructor(c,material){
  this.c=c;this.seed=c.id*37.15;this.field=new Float32Array(N*N);this.pixels=new Uint8Array(N*N);
  this.map=new T.DataTexture(this.pixels,N,N,T.RedFormat);
  this.map.minFilter=this.map.magFilter=T.LinearFilter;
  const p=[],indices=[],st=[];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=i-R,z=j-R,h=this.generate(x,z),k=i+j*N;
    this.field[k]=h;this.pixels[k]=clamp((16+h)*4,0,255);
    p.push(x,h,z);
    st.push(0,.947+noise(x*.051+3,z*.051)*.218+noise(x*.314,z*.314)*.085,-120);
    if(i<N-1&&j<N-1)indices.push(k,k+N,k+1,k+1,k+N,k+N+1);
  }
  this.map.needsUpdate=true;
  this.geometry=makeLand(p,indices,st);
  this.mesh=new T.Mesh(this.geometry,material);
  this.far=new T.Mesh(this.mountains(),material);
  this.mesh.frustumCulled=false;
  this.viewer=V(0,this.height(0,0),0);
 }
 generate(x,z){
  const d=hyp(x,z),j=this.seed,mode=this.c.id;
  const f=fbm(x*.036+j,z*.036+j),q=fbm(.081*x-j, .081*z+15),edge=Math.max(Math.abs(x),Math.abs(z));
  let h;
  if(mode===0){
   const valley=x+3+sin(z*.082)*7+q*2;
   h=3.2+6*f+1.69*q+ridge(x,z,18,-47,22,4.3)+ridge(x,z,-42,-22,21,6.6)
      +ridge(x,z,-62,33,20,8)+ridge(x,z,52,21,17,9)-ridge(x,z,8,28,24,7)
      -9.6*exp(-valley*valley*.011)-ridge(x,z,-17,-59,18,5);
   h+=smooth(45,82,d)*(4+9*noise(x*.023,z*.023));
  }else if(mode===1){
   let u=hyp(x*.92+q*3,z+8);
   h=-2.96+f*7.9+q*1.1+exp(-Math.pow((u-54)/15,2))*7.3+ridge(x,z,-20,-19,12,8)
    +ridge(x,z,24,-24,10,8)+ridge(x,z,-14,26,14,7)+ridge(x,z,67,-15,13,13);
   h=mix(h,Math.floor(h*1.2)*.833,.53);
   // Molten rock winds across the caldera floor.
   let path=x+4.1+sin(z*.174+1.88)*6.65+q*1.47;
   h-=ridge(x,z,6,-15,13,3.32)+exp(-path*path*.023)*5.5+ridge(x,z,1,-42,13,4.4);
   h+=ridge(x,z,-4,-32,4.6,7.3);
  }else{
   h=3.6+6.9*f+1.3*q+ridge(x,z,-35,-52,22,7)+ridge(x,z,44,-12,19,13)
    -ridge(x,z,3,-31,27,12)-ridge(x,z,31,36,17,13)+ridge(x,z,-29,29,18,13);
   h+=smooth(38,80,d)*(3.4+10*noise(x*.027,z*.027-9));
  }
  h+=ridge(x,z,0,1,8.6,10);
  h=mix(11.3+q*.32+f*.4,h,smooth(3.4,mode===1?8:10,d));
  h=mix(11.35,h,smooth(1.45,4.05,d));
  return h+smooth(80,96,edge)*Math.max(0,(noise(x*.042,z*.034))*11);
 }
 mountains(){
  const p=[],indices=[],st=[],mode=this.c.id,steps=220,layers=8;
  for(let n=0;n<=layers;n++){
   const dist=96+Math.pow(n/layers,1.13)*77;
   for(let i=0;i<steps;i++){
    const a=i*TAU/steps,dx=sin(a),dz=-cos(a),r=dist/Math.max(Math.abs(dx),Math.abs(dz)),x=r*dx,z=r*dz;
    let h=7+fbm(x*.028,z*.028)*13+smooth(96,151,dist)*4;
    h=mix(this.generate(x,z)-2.6,h,smooth(96,126,dist));
    if(n===0)h-=8;
    if(n===layers)h=-6;
    p.push(x,h,z);st.push(0,.75+noise(x*.025,z*.025)*.381,-100);
    if(n<layers){
      const k=i+n*steps,m=n*steps+(i+1)%steps;
      indices.push(k,m,k+steps,m,m+steps,k+steps)
    }
   }
  }
  return makeLand(p,indices,st)
 }
 height(x,z){
  if(Math.abs(x)>=R||Math.abs(z)>=R)return -3;
  x+=R;z+=R;
  let i=Math.floor(x),j=Math.floor(z),k=j*N+i;
  const p=this.field,u=x-i,v=z-j;
  return u+v<1?p[k]+(p[k+1]-p[k])*u+(p[k+N]-p[k])*v:
   p[k+N+1]+(p[k+N]-p[k+N+1])*(1-u)+(p[k+1]-p[k+N+1])*(1-v)
 }
 scar(x,z,r,depth,now){
  const a=this.geometry.attributes,limit=Math.ceil(r*1.39),h=this.field;
  const ix=Math.floor(x),iz=Math.floor(z);
  let changed=false;
  for(let j=Math.max(-94,iz-limit);j<=Math.min(94,iz+limit);j++)
   for(let i=Math.max(-94,ix-limit);i<=Math.min(94,ix+limit);i++){
    const k=(j+R)*N+i+R,protect=smooth(3.3,6.2,hyp(i,j));
    if(!protect)continue;
    let t=hyp(i-x,j-z)/r;
    t*=1+.137*noise(i*.38,j*.38)+.065*noise(i*1.14,j*1.14);
    if(t>1.19)continue;
    const scoop=Math.pow(Math.max(0,1-t*t),1.62);
    const rim=exp(-Math.pow((t-.93)*8,2))*.112;
    const delta=protect*depth*(rim-scoop)*(1+.14*noise(i*1.5,j*1.72));
    h[k]=Math.max(-14,h[k]+delta);a.position.setY(k,h[k]);
    const burn=(1-smooth(.58,1.175,t))*protect;
    a.stain.setX(k,Math.max(a.stain.getX(k),burn));
    if(burn>.2)a.stain.setZ(k,now);
    this.pixels[k]=clamp((16+h[k])*4,0,255);changed=true
   }
  if(changed){
    // Upload only the affected rows. Three merges overlapping edits when
    // multiple impacts land during the same frame.
    const first=Math.max(0,iz-limit-1+R),last=Math.min(N-1,iz+limit+1+R);
    for(const attr of [a.position,a.stain,a.normal])attr.addUpdateRange(first*N*3,(last-first+1)*N*3);
    a.position.needsUpdate=a.stain.needsUpdate=true;
    // Restrict normal recomputation to the damaged patch.
    for(let j=Math.max(-95,iz-limit-1);j<=Math.min(95,iz+limit+1);j++)
     for(let i=Math.max(-95,ix-limit-1);i<=Math.min(95,ix+limit+1);i++){
       const k=(j+R)*N+i+R,dx=h[k-1]-h[k+1],dz=h[k-N]-h[k+N],len=1/hypot3(dx,2,dz);
       a.normal.setXYZ(k,dx*len,2*len,dz*len)
     }
    a.normal.needsUpdate=true;this.map.needsUpdate=true
  }
 }
 intersect(p,d,range=105){
  let t=3.2,prev=t;
  for(let i=0;i<187&&t<=range;i++){
    const x=p.x+d.x*t,y=p.y+d.y*t,z=p.z+d.z*t;
    if(Math.max(Math.abs(x),Math.abs(z))>93)break;
    let dif=y-Math.max(0,this.height(x,z));
    if(dif<=0){
      for(let k=0;k<7;k++){
        const m=(t+prev)*.5;
        if(p.y+d.y*m>Math.max(0,this.height(p.x+d.x*m,p.z+d.z*m)))prev=m;else t=m
      }
      return t
    }
    prev=t;t+=clamp(dif*.35,.28,1.95)
  }
  return Infinity
 }
}
function hypot3(a,b,c){return Math.sqrt(a*a+b*b+c*c)}
function makeLand(p,i,s){
 let g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('stain',new T.Float32BufferAttribute(s,3));g.setIndex(i);
 g.computeVertexNormals();return g
}
export class Plants{
 constructor(world,material){
  this.world=world;
  const {ground,c}=world,r=random(12500+c.id),p=[],ix=[],uv=[],shade=[],tip=[];
  this.clumps=[];
  const add=(x,y,z,w,h,k,color,tree=false)=>{
   const cl={x,y,z,offset:p.length/3,tree,h,w,k};this.clumps.push(cl);
   const turns=tree?2:1;
   let a=Math.atan2(-x,-z)+r(-.43,.43);
   for(let j=0;j<turns;j++){
    const n=p.length/3,dx=w*cos(a)*.5,dz=-w*sin(a)*.5;
    p.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+h,z+dz,x-dx,y+h,z-dz);
    ix.push(n,n+1,n+2,n,n+2,n+3);
    const l=(k<2?k:k%2+2)*.25+.002,u=l+.246,b=k>=2&&k<4?.502:.002,t=k>=4?.498:.998;
    uv.push(l,b,u,b,u,t,l,t);
    for(let v=0;v<4;v++){
     let f=v<2?(tree?.65:.43):1.17;
     shade.push(f*color[0],f*color[1],f*color[2]);
     tip.push(v<2?0:tree?cl.h*.176:h*.87,0);
    }
    a+=1.45
   }
  };
  if(c.id!==1){
   for(let i=0;i<1920;i++){
    const x=r(-91,91),z=r(-91,91),d=hyp(x,z),y=ground.height(x,z);
    if(y<.42||d<14||world.reserved(x,z,2.2)||noise(x*.058,z*.058)<.21||Math.abs(ground.height(x+1,z)-y)>.84)continue;
    let h=r(3.5,10.5)*(c.id===2?.87:1),a=r(.75,1.23);
    add(x,y-.23-h*.043,z,h*r(.43,.58),h,r()<.74?0:1,[a*.97,a,a*.87],true)
   }
   for(let i=0;i<(c.id===2?460:3800);i++){
    const ang=r(0,TAU),d=1.35+Math.pow(r(),1.76)*66,x=sin(ang)*d,z=cos(ang)*d;
    const y=ground.height(x,z);
    if(y<.3||Math.abs(ground.height(x+.64,z)-y)>.53||noise(x*.316,z*.316)<-.26||world.reserved(x,z,-1))continue;
    const h=r(.25,1.1)*(d<5?.61:1),a=r(.72,1.19);
    const k=r()<.34?(r()<.53?4:5):r()<.07?3:2;
    add(x,y-h*(k===2?.315:.17),z,h*(k===2?1.44:1.27),h,k,[a*1.23,a*1.21,a*.887])
   }
  }
  const g=new T.BufferGeometry();
  for(let [key,data,size] of [['position',p,3],['uv',uv,2],['root',shade,3],['tip',tip,2]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));
  g.setIndex(ix);
  this.mesh=new T.Mesh(g,material);this.mesh.frustumCulled=false
 }
 destroy(p,r,fn){
  const pos=this.mesh.geometry.attributes.position;
  let changed=false;
  for(const t of this.clumps){
    if(t.dead)continue;
    const dx=t.x-p.x,dz=t.z-p.z,dy=Math.max(0,Math.abs(t.y+t.h*.5-p.y)-t.h*.5);
    if(dx*dx+dy*dy+dz*dz>r*r)continue;
    t.dead=true;changed=true;
    for(let i=t.offset;i<t.offset+(t.tree?8:4);i++)pos.setY(i,-70);
    if(t.tree)fn(t)
  }
  if(changed)pos.needsUpdate=true
 }
}
