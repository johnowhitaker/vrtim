import {T,V,Q,U,shader,magic,config,clamp,rnd,TAU} from './core.js';
const ray=new T.Raycaster(),axis=V(0,1,0),a=V(),b=V(),c=V(),z=V(0,0,1),q=Q(),m=new T.Matrix4();
function paint(width,height,physical){
 const sheet=document.createElement('canvas');sheet.width=width;sheet.height=height;
 const ctx=sheet.getContext('2d'),tex=new T.CanvasTexture(sheet);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const material=new T.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false});
 const surface=new T.Mesh(new T.PlaneGeometry(physical,physical*height/width),material);
 surface.renderOrder=40;surface.visible=false;surface.userData={sheet,ctx,tex};return surface
}
function label(surface,txt,secondary=''){
 const {ctx,sheet,tex}=surface.userData,w=sheet.width,h=sheet.height;
 ctx.clearRect(0,0,w,h);
 ctx.fillStyle='rgba(12,24,21,.9)';ctx.strokeStyle='#cca865';ctx.lineWidth=3;
 ctx.beginPath();ctx.roundRect(3,3,w-6,h-6,25);ctx.fill();ctx.stroke();
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffe6af';ctx.font='600 41px Cinzel, Georgia';
 ctx.fillText(txt,w/2,secondary?h*.325:h*.54,w-42);
 if(secondary){
  ctx.fillStyle='#feefe0';ctx.font='600 30px Manrope, sans-serif';ctx.fillText(secondary,w/2,h*.74,w-36)
 }
 tex.needsUpdate=true
}
function pointer(panel,p,d){
 ray.set(p,d);const hit=ray.intersectObject(panel,false)[0];
 if(!hit)return null;
 const {sheet}=panel.userData;
 return {x:hit.uv.x*sheet.width,y:(1-hit.uv.y)*sheet.height,t:hit.distance}
}
function aimDot(){
 const g=new T.Group(),m=new T.MeshBasicMaterial({color:0xfffeea,depthTest:false,depthWrite:false,transparent:true});
 for(let [geom,n] of [[new T.RingGeometry(.71,1,32),0],[new T.CircleGeometry(.21,14),1],[new T.RingGeometry(1.18,1.32,4),2]]){
  const dot=new T.Mesh(geom,n===1?m:m.clone());
  dot.renderOrder=44;g.add(dot)
 }
 return g
}
function glove(side){
 // Assemble a pointing glove in the controller's target-ray coordinates.
 let pos=[],nrm=[],colors=[];
 const brass=[.827,.591,.258],hide=[.192,.125,.089],edge=[.301,.185,.119],cloth=[.137,.177,.169];
 function add(g,x,y,z,color,rx=0,ry=0,rz=0){
   g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);const data=g.index?g.toNonIndexed():g;
   pos.push(...data.attributes.position.array);nrm.push(...data.attributes.normal.array);
   for(let i=0;i<data.attributes.position.count;i++)colors.push(...color);
   if(g!==data)data.dispose();g.dispose()
 }
 const ball=(x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>add(new T.SphereGeometry(1,11,7).scale(w,h,d),x,y,z,c,rx,ry,rz);
 const ring=(radius,thick,x,y,z,c)=>add(new T.TorusGeometry(radius,thick,6,18),x,y,z,c);
 add(new T.CylinderGeometry(.042,.066,.146,16),0,-.027,.05,cloth,-Math.PI/2);
 for(let t of [-.01,.007,.076,.095,.116]){
   const radius=.044+(t+.014)*.16;
   ring(radius,.0035,0,-.027,t,brass)
 }
 add(new T.CylinderGeometry(.047,.061,.085,16),0,-.027,.043,hide,-Math.PI/2);
 for(let j=0;j<8;j++){
   const t=j*TAU/8;add(new T.OctahedronGeometry(.009).scale(.7,1,2.5),.056*Math.sin(t),-.027+.056*Math.cos(t),.043,brass,0,0,-t)
 }
 ball(0,-.023,-.056,.043,.035,.062,hide);
 for(let j=0;j<3;j++){
   let x=(j-.45)*.021*side,h=.044-j*.004;
   ball(x,-.047,-.088,.013,.015,h,edge,-.18);
   ball(x,-.058,-.115,.012,.026,.014,hide,-.35);
   ball(x,-.074,-.101,.012,.012,.024,hide,-.18)
 }
 ball(-.035*side,-.023,-.076,.02,.018,.046,edge,-.38,side*.31);
 ball(-.043*side,-.044,-.108,.014,.015,.03,hide,-.54,-.11*side);
 ball(-.015*side,-.001,-.112,.014,.015,.046,edge,.027,-.17*side);
 ball(-.006*side,.001,-.154,.0114,.011,.0322,hide,.025,-.16*side);
 ring(.0142,.0022,-.013*side,.0,-.117,brass);ring(.0115,.00145,-.006*side,.001,-.156,brass);
 const g=new T.BufferGeometry();
 for(const [k,data] of [['position',pos],['normal',nrm],['color',colors]])g.setAttribute(k,new T.Float32BufferAttribute(data,3));
 return new T.Mesh(g,shader(`
 varying vec3 shade,localPos;varying float gold;
 void main(){
  vec3 n=normalize(normalMatrix*normal);
  localPos=position;gold=step(.61,color.r);
  float light=dot(n,normalize(vec3(.2,.8,.38)));
  shade=color*(.542+.745*max(light,0.))+.043*pow(1.-max(0.,n.z),2.);
  shade+=gold*(vec3(1.,.906,.61)*pow(max(0.,dot(n,normalize(vec3(.207,.668,.72)))),17.)*.657+.092);
  shade+=vec3(.079,.043,.016)*max(0.,-n.z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
 `,`varying vec3 shade,localPos;varying float gold;
 void main(){
   vec3 p=localPos;
   float grain=fract(sin(dot(floor(p*928.),vec3(12.9898,78.233,19.773)))*43758.5453);
   vec3 c=shade*(.93+.123*grain);
   if(p.z>-.006&&gold<.5){
    float r=atan(p.x,p.y+.027)*16.;
    c+=.093*abs(sin(r))*smoothstep(.874,1.,cos(p.z*159.+r));
    c*=.97+.057*sin(r*2.-p.z*351.);
   }
   gl_FragColor=vec4(c,1.);
 }`,{},{vertexColors:true}))
}
function joints(){
 const fingers=['thumb','index-finger','middle-finger','ring-finger','pinky-finger'],segments=[];
 for(let f of fingers){
   const end=['metacarpal','phalanx-proximal',...(f==='thumb'?[]:['phalanx-intermediate']),'phalanx-distal','tip'];
   let prior='wrist';for(const suffix of end){let next=f+'-'+suffix;segments.push([prior,next]);prior=next}
 }
 const bone=new T.InstancedMesh(new T.SphereGeometry(1,8,5),new T.MeshBasicMaterial({color:0xfac881,transparent:true,opacity:.58,depthWrite:false}),segments.length);
 bone.frustumCulled=false;
 bone.userData.update=(hand)=>{
   bone.count=0;
   for(let [s,e] of segments){
    const j=hand.joints[s],k=hand.joints[e];if(!j?.visible||!k?.visible)continue;
    let r=clamp(k.jointRadius||.008,.006,.015);
    a.lerpVectors(j.position,k.position,.5);b.subVectors(j.position,k.position);
    c.set(r,r,b.length()*.5+r*.63);q.setFromUnitVectors(z,b.normalize());
    bone.setMatrixAt(bone.count++,m.compose(a,q,c))
   }
   bone.instanceMatrix.needsUpdate=true
 };
 return bone
}
// Etch a different seal for each spell. Share the maps across both hands.
const seals=[];
function seal(index){
 if(seals[index])return seals[index];
 const sheet=document.createElement('canvas');sheet.width=sheet.height=256;
 const ctx=sheet.getContext('2d');ctx.translate(128,128);ctx.lineJoin='round';ctx.lineCap='round';
 ctx.strokeStyle=ctx.fillStyle='#fff';
 function arc(r,a=0,b=TAU,w=3){
   ctx.lineWidth=w;ctx.beginPath();ctx.arc(0,0,r,a,b);ctx.stroke()
 }
 function stroke(points,w){
   ctx.lineWidth=w;ctx.beginPath();for(const p of points)ctx.lineTo(...p);ctx.stroke()
 }
 arc(67);arc(75,0,TAU,1.6);
 const count=[4,3,6][index];
 for(let j=0;j<count;j++){
   const step=TAU/count;
   arc(94,.16,step-.16,4);
   ctx.save();ctx.rotate(step/2);
   for(let i=-1;i<=1;i++){
     ctx.save();ctx.rotate(.106*i);stroke([[0,88],[0,i?99:105]],i?2:4);ctx.restore()
   }
   ctx.restore();
   if(index===0)stroke([[-32,-63],[0,-118],[32,-63],[0,-49],[-32,-63]],4);
   if(index===1)stroke([[-5,-118],[20,-79],[-2,-84],[12,-44],[-21,-94],[2,-88],[-5,-118]],4);
   if(index===2)stroke([[-15,-78],[0,-119],[15,-78],[0,-56],[-15,-78]],3);
   stroke([[0,-91],[0,-96]],6);
   ctx.rotate(step)
 }
 const map=new T.CanvasTexture(sheet);map.anisotropy=2;seals[index]=map;return map
}
function glyph(){
 const g=new T.Group();
 const core=new T.Mesh(new T.OctahedronGeometry(.0053),new T.MeshBasicMaterial({color:0xfff1c7}));
 const disk=new T.Mesh(new T.PlaneGeometry(.057,.057),new T.MeshBasicMaterial({map:seal(0),transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.85}));
 disk.material.forceSinglePass=true;
 g.add(core,disk);
 g.userData.light=(spell,power,mm,sign)=>{
   g.scale.setScalar(1+power*1.33);
   disk.material.map=seal(spell);disk.material.color.set(magic[spell].hex);disk.material.opacity=.76+.24*power;
   disk.rotation.z=mm*.00113*sign;
   core.rotation.set(mm*.004,mm*.002,0)
 };
 return g
}
function buzz(state,x,duration){
 const pad=state.source?.gamepad;
 try{
  let promise=pad?.hapticActuators?.[0]?.pulse?.(x,duration);
  if(!promise&&pad?.vibrationActuator?.playEffect)promise=pad.vibrationActuator.playEffect('dual-rumble',{duration,strongMagnitude:x,weakMagnitude:x*.5});
  promise?.catch(()=>{})
 }catch{}
}
export class Immersive{
 constructor(app){
  this.app=app;this.xr=app.renderer.xr;this.rig=app.rig;
  this.xr.enabled=true;this.xr.setReferenceSpaceType('local-floor');
  this.xr.setFramebufferScaleFactor(.88);this.xr.setFoveation(.57);
  this.xr.cameraAutoUpdate=false;
  this.samples=0;this.slow=0;this.stable=0;
  this.worldUI=new T.Group();app.scene.add(this.worldUI);this.worldUI.visible=false;
  this.panel=paint(1240,974,1.47);this.tab=paint(330,116,.39);this.message=paint(1030,147,1.62);
  this.curtain=new T.Mesh(new T.SphereGeometry(8,18,12),new T.MeshBasicMaterial({side:T.BackSide,color:0x091510,depthTest:false,depthWrite:false,transparent:true,opacity:0}));
  this.curtain.renderOrder=50;this.curtain.frustumCulled=false;this.curtain.visible=false;
  this.message.renderOrder=53;
  this.worldUI.add(this.panel,this.tab,this.message,this.curtain);label(this.tab,'✧  Book  ✧');
  this.eye=V();this.look=V();this.forward=V();this.hands=[];
  for(let i=0;i<2;i++){
    let target=this.xr.getController(i),hand=this.xr.getHand(i),palm=glove(1),bones=joints(),dot=aimDot(),rune=glyph();
    const beam=new T.Mesh(new T.CylinderGeometry(.00075,.0014,1,5).rotateX(-Math.PI/2).translate(0,0,-.5),new T.MeshBasicMaterial({transparent:true,opacity:.12,depthWrite:false}));
    this.rig.add(target,hand,bones);target.add(palm,rune,beam);this.worldUI.add(dot);rune.position.z=-.204;
    const s={i,target,hand,palm,bones,beam,dot,rune,source:null,dir:V(),p:V(),origin:V(),button:false,turn:false,spell:0,start:null,hover:null,last:-1};
    this.hands.push(s);bones.visible=false;palm.visible=false;dot.visible=false;
    target.addEventListener('connected',e=>{
      s.source=e.data;
      s.palm.scale.x=s.source.handedness==='left'?-1:1;
      s.spell=s.source.handedness==='left'?1:0;s.button=false;s.turn=false;
      this.repaint()
    });
    target.addEventListener('disconnected',()=>{this.cancel(s);s.source=null;s.dot.visible=s.bones.visible=false});
    target.addEventListener('selectstart',()=>this.press(s));
    target.addEventListener('selectend',()=>this.release(s));
    target.addEventListener('squeezestart',()=>{
      if(!s.source?.hand&&!this.open&&this.active)this.change(s,(s.spell+1)%3)
    })
  }
  this.xr.addEventListener('sessionstart',()=>{
   this.worldUI.visible=true;this.active=true;this.open=false;this.panel.visible=false;
   this.first=true;this.justEntered=performance.now();this.hold=0;
   this.rig.rotation.set(0,0,0);this.rig.position.copy(app.world.pos);app.mode('xr');
   this.xr.getSession().addEventListener('visibilitychange',()=>{
    if(this.xr.getSession()?.visibilityState!=='visible')this.hands.forEach(s=>this.cancel(s))
   });
  });
  this.xr.addEventListener('sessionend',()=>{
   this.worldUI.visible=false;this.active=false;this.open=false;
   this.budget(0);
   for(let s of this.hands){this.cancel(s);s.bones.visible=s.dot.visible=s.target.visible=false}
   app.leaveVR()
  })
 }
 async enter(){
  let session;
  try{
   session=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking','layers']});
   await this.xr.setSession(session)
  }catch(err){if(session)await session.end().catch(()=>{});throw err}
 }
 cancel(s){s.start=null;s.menuDown=null;s.linked=false;s.charged=false;this.app.audio.release(s.i)}
 press(s){
   if(!this.active||!s.target.visible||!s.source||this.app.busy||performance.now()-this.justEntered<460)return;
   if(this.open||s.hover==='book'){
     s.menuDown=s.hover||'blank';return
   }
   if(s.start!==null)return;
   s.start=performance.now();this.app.audio.charge(s.i,s.spell);buzz(s,.19,28)
 }
 release(s){
   if(!this.active||this.app.busy||this.xr.getSession()?.visibilityState!=='visible'){this.cancel(s);return}
   if(s.menuDown){
     const key=s.menuDown;this.cancel(s);if(key!=='blank'&&key===s.hover)this.act(key,s);return
   }
   if(s.start===null||this.open||!s.target.visible){this.cancel(s);return}
   const power=clamp((performance.now()-s.start-95)/1090);
   const other=this.hands[1-s.i];
   if(s.linked&&other.linked&&s.hit&&other.hit&&other.start!==null){
    this.app.fx.fault(s.hit,other.hit);this.cancel(s);this.cancel(other);
    buzz(s,.95,213);buzz(other,.95,213);return
   }
   this.cancel(s);
   this.aim(s);
   const hit=this.app.world.hit(s.p,s.dir);
   this.app.fx.cast(s.origin,hit,s.dir,s.spell,power);
   buzz(s,.41+.59*power,68+115*power)
 }
 change(s,index){
   this.cancel(s);s.spell=index;this.app.audio.chime(index);
   buzz(s,.26,48);
   this.say((s.source?.handedness==='left'?'Left   ·   ':'Right   ·   ')+magic[index].name,magic[index].desc,1.76)
 }
 say(txt,detail='',seconds=2.42){
   if(!this.active)return;
   label(this.message,txt,detail);this.until=performance.now()+seconds*1000;
   this.place(this.message,detail?2.32:3.16,detail?.63:1.164)
 }
 place(mesh,dist,offset){
   const a=this.forward.lengthSq()>.1?this.forward:V(0,0,-1);
   mesh.position.copy(this.eye).addScaledVector(a,dist);mesh.position.y+=offset;
   mesh.lookAt(this.eye);mesh.updateMatrixWorld()
 }
 book(enabled){
   if(this.app.busy)return;
   this.hands.forEach(s=>this.cancel(s));this.open=enabled;
   this.panel.visible=enabled;
   if(enabled){
    this.place(this.panel,1.53,-.106);this.tab.visible=false;
    this.repaint()
   }else this.until=0;
   this.app.audio.chime(enabled?1:0)
 }
 async act(action,s){
   if(this.app.busy)return;
   if(action==='book'){this.book(true);return}
   if(action==='close')return this.book(false);
   if(action==='exit')return this.xr.getSession()?.end();
   if(action==='audio'){this.app.toggleSound();this.repaint();return}
   if(action==='effects'){this.app.setEffects(!this.app.effectsLow);this.repaint();return}
   if(action.startsWith('spell')){
    this.change(s,+action.slice(-1));this.book(false);this.say(magic[s.spell].name,magic[s.spell].desc);
    return
   }
   if(action==='reset'||action.startsWith('realm')){
     const id=action==='reset'?this.app.world.c.id:+action.slice(-1);
     this.book(false);this.say('Raising the realm…','',15);
     await this.app.load(id);
     if(this.active){
      this.rig.rotation.set(0,0,0);this.rig.position.copy(this.app.world.pos);this.first=true
     }
   }
 }
 repaint(){
  if(!this.open)return;
  const {ctx:g,tex}=this.panel.userData;
  g.clearRect(0,0,1240,974);g.fillStyle='rgba(11,22,20,.97)';g.strokeStyle='#c7a76b';g.lineWidth=3;
  g.beginPath();g.roundRect(3,3,1234,968,28);g.fill();g.stroke();g.lineWidth=1;g.strokeRect(22,22,1196,930);
  const text=(s,x,y,size,ink='#fff1cf',family='Manrope')=>{
    g.font='600 '+size+'px '+family+', sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;g.fillText(s,x,y)
  };
  text('Tornfall',620,91,72,'#f7daa1','Cinzel');
  const w=this.app.world;
  text(w.c.name+'    •    '+this.app.fx.tally.toLocaleString('en-US')+' havoc    •    '+w.found+' / 3 sculptures',620,165,32);
  text('Choose a spell for the hand you point with',620,243,31,'#e9c78b');
  this.buttons=[];
  const add=(key,x,y,width,txt,ink='#ffe0a2',on=false)=>{
    this.buttons.push({key,x,y,w:width,h:95});
    const hover=this.hands.some(s=>s.hover===key);
    g.lineWidth=hover?5:2;g.strokeStyle=hover?'white':ink;g.fillStyle=hover?ink:on?'#4c4939':'#1d2c28';
    g.beginPath();g.roundRect(x,y,width,95,12);g.fill();g.stroke();
    text(txt,x+width/2,y+49,34,hover?'#101914':ink)
  };
  for(let i=0;i<3;i++){
    add('spell'+i,68+i*376,282,352,magic[i].name,magic[i].hex);
    add('realm'+i,68+i*376,468,352,config[i].name,'#ffe3ac',w.c.id===i)
  }
  text('Travel to a fresh realm',620,427,31,'#e9c78b');
  add('reset',68,596,352,'Rebuild');add('audio',444,596,352,this.app.audio.enabled?'Mute':'Sound on');add('exit',820,596,352,'Leave VR');
  text('Trigger or pinch to cast. Hold to charge. Grip cycles spells.',620,743,30);
  text('Charge both hands together to split the land.',620,793,30);
  add('effects',68,832,477,this.app.effectsLow?'Effects   ·   Gentle':'Effects   ·   Full');
  add('close',570,832,602,'Return to the realm','#ffe2ac',true);tex.needsUpdate=true
 }
 aim(s){
   s.target.updateWorldMatrix(true,false);s.p.setFromMatrixPosition(s.target.matrixWorld);
   s.dir.set(0,0,-1).transformDirection(s.target.matrixWorld);
   s.origin.copy(s.p).addScaledVector(s.dir,s.source?.hand?.065:.207)
 }
 snap(sign){
  const before=this.app.cam.getWorldPosition(a);
  this.rig.rotation.y-=sign*Math.PI/6;
  this.rig.updateMatrixWorld(true);
  const after=this.app.cam.getWorldPosition(b);
  this.rig.position.x+=before.x-after.x;this.rig.position.z+=before.z-after.z;this.rig.updateMatrixWorld(true)
 }
 // Ease GPU pressure only after sustained late frames. Restore detail
 // gradually to avoid oscillation. Tracking, aiming and physics stay intact.
 budget(level){
   this.app.fx.pressure=level;
   this.app.world.lighting.all.economy.value=level===2;
   this.stable=this.samples=this.slow=0;
   try{this.xr.setFoveation([.57,.78,1][level])}catch{}
 }
 pace(dt){
   const session=this.xr.getSession();
   if(this.app.busy||!dt||session?.visibilityState!=='visible')return;
   const rate=session.frameRate||72,level=this.app.fx.pressure;
   if(dt>1.4/rate)this.slow++;
   if(++this.samples<36)return;
   this.stable=this.slow<3?this.stable+this.samples:0;
   if(this.slow>=8&&level<2)this.budget(level+1);
   else if(level&&this.stable>rate*6)this.budget(level-1);
   this.samples=this.slow=0
 }
 tick(dt){
   const {cam,fx,world}=this.app;
   const mm=performance.now();
   this.curtain.material.opacity=clamp(this.curtain.material.opacity+(this.app.busy?6:-4.1)*dt);
   this.curtain.visible=this.curtain.material.opacity>.001;this.curtain.position.copy(this.eye);
   this.rig.updateMatrixWorld(true);this.xr.updateCamera(cam);
   cam.getWorldPosition(this.eye);cam.getWorldDirection(this.look);
   this.forward.copy(this.look);this.forward.y=0;this.forward.normalize();
   if(this.first&&this.forward.lengthSq()>.5){
    this.first=false;this.say(world.c.name,'Trigger or pinch, then release   ·   A / X or look down for the book',6.3)
   }
   this.tab.visible=!this.open&&this.look.y<-.323;
   if(this.tab.visible)this.place(this.tab,.79,-1.02);
   this.message.visible=!this.open&&mm<this.until;
   if(this.message.visible)this.message.material.opacity=clamp((this.until-mm)/315);
   const panel=this.open?this.panel:this.tab.visible?this.tab:null;
   let changed=false;
   for(const s of this.hands){
    const src=s.source;
    if(!src||!s.target.visible||this.xr.getSession()?.visibilityState!=='visible'){
     s.bones.visible=s.dot.visible=false;
     if(s.start!==null&&mm-s.start>180)this.cancel(s);
     continue
    }
    let pad=src.gamepad;
    if(pad&&!src.hand){
      let btn=!!(pad.buttons[4]?.pressed||pad.buttons[5]?.pressed);
      if(btn&&!s.button)this.book(!this.open);
      s.button=btn;
      const x=pad.axes[2]||0;
      if(abs(x)>.73&&!s.turn&&!this.open){this.snap(Math.sign(x));s.turn=true}
      if(abs(x)<.3)s.turn=false
    }
    s.palm.visible=!src.hand;s.bones.visible=!!src.hand;
    if(src.hand)s.bones.userData.update(s.hand);
    this.aim(s);
    const hit=panel?pointer(panel,s.p,s.dir):null;
    let hover=null;
    if(hit&&this.open){
     hover=this.buttons?.find(btn=>hit.x>=btn.x&&hit.x<=btn.x+btn.w&&hit.y>=btn.y&&hit.y<=btn.y+btn.h)?.key
    }else if(hit)hover='book';
    if(s.hover!==hover){s.hover=hover;changed=true;if(hover)buzz(s,.132,15)}
    const power=s.start===null?0:clamp((mm-s.start-95)/1090);
    if(power>=.992&&!s.charged){s.charged=true;buzz(s,.58,105)}
    const info=magic[s.spell];
    s.rune.position.z=src.hand?-.062:-.204;
    s.rune.userData.light(s.spell,power,mm,s.i===0?1:-1);
    s.hit=this.open||hit?null:world.hit(s.p,s.dir);
    let t=hit?.t||(this.open?1.62:s.hit?.t||43);
    s.dot.visible=!this.open||!!hit;
    s.dot.position.copy(s.p).addScaledVector(s.dir,t-.034);
    s.dot.lookAt(this.eye);
    s.dot.scale.setScalar(Math.max(.006,(hit?.009:.0073)*t)*(1.02+.49*power));
    s.dot.children[0].material.color.set(hover?'#ffdb79':info.hex);
    s.dot.children[2].material.color.set(info.hex);s.dot.children[2].visible=s.start!==null;s.dot.children[2].rotation.z=TAU*power*.5;
    s.beam.scale.y=1;s.beam.scale.z=t;
    s.beam.material.color.set(info.hex);s.beam.material.opacity=this.open?.67:.17+power*.37;
    fx.point(s.origin,.109+power*.166,info.rgb,.68+power*.446,1);
    if(power>.02&&Math.random()<.57)fx.spark(s.origin,V(rnd(-.23,.23),rnd(.03,.48),rnd(-.4,.13)),.0037,info.rgb,.31,.58,1.28)
   }
   const [left,right]=this.hands;
   const both=!this.open&&left.start!==null&&right.start!==null&&left.hit&&right.hit&&left.target.visible&&right.target.visible;
   const charge=both?clamp((mm-Math.max(left.start,right.start)-150)/830):0;
   if(charge>=1)fx.link(left.hit,right.hit,charge);
   if(charge===1&&!left.linked){buzz(left,.65,111);buzz(right,.65,111);this.app.audio.chime(3)}
   left.linked=right.linked=charge>=1;
   if(changed)this.repaint()
 }
}
const abs=Math.abs;
