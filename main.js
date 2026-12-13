import {T,V,Q,U,config,magic,Resources,rnd,clamp} from './core.js';
import {Soundscape} from './audio.js';
import {World} from './world.js';
import {Effects} from './vfx.js';
import {Immersive} from './immersive.js';

const $=selector=>document.querySelector(selector),all=selector=>[...document.querySelectorAll(selector)];
const view=$('#view'),body=document.body,book=$('#book'),reticle=$('#reticle');
const controllerDevice=/OculusBrowser|Meta Quest|Quest 3/i.test(navigator.userAgent);
const touch=matchMedia('(pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const format=new Intl.NumberFormat('en-US');
const eye=V(),right=V(),direction=V(),ray=new T.Raycaster(),aim=new T.Vector2(),wand=V();
const fireText=['A modest disturbance','Grievous landscaping','Architectural criticism','A landmark occasion','A very large fine'];
function label(button,icon,text){
 $(button+' svg use').setAttribute('href','#'+icon);$(button+' span').textContent=text
}
function errorScreen(message){
 console.error(message);body.classList.add('loading');
 $('#loadtext').textContent=message;$('#loader').style.textAlign='center';$('#loader').style.padding='5vw';
 if(!$('#retry')){
  const b=document.createElement('button');b.id='retry';b.textContent='Try again';b.onclick=()=>location.reload();
  $('#loader').appendChild(b)
 }
}
class Tornfall{
 constructor(){
  this.renderer=new T.WebGLRenderer({canvas:view,alpha:false,antialias:!controllerDevice,powerPreference:'high-performance',stencil:false});
  this.renderer.setClearColor(0x273643);
  this.scene=new T.Scene();this.rig=new T.Group();this.scene.add(this.rig);
  this.cam=new T.PerspectiveCamera(65,innerWidth/innerHeight,.045,900);
  this.rig.add(this.cam);this.cam.rotation.order='YXZ';
  this.assets=new Resources();this.clock=U(0);this.audio=new Soundscape();
  this.world=null;this.state='home';this.spell=0;this.keys=new Set();this.touches=new Map();
  this.busy=false;this.first=true;this.yaw=0;this.pitch=-.043;this.ready=false;
  this.vr=new Immersive(this);this.rules();this.resize();this.check();
  this.effectsLow=reduced;try{this.effectsLow=JSON.parse(localStorage.getItem('tornfall.gentle'))??reduced}catch{}this.setEffects(this.effectsLow)
  this.load(0).then(()=>{
    if(!this.world)return;
    this.renderer.setAnimationLoop((ms,frame)=>this.draw(ms,frame))
  })
 }
 async check(){
  $('#questAddress').hidden=controllerDevice;
  if(!controllerDevice){
    const link = new URL('./', import.meta.url).href;
    $('#address').textContent = link;
    $('#sendQuest').onclick = () => {
      const destination = new URL('https://www.oculus.com/open_url/');
      destination.searchParams.set('url', link);
      window.open(destination.href, '_blank', 'noopener,noreferrer')
    };
    $('#copyLink').onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        $('#copyLink').textContent = 'Copied';
        setTimeout(() => $('#copyLink').textContent = 'Copy link', 1550)
      } catch {
        const range = document.createRange();
        range.selectNodeContents($('#address'));
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range)
      }
    }
  }
  try{this.supports=await navigator.xr?.isSessionSupported('immersive-vr')||false}catch{this.supports=false}
  if(this.supports){
    label('#begin','quest','Enter VR');label('#alternate','desktop','Play in 2D');
    $('#dispatch').textContent='Touch controllers or hand tracking  ·  Stationary play'
  }else if(controllerDevice){
    label('#begin','quest','Try VR');label('#alternate','desktop','Play in 2D');
    $('#dispatch').textContent='VR unavailable. Check site permissions in Quest Browser.'
  }
 }
 async load(id){
  if(this.busy)return;
  const was=this.world;this.busy=true;this.cancel();
  this.vr.hands.forEach(s=>this.vr.cancel(s));
  for(let b of all('.realm,#begin,#alternate'))b.disabled=true;
  if(this.state!=='xr')body.classList.add('loading');
  $('#loadtext').textContent='Raising '+config[id].name+'…';$('#progress').style.width='4%';
  await new Promise(resolve=>setTimeout(resolve,this.state==='xr'?193:25));
  try{
   await Promise.all([document.fonts.load('600 28px Cinzel'),document.fonts.load('600 24px Manrope'),this.assets.loadWorld(id,t=>$('#progress').style.width=t*95+'%')]);
   this.fx??=new Effects(this.scene,this.assets,this.clock,this.audio,(...args)=>this.event(...args));
   let next=new World(id,this.assets,this.clock,this.fx);
   this.world=next;this.scene.add(next.root);
   if(was){
    was.dispose();
    if(was.c.id!==id){
     // Discard old panorama allocations on the GPU. The decoded source can be reused.
     for(const prefix of ['ridge','sky'])this.assets.get(prefix+was.c.id)?.dispose()
    }
   }
   this.fx.setWorld(next);this.setEffects(this.effectsLow,false);
   next.lighting.all.economy.value=this.fx.pressure===2;
   this.rig.position.copy(next.pos);this.rig.rotation.set(0,0,0);
   if(this.state!=='xr'){
    this.cam.position.set(0,1.66,0);this.yaw=id===1?-.025:0;this.pitch=-.044;this.look();
    this.cam.updateProjectionMatrix();this.scene.updateMatrixWorld();
    next.shadow(this.renderer);this.renderer.render(this.scene,this.cam)
   }
   for(const el of all('.realm')){
     let on=+el.dataset.id===id;el.classList.toggle('chosen',on);el.setAttribute('aria-pressed',on)
   }
   $('#placeTitle').textContent=next.c.region;$('#region').textContent=next.c.name;
   $('#progress').style.width='100%';this.score();
   this.ready=true;body.classList.remove('loading');
   if(this.state==='playing')this.toast('Restored  ·  '+next.c.name,1700);
   if(this.state==='xr')this.vr.say(next.c.name,'The realm is yours.',1.8);
   this.last=0
  }catch(e){
    console.error(e);
    if(!was)errorScreen('The realm failed to load. Check your internet connection and reload.');
    else{body.classList.remove('loading');this.toast('Realm unavailable. Check your internet connection.',3500);$('#dispatch').textContent='Could not load that realm. Check your connection and try again.'}
  }finally{
    this.busy=false;for(let b of all('.realm,#begin,#alternate'))b.disabled=false
  }
 }
 mode(state){
  this.cancel();this.state=state;this.fx.lean=state==='xr';
  body.classList.remove('home','playing','xr');body.classList.add(state);
  if(state!=='xr')this.resize();
  if(state==='playing'){
    this.audio.start();this.pitch=-.036;this.yaw=0;this.look();
    this.toast('Aim anywhere. Hold to charge, release to cast.',3400);
    this.setAim(innerWidth*.5,innerHeight*.5);
    if(!touch)reticle.classList.add('show')
  }else{reticle.classList.remove('show');this.look()}
 }
 leaveVR(){
   this.rig.rotation.set(0,0,0);this.rig.position.copy(this.world.pos);
   this.cam.position.set(0,1.66,0);this.cam.scale.setScalar(1);this.cam.matrixAutoUpdate=true;
   this.mode('home');this.last=0
 }
 attemptVR(){
   if(this.busy||!this.ready)return;
   this.audio.start();$('#begin').disabled=true;
   if(!navigator.xr){
     $('#dispatch').textContent='WebXR is unavailable. Open the HTTPS address in Quest Browser.';
     $('#begin').disabled=false;this.guide(true);return
   }
   this.vr.enter().catch(err=>{
     console.warn('VR session',err);
     $('#dispatch').textContent=err.name==='NotAllowedError'?'Allow immersive VR in site permissions, then try again.':'Could not enter VR. Use the HTTPS address in Quest Browser.';
     this.mode('home')
   }).finally(()=>$('#begin').disabled=false)
 }
 setSpell(id){
  this.cancel();this.spell=id;this.audio.chime(id);
  all('.spell').forEach((el,i)=>el.classList.toggle('active',i===id));
  body.style.setProperty('--accent',magic[id].hex);this.toast(magic[id].desc,1600)
 }
 toast(msg,ms=2000){
  if(this.state==='xr'){this.vr.say(msg,'',ms/1000);return}
  $('#message').textContent=msg;$('#message').classList.add('live');
  clearTimeout(this.msgTimer);this.msgTimer=setTimeout(()=>$('#message').classList.remove('live'),ms)
 }
 event(type,value,chain){
  this.score();
  if(type==='statue'){
   this.important=performance.now()+1650;
   this.toast((chain||'Sculpture')+'   ·   '+value+' of 3 sculptures',1760)
  }else if(type==='flock'){
   this.important=performance.now()+4200;this.toast('The sky is full of sheep.',3900)
  }else if(this.important>performance.now())return;
  else if(chain>=3||value>55){
   let txt=fireText[Math.min(4,Math.floor(value/46))];
   if(this.state==='playing')this.toast((chain>1?'×'+chain+'   ·   ':'')+txt,1100)
  }
 }
 score(){
  $('#points').textContent=format.format(this.fx.tally);$('#count').textContent=this.world.found+' / 3';$('#sculptures').hidden=this.world.found===0
 }
 setEffects(low,persist=true){
   this.effectsLow=!!low;
   $('#gentle').checked=this.effectsLow;
   if(this.fx)this.fx.gentle=this.effectsLow;
   if(this.world)this.world.weather.visible=!this.effectsLow;
   if(persist)try{localStorage.setItem('tornfall.gentle',JSON.stringify(this.effectsLow))}catch{}
 }
 toggleSound(){
   let enabled=this.audio.toggle();$('#audio svg use').setAttribute('href',enabled?'#sound':'#mute');
   $('#audio').title=enabled?'Mute sound':'Turn on sound';$('#audio').setAttribute('aria-label',$('#audio').title);
   if(enabled)this.audio.chime(0)
 }
 guide(vr){
   this.cancel();$('#pcguide').hidden=vr;$('#vrguide').hidden=!vr;
   $('#tabvr').classList.toggle('active',vr);$('#tabpc').classList.toggle('active',!vr);
   if(!book.open)book.showModal()
 }
 resize(){
   if(this.renderer.xr.isPresenting)return;
   this.renderer.setPixelRatio(Math.min(devicePixelRatio,controllerDevice?1:1.65,2380/innerWidth));
   this.renderer.setSize(innerWidth,innerHeight,false);
   this.cam.aspect=innerWidth/innerHeight;
   this.cam.fov=this.state==='home'?60:68;
   this.cam.updateProjectionMatrix()
 }
 look(){
  if(this.state==='xr')return;
  if(this.state==='home'){
    const t=reduced?0:this.clock.value;
    this.cam.rotation.set((this.cam.aspect<1?-.082:.071)+Math.sin(t*.174)*.012,
     (this.cam.aspect<1?-.298:.035)+Math.sin(t*.113)*.023,0);
  }else this.cam.rotation.set(this.pitch,this.yaw,0);
  this.cam.updateMatrixWorld()
 }
 setAim(x,y){
   aim.set(x/innerWidth*2-1,1-y/innerHeight*2);
   reticle.style.left=x+'px';reticle.style.top=y+'px'
 }
 point(){
   this.rig.updateMatrixWorld(true);ray.setFromCamera(aim,this.cam);
   this.cam.getWorldPosition(eye);direction.copy(ray.ray.direction);
   wand.set(.291,-.237,-.475).applyQuaternion(this.cam.quaternion).add(eye)
 }
 cancel(){
   this.audio.release('pc');this.press=null;this.sweep=null;this.drag=null;this.keys.clear();this.touches.clear();
   $('#meter').style.strokeDashoffset=132;
   view.classList.remove('drag')
 }
 rules(){
   window.addEventListener('resize',()=>this.resize());
   document.addEventListener('visibilitychange',()=>{this.cancel();this.last=0});
   window.addEventListener('blur',()=>{this.cancel()});
   view.addEventListener('webglcontextlost',e=>{e.preventDefault();errorScreen('Graphics context lost. Reload to restore the landscape.')});
   navigator.xr?.addEventListener('devicechange',()=>this.check());
   $('#begin').onclick=()=>this.supports||controllerDevice?this.attemptVR():this.mode('playing');
   $('#alternate').onclick=()=>this.supports||controllerDevice?this.mode('playing'):this.guide(true);
   $('#how').onclick=()=>this.guide(!!this.supports||controllerDevice);
   $('#audio').onclick=()=>this.toggleSound();
   $('#gentle').onchange=e=>this.setEffects(e.target.checked);
   $('#back').onclick=()=>this.mode('home');
   $('#restore').onclick=()=>this.load(this.world.c.id);
   $('#full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{this.toast('Fullscreen is unavailable in this browser.')}
   };
   if(!document.fullscreenEnabled)$('#full').style.display='none';
   $('#tabvr').onclick=()=>this.guide(true);$('#tabpc').onclick=()=>this.guide(false);
   $('#book .dismiss').onclick=()=>book.close();
   book.addEventListener('click',e=>{
     const r=book.getBoundingClientRect();
     if(e.target===book&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))book.close()
   });
   all('.realm').forEach(b=>b.onclick=()=>{if(+b.dataset.id!==this.world.c.id)this.load(+b.dataset.id)});
   all('.spell').forEach(b=>b.onclick=()=>this.setSpell(+b.dataset.id));
   if(touch)$('#hint').textContent='Tap to cast  ·  Hold to charge  ·  Two fingers to look';
   view.addEventListener('contextmenu',e=>e.preventDefault());
   view.addEventListener('pointerdown',e=>{
    if(this.state!=='playing'||book.open||this.busy)return;
    view.setPointerCapture(e.pointerId);
    this.touches.set(e.pointerId,[e.clientX,e.clientY]);this.setAim(e.clientX,e.clientY);
    if(e.button===2||this.touches.size>=2){
      this.drag=true;view.classList.add('drag');reticle.classList.remove('show');
      this.press=null;this.sweep=null;this.audio.release('pc');$('#meter').style.strokeDashoffset=132;
      return
    }
    if(e.button===0&&!this.drag){
      this.audio.start();this.press=performance.now();
      if(e.shiftKey){this.point();this.sweep=this.world.hit(eye,direction)}
      this.audio.charge('pc',this.spell);reticle.classList.add('show')
    }
   });
   view.addEventListener('pointermove',e=>{
    if(this.state!=='playing'||book.open)return;
    if(this.drag){
     const old=this.touches.get(e.pointerId);
     if(!old)return;
     let speed=1.36/innerHeight/this.touches.size;
     this.yaw+=(e.clientX-old[0])*speed;this.pitch=clamp(this.pitch+(e.clientY-old[1])*speed,-1.415,1.433);
     this.touches.set(e.pointerId,[e.clientX,e.clientY]);this.look();return
    }
    this.setAim(e.clientX,e.clientY);reticle.classList.add('show')
   });
   view.addEventListener('pointerleave',()=>{if(!this.press)reticle.classList.remove('show')});
   view.addEventListener('pointercancel',()=>this.cancel());
   view.addEventListener('pointerup',e=>{
    this.touches.delete(e.pointerId);
    if(this.state!=='playing'||this.busy||book.open)return;
    if(this.drag){
     if(this.touches.size===0){this.drag=false;view.classList.remove('drag')}
     return
    }
    if(this.press==null)return;
    let strength=clamp((performance.now()-this.press-95)/1090);
    this.setAim(e.clientX,e.clientY);this.point();
    const hit=this.world.hit(eye,direction);
    if(this.sweep&&hit&&this.sweep.p.distanceToSquared(hit.p)>2)this.fx.fault(this.sweep,hit);
    else this.fx.cast(wand,hit,direction,this.spell,strength);
    this.sweep=null;
    this.press=null;this.audio.release('pc');$('#meter').style.strokeDashoffset=132;
    if(e.pointerType==='touch')reticle.classList.remove('show')
   });
   window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||book.open||this.busy||this.state==='xr'||!this.ready)return;
    this.keys.add(e.code);if(e.repeat)return;
    if(e.code==='KeyH')this.guide(false);
    if(this.state!=='playing')return;
    if(e.code==='Escape')this.mode('home');
    if(e.code==='KeyF')$('#full').click();
    if(e.code==='KeyR')this.load(this.world.c.id);
    if(['Digit1','Digit2','Digit3'].includes(e.code))this.setSpell(+e.code.slice(-1)-1);
    if(e.code==='Space'){e.preventDefault();this.setSpell((this.spell+1)%3)}
   });
   window.addEventListener('keyup',e=>this.keys.delete(e.code))
 }
 draw(ms,frame){
   if(!this.world)return;
   if(this.state!=='xr'&&document.hidden)return;
   if(!this.last)this.last=ms;
   let dt=clamp((ms-this.last)/1000,0,.055);
   if(this.state==='home'&&dt>0&&dt<1/31)return;
   this.last=ms;
   if(book.open&&this.state==='playing')return;
   this.clock.value+=dt;
   const w=this.world;
   if(this.state==='playing'){
     this.yaw+=(this.keys.has('ArrowLeft')-this.keys.has('ArrowRight'))*1.439*dt;
     this.pitch=clamp(this.pitch+(this.keys.has('ArrowUp')-this.keys.has('ArrowDown'))*1.18*dt,-1.42,1.437)
   }
   this.look();this.cam.getWorldPosition(eye);
   if(this.state==='xr')this.vr.pace(dt);
   w.tick(dt);this.fx.tick(dt,eye);
   if(this.state==='xr'){
    if(!frame)return;
    this.vr.tick(dt);eye.copy(this.vr.eye)
   }else if(this.press!=null){
    let charge=clamp((performance.now()-this.press-95)/1090);
    $('#meter').style.strokeDashoffset=132*(1-charge);
    this.point();let hit=this.world.hit(eye,direction);
    if(hit)this.fx.point(hit.p,.75+2.647*charge,magic[this.spell].rgb,.41+charge,1);if(this.sweep&&hit)this.fx.link(this.sweep,hit,charge)
   }
   this.cam.getWorldQuaternion(qt);right.set(1,0,0).applyQuaternion(qt);
   this.audio.tick(eye,right,dt);
   if(w.dirty&&(this.state!=='xr'||!this.shadowTime||this.clock.value-this.shadowTime>.115+.055*this.fx.pressure)){
     w.shadow(this.renderer);this.shadowTime=this.clock.value
   }
   this.cam.updateMatrixWorld();w.batchView(this.state==='xr'?this.renderer.xr.getCamera():this.cam);
   this.renderer.render(this.scene,this.cam)
 }
}
const qt=Q();
try{
 new Tornfall();
}catch(e){console.error(e);errorScreen('Tornfall needs WebGL 2. Enable graphics acceleration or open the game in Quest Browser.')}
