import * as T from './lib/three.module.min.js';
export {T};
export const V=(...a)=>new T.Vector3(...a), Q=()=>new T.Quaternion(), TAU=Math.PI*2;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
export const rnd=(a=0,b=1)=>mix(a,b,Math.random());
export function random(seed){return (a=0,b=1)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;return mix(a,b,seed/4294967296)
}}
const r=random(45), values=Float32Array.from({length:65536},()=>r(-1,1));
export function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z),f=x-i,g=z-j;
 const a=f*f*(3-2*f),b=g*g*(3-2*g);
 const k=(i&255),m=(i+1)&255,n=(j&255)*256,l=((j+1)&255)*256;
 return mix(mix(values[k+n],values[m+n],a),mix(values[k+l],values[m+l],a),b)
}
export const fbm=(x,y)=>noise(x,y)*.66+noise(x*2.2+24,y*2.2)*.33+noise(x*5.7,y*5.7)*.18+noise(x*11.9,y*11.9)*.095;
export const config=[
 {name:'Briar Glen',region:'The Highlands',id:0,sky:0.508,sun:[.885,.48,-.26],glow:[1.13,.945,.69],ambient:[.59,.693,.776],fog:[.70,.762,.795],density:.0048,
  grass:'aerial_grass_rock',stone:'mossy_rock',dirt:'aerial_rocks_02',tint:[1.039,1.17,.92],stoneTint:[.87,.86,.79],sea:[.073,.231,.227],tip:'The local stonemasons would like a word.'},
 {name:'Cinderwake',region:'The Caldera',id:1,sky:0.544,sun:[.61,.32,-.85],glow:[1.39,.78,.42],ambient:[.58,.476,.54],fog:[.976,.593,.368],density:.0061,
  grass:'dark_rock_02',stone:'rock_face_03',dirt:'rocky_terrain_03',tint:[1.03,1.00,1.05],stoneTint:[.67,.71,.81],sea:[.76,.115,.012],tip:'The local council has banned unscheduled eruptions.'},
 {name:'Frostmere',region:'The Icefields',id:2,sky:0.381,sun:[-.72,.59,-.45],glow:[.984,.917,.82],ambient:[.52,.66,.84],fog:[.64,.774,.92],density:.0043,
  grass:'snow_02',stone:'mossy_rock',dirt:'snow_field_aerial',tint:[1.004,1.018,1.059],stoneTint:[.76,.80,.84],sea:[.081,.26,.334],tip:'The abbey has politely requested a moment of silence.'}
];
export const magic=[
 {name:'Rupture',hex:'#ffae52',rgb:[1,.37,.07],desc:'Punch a crater into the earth.'},
 {name:'Tempest',hex:'#85e3ff',rgb:[.21,.68,1],desc:'Arc lightning between targets.'},
 {name:'Starfall',hex:'#ecabff',rgb:[.87,.36,1],desc:'Call down a shower of meteors.'}
];
export function disposeTree(obj){
 let materials=new Set(),geometries=new Set();
 obj.traverse(m=>{if(m.isInstancedMesh)m.dispose();if(m.material)materials.add(m.material);if(m.geometry)geometries.add(m.geometry)});
 materials.forEach(m=>m.dispose());geometries.forEach(g=>{if(!g.userData.keep)g.dispose()});obj.removeFromParent();
}
export const U=value=>({value});
export const shader=(vertexShader,fragmentShader,uniforms,extra={})=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,...extra});
export function readShapes(buffer){
 const result=[];
 for(let offset=0;offset<buffer.byteLength;){
   const [n,l]=new Uint32Array(buffer,offset,2);offset+=8;
   const data=new T.InterleavedBuffer(new Float32Array(buffer,offset,n*8),8);offset+=32*n;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
   g.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3));
   g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,6));
   g.setIndex(new T.BufferAttribute(new Uint16Array(buffer,offset,l),1));offset+=(l*2+3)&~3;
   g.userData.keep=true;result.push(g)
 }
 return result
}
export class Resources{
 constructor(){
   this.textures={};this.queue={};this.loader=new T.TextureLoader();
 }
 get(n){return this.textures[n]}
 async load(n){
  if(this.queue[n])return this.queue[n];
  return this.queue[n]=(async()=>{
    let url='assets/'+n;
    if(n==='strata'||n==='guardians'){
      const res=await fetch(url+'.bin');if(!res.ok)throw new Error('Rock data unavailable');
      this[n==='strata'?'shapes':'beasts']=readShapes(await res.arrayBuffer());return
    }
    const sky=n.startsWith('sky'),fx=n==='billows';
    const tex=await this.loader.loadAsync(url+(sky?'.jpg':fx?'.png':'.webp'));
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    if(sky||n.startsWith('ridge'))tex.wrapT=T.ClampToEdgeWrapping;
    if(n==='flora'||fx){tex.wrapT=tex.wrapS=T.ClampToEdgeWrapping}
    tex.anisotropy=sky||fx||n==='flora'?1:4;
    this.textures[n]=tex;return tex
  })().catch(e=>{delete this.queue[n];throw e})
 }
 async loadWorld(id,progress){
  const c=config[id],names=['sky'+id,'ridge'+id,'strata','guardians','flora','billows'];
  for(const a of new Set([c.grass,c.stone,c.dirt,'mossy_rock','rock_face_03','castle_brick_01','dark_rock_02']))names.push(a,a+'_n');
  if(id===1)names.push('magma');
  let i=0;await Promise.all(names.map(n=>this.load(n).then(()=>progress?.(++i/names.length))))
 }
}
