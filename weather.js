import {T,V,U,random,TAU,shader} from './core.js';
function makeParticles(c,world){
 const r=random(318),snow=c.id===2,ash=c.id===1,count=snow?1290:ash?480:149;
 const geom=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry();
 geom.index=quad.index;geom.setAttribute('position',quad.attributes.position);
 const data=[];
 for(let i=0;i<count;i++)data.push(r(-1,1),r(-1,1),r(-1,1),r(.235,1));
 geom.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from(data),4));
 geom.instanceCount=count;
 const m=shader(`
  attribute vec4 seed;
  uniform int season;
  uniform float clock;
  varying vec2 point;varying vec4 colour;
  void main(){
   bool cold=season==2,ember=season==1;
   float t=clock,hash=seed.x*160.+seed.y*182.;
   float scale=cold?16.:ember?19.:9.;
   vec3 p=seed.xyz*scale;float w=seed.w;
   p.y+=t*(cold?-1.69:ember?1.34:.24)*(.68+.83*w);
   p.x+=t*(cold?1.43:ember?.915:.583)*(.66+w)+sin(t*1.053+hash)*.49;
   p.z+=sin(t*.79+hash*.48)*.675;
   p=mod(p+scale,scale*2.)-scale;
   float d=length(p);
   float f=smoothstep(1.22,3.75,d)*(1.-smoothstep(.68,1.,d/scale));
   float rad=(cold?.066:ember?.081:.069)*w;
   vec4 vp=viewMatrix*vec4(p+vec3(0.,cold?13.8:11.4,0.),1.);
   float rot=t*w*2.+hash;
   point=position.xy*2.;
   vp.xy+=position.xy*rad*vec2(1.,cold?1.14:1.0);
   if(ember)vp.x+=position.y*rad*.51;
   if(cold)colour=vec4(.91,.957,1.,f*.84);
   else if(ember)colour=vec4(1.,.32+.21*w,.054,f*(.72+.32*sin(rot)));
   else colour=vec4(1.,.904,.583,f*(.51+.44*sin(rot)));
   gl_Position=projectionMatrix*vp;
  }
 `,`
  varying vec2 point;varying vec4 colour;
  void main(){
   float d=dot(point,point);
   gl_FragColor=vec4(colour.rgb,colour.w*(1.-smoothstep(.035,.968,d)));
  }
 `,world.lighting.all,{transparent:true,depthWrite:false,blending:snow?T.NormalBlending:T.AdditiveBlending});
 const mesh=new T.Mesh(geom,m);mesh.frustumCulled=false;mesh.renderOrder=17;return mesh
}
function makeBirds(world){
 const r=random(623),geom=new T.InstancedBufferGeometry(),pos=[],tris=[],bird=[];
 // Body, forked tail and two jointed, tapered wings in local flight coordinates.
 for(let sign of [-1,1]){
   let k=pos.length/3;
   for(let [x,y,z] of [[0,0,.56],[.117,.044,.35],[.09,0,-.29],[0,.07,-.44],[.281,0,-.15],[.483,.12,-.076],[.489,.14,.279],[.932,.157,.065],[1.041,.1,-.265],[.692,.14,-.127],[0,.03,-.18],[.259,-.036,-.59]]){
     pos.push(x*sign,y,z)
   }
   for(let i of [0,1,2,0,2,3,1,2,6,2,4,6,4,5,6,5,7,6,5,7,8,5,8,9,10,3,11])tris.push(k+i)
 }
 for(let i=0;i<13;i++)bird.push(r(-.36,.36)+(i<8?0:2.9),r(38,65),r(22.2,34),r(.68,1.06));
 geom.setIndex(tris);
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('flight',new T.InstancedBufferAttribute(Float32Array.from(bird),4));geom.instanceCount=13;
 const m=shader(`
  uniform float clock;
  uniform vec3 fogColor;
  uniform vec4 blasts[3];
  attribute vec4 flight;
  varying vec3 tint;
  void main(){
   float t=clock;
   float radius=flight.y;
   float a=flight.x-.315+t*.127*(.943+flight.w*.075);
   float rise=sin(clock*.62+radius)*1.1+sin(clock*.278+flight.z)*1.24;
   vec3 center=vec3(sin(a)*radius,flight.z+rise,-cos(a)*radius);
   float wave=.5+.5*cos(t*1.86+radius);
   float wing=(.19+.86*smoothstep(.514,.93,wave))*sin(t*15.682+radius*36.);
   vec3 b=position;
   b.y+=abs(b.x)*wing*.628+b.x*(.153+sin(t*.61+radius)*.188);
   b.y-=smoothstep(.34,1.,abs(b.x))*.17*cos(t*15.682+radius);
   b.x*=1.-abs(wing)*.125;
   b*=flight.w;
   vec3 wp=center+vec3(b.x*sin(a)+b.z*cos(a),b.y,-b.x*cos(a)+b.z*sin(a));
   tint=mix(vec3(.063,.062,.058),fogColor,.134+radius*.0017);
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }
 `,`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,world.lighting.all,{side:T.DoubleSide});
 const mesh=new T.Mesh(geom,m);mesh.frustumCulled=false;return mesh
}
function makeMist(world){
 const geom=new T.InstancedBufferGeometry(),g=new T.PlaneGeometry();
 geom.index=g.index;geom.setAttribute('position',g.attributes.position);geom.setAttribute('uv',g.attributes.uv);
 const seed=[],r=random(654);
 for(let j=0;j<21;j++){
   let a=TAU*j/21,d=r(56,104);
   seed.push(Math.sin(a)*d,r(2.6,12.46),Math.cos(a)*d,r(.684,1.447))
 }
 geom.setAttribute('place',new T.InstancedBufferAttribute(new Float32Array(seed),4));geom.instanceCount=seed.length/4;
 const m=shader(`
   uniform float clock;
   uniform int season;
   attribute vec4 place;
   varying vec2 st;varying float alpha;
   void main(){
    st=(uv*.93+.035+vec2(1.,2.))*.25;
    vec3 p=place.xyz;
    float t=clock*.045*place.w+p.x;
    p.x+=sin(t)*15.;
    p.y+=sin(clock*.134+p.z)*.837;
    vec4 v=viewMatrix*vec4(p,1.);
    v.xy+=position.xy*vec2(47.,season==1?18.:8.)*place.w;
    alpha=(.16+.075*sin(t+place.y))*(season==1?.57:.74);
    gl_Position=projectionMatrix*v;
   }
 `,`
   uniform sampler2D billows;
   uniform vec3 fogColor;
   varying float alpha;varying vec2 st;
   void main(){
    vec4 tex=texture2D(billows,st);
    gl_FragColor=vec4(fogColor*1.17,alpha*tex.a*tex.g);
   }
 `,{...world.lighting.all,billows:U(world.assets.get('billows'))},{transparent:true,depthWrite:false});
 const mesh=new T.Mesh(geom,m);mesh.frustumCulled=false;mesh.renderOrder=7;
 return mesh
}
export function atmosphere(world){
 let group=new T.Group();
 group.add(makeMist(world),makeParticles(world.c,world));
 if(world.c.id!==1)group.add(makeBirds(world));
 return group
}
