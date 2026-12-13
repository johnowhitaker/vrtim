import {T,V,U,shader} from './core.js';

export const skyFunctions=`
uniform sampler2D skyMap,ridgeMap;
uniform float offset;
uniform int season;
uniform vec3 sun,fogColor;
vec3 skyColor(vec3 d){
  vec2 uv=vec2(atan(d.x,-d.z)*0.15915494+offset,asin(clamp(d.y,-1.,1.))*.31831+.5);
  vec3 sky=texture2D(skyMap,uv).rgb;
  if(season==1)sky=sky*vec3(1.095,.78,.66)+vec3(.051,.013,.026);
  if(season==2)sky=sky*vec3(.92,.995,1.05);
  float s=clamp(dot(d,sun),0.,1.);
  vec3 c=mix(fogColor,sky,smoothstep(-.06,.048,d.y)) + vec3(1.,.815,.52)*pow(s,16.)*.125;
  float u=uv.x-offset+(season==0?.400:.50);
  float a=(uv.y-.5)*2.666667+.15625;
  vec4 ridge=texture2D(ridgeMap,vec2(u,clamp(a,.001,.999)));
  return mix(c,ridge.rgb,ridge.a*smoothstep(-.19,-.034,d.y));
}
`;
const globals=`
uniform float clock;
uniform vec3 sun,ambient,glow,fogColor;
uniform float air;
uniform int season;
uniform sampler2D depthMap;
uniform bool economy;
uniform mat4 depthMatrix;
uniform vec4 blasts[3];uniform vec3 flames[3];
varying vec3 wp,vn;
varying vec3 shadeUV;
varying vec3 col;
varying vec2 st;
`;
const light=globals+`
float shadow(){
 vec3 v=shadeUV;
 if(max(abs(v.x-.5),abs(v.y-.5))>.496||v.z>=1.||v.z<=0.)return 1.;
 float base=v.z-.00023;
 if(economy)return step(base,texture2D(depthMap,v.xy).r);
 float size=.00038;
 float a=step(base,texture2D(depthMap,v.xy+size*vec2(-.74,.42)).r);
 a+=step(base,texture2D(depthMap,v.xy+size*vec2(.38,.78)).r);
 a+=step(base,texture2D(depthMap,v.xy+size*vec2(.84,-.48)).r);
 a+=step(base,texture2D(depthMap,v.xy+size*vec2(-.41,-.88)).r);
 return .25*a;
}
vec3 mist(vec3 rgb){
 vec3 toEye=cameraPosition-wp;
 float dist=length(toEye);
 float horizon=clamp(dot(-toEye/max(.01,dist),sun),.0,1.);
 float depth=dist*air*max(.63,1.-.019*wp.y);
 float m=1.-exp(-depth*mix(.65,1.5,smoothstep(55.,350.,dist)));
 vec3 fog=fogColor+vec3(.165,.105,.048)*pow(horizon,6.);
 if(season==1)rgb+=vec3(.27,.067,.009)*exp(-max(0.,wp.y)*.338)*(1.-min(1.,dist*.005));
 return mix(rgb,fog,m);
}
vec3 burst(vec3 n){
 vec3 f=vec3(0.);
 for(int i=0;i<3;i++){
  vec3 r=blasts[i].xyz-wp;
  f+=flames[i]*blasts[i].w*(.36+.64*max(0.,dot(n,normalize(r))))/(1.+dot(r,r)*.039);
 }
 return f;
}
vec3 lit(vec3 albedo,vec3 N,float occ){
 vec3 n=normalize(N);
 float diffuse=max(dot(n,sun),0.);
 float sh=shadow();
 vec3 factor=ambient*(.74+.28*n.y)*mix(.86,1.,sh)+glow*pow(diffuse,.79)*sh;
 if(season==1)factor+=vec3(1.57,.294,.018)*exp(-max(wp.y,0.)*.32)*(.71-.35*n.y);
 return albedo*factor*occ + burst(n)*(albedo+.19);
}
`;
const vertEnd=`
 vec3 p=wp+.115*vn+.054*sun;
 shadeUV=(depthMatrix*vec4(p,1.)).xyz*.5+.5;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}
`;
const landVert=globals+`
attribute vec3 stain;
void main(){
 wp=position;vn=normal;col=stain;st=wp.xz;
`+vertEnd;
const landFrag=light+`
uniform sampler2D meadow,meadowN,cliff,cliffN,earth;
uniform vec3 tint,rockTint;
void main(){
 vec3 n=normalize(vn);
 vec2 uv=st*.119;
 vec2 uv2=vec2((wp.x+wp.z*.35)*.09,(wp.z*.57+wp.y)*.155);
 uv2.x+=wp.y*.037;
 vec3 soil=texture2D(earth,uv*.46).rgb;
 vec3 broad=texture2D(meadow,uv*.26).rgb;
 vec3 turf=texture2D(meadow,uv).rgb*tint;
 vec3 rock=texture2D(cliff,uv2).rgb*rockTint;
 vec3 nd=texture2D(meadowN,uv).rgb-.5;
 vec3 nr=texture2D(cliffN,uv2).rgb-.5;
 float slope=1.-n.y;
 float scatter=soil.r+soil.g-.66;
 float stone=smoothstep(.117,.428,slope+scatter*.19+(1.-col.y)*.226);
 if(season==2)stone=smoothstep(.18,.47,slope+scatter*.25);
 float bare=clamp(col.x,0.,1.);
 vec3 grass=mix(turf,soil,.16+smoothstep(.71,1.1,scatter)*.32);
 grass*=clamp(vec3(.78)+broad*.65,vec3(.73),vec3(1.19))*col.y;
 vec3 c=mix(grass,rock,stone);
 n=normalize(n+mix(vec3(nd.x,.0,-nd.y)*.79,vec3(nr.x,nr.y,nr.x*.3)*1.23,stone));
 float scar=smoothstep(.12,.87,bare+(soil.r-.4)*.56);
 vec3 burnt=(rock*.69+soil*.31)*vec3(.32,.265,.234);
 c=mix(c,burnt,scar);
 c*=mix(.66,1.,smoothstep(-.14,.76,wp.y));
 float heat=clamp(1.-(clock-col.z)*.16,.0,1.)*scar;
 vec3 fire=vec3(1.,.232,.011)*heat*heat*(.21+smoothstep(.43,.60,rock.g+soil.r*.22)*.85);
 gl_FragColor=vec4(mist(lit(c,n,1.-bare*.11)+fire),1.);
}
`;
const solidVert=globals+`
void main(){
 mat4 M=modelMatrix*instanceMatrix;
 mat3 m=mat3(M);
 vec3 s=vec3(length(m[0]),length(m[1]),length(m[2]));
 vn=normalize(m*(normal/(s*s)));
 col=instanceColor;
 st=uv;
 vec3 a=position;
 #ifdef MASON
   vec3 scale=s*(1.-abs(normal));
   st=uv*vec2(abs(normal.x)>.5?s.z:s.x,abs(normal.y)>.5?s.z:s.y)*.26+vec2(.18,.27)*M[3].xz;
 #endif
 #ifdef CLOTH
   a.z+=sin(uv.x*6.+clock*3.+M[3].x)*uv.x*1.6+uv.x*.82;
   a.y+=cos(uv.x*4.+clock*3.+M[3].z)*uv.x*.057;
 #endif
 wp=(M*vec4(a,1.)).xyz;
`+vertEnd;
const solidFrag=light+`
uniform sampler2D baseMap,nMap;
void main(){
 vec3 n=normalize(vn),v=normalize(cameraPosition-wp),base=col;
 #ifdef SCAN
   vec3 weight=pow(abs(n),vec3(5.));
   weight/=max(.001,weight.x+weight.y+weight.z);
   vec3 q=wp*.194;
   vec3 bd=texture2D(baseMap,q.xy).rgb*weight.z+texture2D(baseMap,q.zy).rgb*weight.x+texture2D(baseMap,q.xz).rgb*weight.y;
   vec3 bump=texture2D(nMap,q.xy+q.z*.153).rgb-.5;
   n=normalize(n+vec3(bump.xy,bump.x)*.61);
   base*=bd;
   if(season==2)base=mix(base,vec3(.817,.845,.88),smoothstep(.317,.717,n.y+bd.g*.15));
 #endif
 #ifdef MASON
   vec3 bd=texture2D(baseMap,st).rgb;
   vec3 q=texture2D(nMap,st).rgb*2.-1.;
   vec3 dx=dFdx(wp),dy=dFdy(wp);
   vec2 ds=dFdx(st),dt=dFdy(st);
   vec3 r=cross(dy,n),t=cross(n,dx);
   vec3 T=r*ds.x+t*dt.x, B=r*ds.y+t*dt.y;
   float scale=inversesqrt(max(1.e-10,max(dot(T,T),dot(B,B))));
   n=normalize(n*q.z+(T*q.x+B*q.y)*scale*.78);
   base*=bd;
   #ifdef MASON
   float grout=.78+.22*smoothstep(.0,.034,min(min(fract(st.x*4.),1.-fract(st.x*4.)),min(fract(st.y*3.),1.-fract(st.y*3.))));
   base*=grout;
   #endif
   if(season==2)base=mix(base,vec3(.86,.87,.91),smoothstep(.625,.894,n.y+bd.g*.15));
 #endif
 #ifdef MARBLE
   vec3 grain=texture2D(baseMap,wp.xy*.297+wp.z*.135).rgb;
   float patina=smoothstep(.369,.66,grain.g+n.y*.153);
   base=col*mix(vec3(.94,.916,.864),vec3(.644,.706,.594),patina*.74)*(.677+.623*grain.g)*(.321+.679*st.x);
   if(season==2)base=mix(base,vec3(.835,.87,.924),smoothstep(.458,.762,n.y+grain.g*.15));
 #endif
 #ifdef CLOTH
   float key=abs(st.x-.5)*.68+abs(st.y-.5);
   base=mix(base,vec3(1.,.769,.36),max(1.-step(.022,abs(key-.157)),step(.455,abs(st.y-.5))));
   base*=.84+.16*sin(clock*3.+st.x*6.);
   n=gl_FrontFacing?n:-n;
 #endif
 vec3 res=lit(base,n,1.);
 #ifdef MARBLE
   res+=vec3(.23,.199,.144)*pow(1.-max(0.,dot(n,v)),3.);
   res+=base*vec3(.18,.15,.132)*max(dot(n,v),0.);
 #endif
 #ifdef METAL
   float rim=pow(1.-max(0.,dot(n,v)),2.);
   res+=vec3(1.,.71,.28)*(.18+rim*.73+pow(max(0.,dot(normalize(v+sun),n)),24.)*1.74);
 #endif
 #ifdef QUARTZ
   float rim=pow(1.-max(0.,dot(n,v)),2.);
   vec3 reflectSky=vec3(.89,.973,1.)*max(0.,reflect(-v,n).y);
   float vein=pow(abs(cos(wp.y*3.+wp.x*1.13+wp.z*2.46)),17.);
   res=col*(.43+.45*max(0.,dot(n,sun))+.085*sin(clock*3.+wp.z)+vein*.12+n.y*.32)+.37*reflectSky+col*rim*.514;
 #endif
 #ifdef RUNE
   float rim=pow(1.-max(0.,dot(n,v)),2.);
   res=col*(.95+.21*sin(clock*2.+wp.y*3.))+vec3(1.,.8,.5)*rim;
 #endif
 gl_FragColor=vec4(mist(res),1.);
}
`;
const plantsVert=globals+`
attribute vec3 root;
attribute vec2 tip;
void main(){
 st=uv;col=root;
 vec3 a=position;
 a.x+=tip.x*(sin(clock*1.84+position.x*.64+position.z*.53)*.115+cos(clock*2.66+position.x*.71)*.039);
 wp=a;
 vn=vec3(0.,1.,0.);
`+vertEnd;
const plantsFrag=light+`
uniform sampler2D atlas;
void main(){
 vec4 leaf=texture2D(atlas,st);
 if(leaf.a<.345)discard;
 vec3 rgb=leaf.rgb*col*(ambient*.74+glow*(.18+.67*shadow()))+burst(vn)*.39;
 if(season==2)rgb=mix(rgb,vec3(.745,.811,.925),smoothstep(.19,.35,leaf.g)*.73);
 gl_FragColor=vec4(mist(rgb),1.);
}
`;
export function lighting(c,assets,target,depthCamera,clock){
 const sun=V(...c.sun).normalize();
 depthCamera.position.copy(sun).multiplyScalar(185);depthCamera.lookAt(0,0,0);depthCamera.updateMatrixWorld();
 const all={
  economy:U(false),sun:U(sun),ridgeMap:U(assets.get('ridge'+c.id)),skyMap:U(assets.get('sky'+c.id)),season:U(c.id),offset:U(c.sky),
  fogColor:U(V(...c.fog)),air:U(c.density),ambient:U(V(...c.ambient)),glow:U(V(...c.glow)),
  depthMap:U(target.depthTexture),depthMatrix:U(new T.Matrix4().multiplyMatrices(depthCamera.projectionMatrix,depthCamera.matrixWorldInverse)),
  clock,ripples:U([0,1,2].map(()=>new T.Vector4(0,0,-80,1))),blasts:U([0,1,2].map(()=>new T.Vector4(0,0,0,0))),flames:U([V(),V(),V()])
 };
 const get=n=>U(assets.get(n));
 const land=shader(landVert,landFrag,{...all,meadow:get(c.grass),meadowN:get(c.grass+'_n'),cliff:get(c.stone),cliffN:get(c.stone+'_n'),earth:get(c.dirt),tint:U(V(...c.tint)),rockTint:U(V(...c.stoneTint))});
 const solids={};
 function solid(def,tex='castle_brick_01'){
  const name=def+tex;
  return solids[name]??=shader(solidVert,solidFrag,{...all,baseMap:get(tex),nMap:get(tex+'_n')},{defines:{[def]:1},side:(def==='CLOTH'||tex==='coastal_cliff_02')?T.DoubleSide:T.FrontSide});
 }
 const plants=shader(plantsVert,plantsFrag,{...all,atlas:get('flora')},{side:T.DoubleSide});
 return {all,land,solid,plants}
}
export function skyDome(vars){
 const sky=new T.Mesh(new T.SphereGeometry(720,40,24),shader(`
 varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position.z=gl_Position.w*.999999;}
 `,skyFunctions+`
 varying vec3 dir;
 void main(){gl_FragColor=vec4(skyColor(normalize(dir)),1.);}
 `,vars,{side:T.BackSide,depthWrite:false}));
 sky.frustumCulled=false;sky.renderOrder=5;
 return sky
}
export function water(vars,assets,ground){
 const m=shader(`
 varying vec3 wp;
 void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
 `,skyFunctions+`
 uniform sampler2D waves,heights,magma;
 uniform vec4 ripples[3];
 uniform vec3 sea;
 uniform float clock;
 uniform vec4 blasts[3];uniform vec3 flames[3];
 varying vec3 wp;
 void main(){
  vec3 v=normalize(cameraPosition-wp);float dist=length(cameraPosition-wp);
  vec2 flow=wp.xz*vec2(.042,.089);
  float tm=clock*.018;
  vec2 d=texture2D(waves,flow+vec2(tm,-tm*.72)).rg+texture2D(waves,flow*.665-vec2(tm,.57*tm)).rg-1.;
  float foamRing=0.;
  for(int i=0;i<3;i++){
    vec4 r=ripples[i];
    float age=clock-r.z;
    if(age>=0.&&age<3.6){
      vec2 radial=wp.xz-r.xy;
      float s=length(radial);
      float front=s-r.w*(.26+1.06*sqrt(age));
      float shape=smoothstep(-4.1,-.87,front)*(1.-smoothstep(-.19,1.02,front))*(1.-smoothstep(.18,3.43,age));
      d+=sin(front*5.2+age*6.6)*shape*.469*radial/max(.12,s);
      foamRing+=shape*(.29+.47*smoothstep(-.21,.37,d.x));
    }
  }
  vec3 n=normalize(vec3(d.x*.473,1.,d.y*.624));
  vec3 refl=reflect(-v,n);
  float shine=pow(max(dot(refl,sun),0.),96.);
  float fres=pow(1.-max(0.,dot(v,n)),3.);
  vec2 hp=wp.xz/192.+.5;
  float depth=16.-texture2D(heights,hp*(192./193.)+(.5/193.)).r*64.;
  float foam=clamp(1.-depth*1.71+d.y*1.85,.0,1.)*step(max(abs(hp.x-.5),abs(hp.y-.5)),.5);
  vec3 c;
  if(season==1){
    vec3 rock=texture2D(waves,wp.xz*.029+d*.025+tm*.084).rgb;
    vec2 p=wp.xz*vec2(.046,.028);
    vec3 pool=texture2D(magma,p+tm*vec2(.189,.44)+d*.014).rgb;
    float energy=pool.r+.064*sin(2.*clock+pool.b*15.)+.095*pool.g;
    vec3 crust=vec3(.119,.074,.084)+rock.r*.107;
    vec3 liquid=mix(vec3(.61,.027,.008),vec3(1.25,.214,.012),smoothstep(.14,.54,energy));
    liquid+=vec3(.078,.673,.16)*smoothstep(.507,1.18,energy);
    c=mix(crust,liquid,smoothstep(.13,.31,energy))+foam*vec3(.34,.195,.04);
    c+=vec3(.14,.095,.058)*fres;
  }else{
    vec3 sky=skyColor(refl);
    c=mix(sea,sky,.18+.76*fres)+shine*vec3(1.,.84,.63)+foam*vec3(.36,.415,.39);
  }
  for(int i=0;i<3;i++){
    vec3 r=blasts[i].xyz-wp;
    c+=flames[i]*blasts[i].w*(.3+max(0.,dot(n,normalize(r))))/(1.+dot(r,r)*.04);
  }
  c+=foamRing*(season==1?vec3(.9,.35,.13):vec3(.6,.74,.74));
  gl_FragColor=vec4(mix(c,fogColor,1.-exp(-dist*.006)),1.);
 }
 `,{...vars,sea:U(V(...ground.c.sea)),waves:U(assets.get('dark_rock_02_n')),magma:U(assets.get('magma')||assets.get('dark_rock_02')),heights:U(ground.map)});
 const surface=new T.Mesh(new T.PlaneGeometry(1300,1300).rotateX(-Math.PI/2),m);
 surface.renderOrder=2;return surface
}
