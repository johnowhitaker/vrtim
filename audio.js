import {V,clamp,rnd} from './core.js';
// The whole soundscape is synthesised in the browser. No streams or microphone.
export class Soundscape{
 constructor(){
  this.enabled=true;this.ctx=null;this.charges=new Map();this.listener=V(0,13,0);this.right=V(1,0,0);
  this.mode=0;this.next=8;this.latest=-10
 }
 start(){
  if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
  try{
   const c=this.ctx=new AudioContext({latencyHint:'interactive'});
   const gain=this.master=c.createGain(),limiter=c.createDynamicsCompressor();
   gain.gain.value=this.enabled?.53:0;
   gain.connect(limiter);limiter.connect(c.destination);
   limiter.threshold.value=-14;limiter.knee.value=13;limiter.ratio.value=6;limiter.attack.value=.003;limiter.release.value=.26;
   this.noise=c.createBuffer(1,c.sampleRate*5,c.sampleRate);
   let b=this.noise.getChannelData(0);
   for(let i=0;i<b.length;i++)b[i]=rnd(-1,1);
   this.echo=c.createConvolver();
   const ir=c.createBuffer(2,Math.round(2.76*c.sampleRate),c.sampleRate);
   for(let j=0;j<2;j++){
    let stream=ir.getChannelData(j),cur=0;
    for(let i=0;i<stream.length;i++){
     let time=i/c.sampleRate;
     cur=cur*.8+rnd(-.42,.42);
     stream[i]=time<.12?0:cur*Math.exp(-time*1.64)*(.425+.7*Math.pow(Math.sin(i*.00048),4))
    }
   }
   this.echo.buffer=ir;let echog=c.createGain();echog.gain.value=.42;
   this.echo.connect(echog);echog.connect(gain);
   this.wind=c.createGain();this.wind.connect(gain);
   for(let i=0;i<2;i++){
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),lfo=c.createOscillator(),am=c.createGain(),vol=c.createGain();
    src.buffer=this.noise;src.loop=true;src.playbackRate.value=i?.74:.58;
    filter.type=i?'bandpass':'lowpass';filter.Q.value=i?1.19:.57;filter.frequency.value=i?598:138;
    lfo.frequency.value=i?.045:.109;am.gain.value=i?318:71;lfo.connect(am);am.connect(filter.frequency);
    vol.gain.value=i?.114:.441;src.connect(filter);filter.connect(vol);vol.connect(this.wind);src.start();lfo.start()
   }
   this.zone(this.mode);
   c.resume().catch(()=>{})
  }catch(e){console.warn('Sound unavailable',e);this.ctx=null;this.enabled=false}
 }
 toggle(){
   this.enabled=!this.enabled;
   if(this.enabled)this.start();
   if(this.ctx)this.master.gain.setTargetAtTime(this.enabled?.53:0,this.ctx.currentTime,.04);
   return this.enabled
 }
 zone(id){this.mode=id;if(this.ctx)this.wind.gain.setTargetAtTime(id===2?.859:.578,this.ctx.currentTime,.32)}
 bus(p,vol=1,echo=true){
  const c=this.ctx,g=c.createGain(),s=c.createStereoPanner();
  if(p){
    const to=p.clone().sub(this.listener),distance=to.length();
    s.pan.value=clamp(to.normalize().dot(this.right)*.94,-1,1);
    vol*=1/(1+distance*.016)
  }
  g.gain.value=vol;g.connect(s);s.connect(this.master);if(echo)s.connect(this.echo);return g
 }
 tone(bus,delay,freq,end,gain,len,type='sine',attack=.004){
  let c=this.ctx,t=c.currentTime+delay,osc=c.createOscillator(),v=c.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(end,t+len*.69);
  v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(gain,t+attack);
  v.gain.exponentialRampToValueAtTime(.0001,t+len);
  osc.connect(v);v.connect(bus);osc.start(t);osc.stop(t+len+.01);return osc
 }
 hiss(bus,delay,freq,end,vol,len,Q=.65,attack=.003,kind='lowpass'){
  let c=this.ctx,t=c.currentTime+delay,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
  src.buffer=this.noise;src.loop=true;f.type=kind;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(end,t+len*.86);f.Q.value=Q;
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(vol*.17,t+len*.49);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  src.connect(f);f.connect(g);g.connect(bus);src.start(t,rnd(0,3));src.stop(t+len+.02)
 }
 strike(p,level,mode,wet){
   if(!this.ctx||!this.enabled)return;
   let now=this.ctx.currentTime;
   if(now-this.latest<.049)return;
   this.latest=now;
   let g=this.bus(p,.71+level*.51),p0=rnd(.86,1.05);
   if(wet){
     this.hiss(g,0,2000,411,.92,1.62,.55,.024,'bandpass');
     this.hiss(g,.21,4300,1660,.235,2.12,.65,.26,'bandpass')
   }
   this.hiss(g,0,mode===1?11946:6510,670,1.42,.257,.93);
   this.hiss(g,.018,1103,82,3.55+level*1.45,1.249+.499*level);
   this.tone(g,.006,148*p0,28*p0,.854,.676+.46*level);
   this.tone(g,.045,73*p0,33*p0,.625,1.61+level*.51,'triangle',.03);
   this.hiss(g,.128,258,64,2.01,2.62,.94,.088);
   this.hiss(g,.424,634,91,1.69,2.12,.59,.094);
   if(mode===1){
     for(let j=0;j<3;j++)this.hiss(g,.091*j,6505,2525,.445,.151,1.19,.004,'bandpass')
   }
   for(let i=0;i<8;i++)this.hiss(g,rnd(.157,1.12),rnd(680,3900),162,rnd(.11,.51),rnd(.09,.36),1.59,.004,'bandpass')
 }
 cast(mode){
   if(!this.ctx||!this.enabled)return;
   let g=this.bus(null,.58);
   this.hiss(g,0,3300,94,.617,.293,.76,.016,'bandpass');
   this.tone(g,.002,[552,1020,341][mode],69,.286,.26,'triangle');
   if(mode===2)this.hiss(g,0,290,3762,.365,.96,.93,.47,'bandpass')
 }
 charge(id,mode){
   this.release(id);if(!this.ctx||!this.enabled)return;
   let c=this.ctx,t=c.currentTime,b=this.bus(null,.18,false),os=[];
   for(let k of [1,1.5]){
    let x=c.createOscillator();x.frequency.setValueAtTime([142,225,185][mode]*k,t);
    x.frequency.exponentialRampToValueAtTime([450,636,515][mode]*k,t+1.3);x.connect(b);x.start();os.push(x)
   }
   b.gain.setValueAtTime(.00001,t);b.gain.linearRampToValueAtTime(.052,t+.58);b.gain.linearRampToValueAtTime(.084,t+1.3);
   this.charges.set(id,{b,os})
 }
 release(id){
   let a=this.charges.get(id);if(!a)return;
   let t=this.ctx.currentTime;a.b.gain.cancelScheduledValues(t);a.b.gain.setTargetAtTime(.00001,t,.022);
   a.os.forEach(o=>o.stop(t+.11));this.charges.delete(id)
 }
 chime(number=0,p=null){
   if(!this.ctx||!this.enabled)return;
   let b=this.bus(p,p?.79:.275),f=[392,493.88,587.33,783.99][number%4];
   [1,2.009,2.743,4.18].forEach((k,i)=>this.tone(b,i*.005,f*k,f*k*.998,.31/(1+i*.58),2.84-i*.49));
 }
 sheep(p){
    if(!this.ctx||!this.enabled)return;
    const b=this.bus(p,.42),c=this.ctx,t=c.currentTime,voice=c.createOscillator(),gain=c.createGain();
    voice.type='sawtooth';
    let n=rnd(141,204);
    for(let j=0;j<=48;j++){
      const x=j/48;voice.frequency.linearRampToValueAtTime(n*(1+.25*Math.sin(x*4.1)+.07*Math.sin(x*44)),t+x*.83)
    }
    gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(.234,t+.073);gain.gain.linearRampToValueAtTime(.172,t+.533);gain.gain.linearRampToValueAtTime(.001,t+.83);
    for(const f of [680,1220,2200]){
     const bp=c.createBiquadFilter();bp.type='bandpass';bp.Q.value=3.6;bp.frequency.value=f;voice.connect(bp);bp.connect(gain)
    }
    gain.connect(b);voice.start(t);voice.stop(t+.86)
 }
 tick(eye,right,dt){
   if(!this.ctx||!this.enabled)return;
   this.listener.copy(eye);this.right.copy(right);this.next-=dt;
   if(this.next>0)return;
   this.next=rnd(5,15);
   const g=this.bus(V(rnd(-34,34),18,rnd(-32,16)),.18);
   if(this.mode===1)this.hiss(g,.07,298,57,1.36,3.81,.86,.365);
   else if(this.mode===0){
     for(let i=0;i<3;i++)this.tone(g,.249*i,rnd(1540,1820),rnd(2100,2490),.077,.315,'sine',.052)
   }else this.hiss(g,0,501,1311,.275,4.311,5.94,1.18,'bandpass')
 }
}
