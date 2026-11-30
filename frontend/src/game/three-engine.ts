import {boothTargets} from './booth-layout.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {GameEngine,ThrowInput,ThrowResult,CatchConfirmation} from '../engine.js';
import type {Mode,Settings,Round,Award} from '../model.js';
import {TossSimulation,decodeMeshes,initPhysics,launchPosition} from './physics.js';
import {TossSimulation as LegacySimulation,launchPosition as legacyPosition} from './physics-v1.js';
import {buildEnvironment} from './environment-v2.js';
import {buildEnvironment as buildPreviousEnvironment} from './environment.js';
import {composeCompactStall,composeMarketOverlay,positionHeldRing} from './camera-composition.js';
import {VendorActor} from './vendor-actor.js';
import {NaturalVendorActor} from './natural-vendor-actor.js';
import {SpriteVendorActor} from './sprite-vendor-actor.js';
import {PERFORMANCE_ATLAS} from './vendor-performance.js';
import {SpecialSimulation} from './special-simulation.js';
import {RingTrail,ringColor} from './ring-trail.js';
import {setRingOverlay} from './ring-presentation.js';
import {WorldAssets} from './world-assets.js';
import {gameAssetUrl} from './asset-delivery.js';
import {FlightCheckpoints} from './flight-checkpoints.js';
import {SimulationCache} from './simulation-cache.js';
import {ShadowCache} from './shadow-cache.js';
import {VendorSubtitle} from './vendor-subtitle.js';
import {isSpecial,isClearing} from '../special-modes.js';
import {ringShape,retainedInPlay,vendorOffset,vendorDepth,outsideFlight} from './play-space.js';
import {DT,RING,PHYSICS_VERSION} from './types.js';
import type {MeshData,PendingThrow,TargetSpec,PhysicsVersion} from './types.js';
type Sim=TossSimulation|LegacySimulation|SpecialSimulation;
type Active={input:ThrowInput;shot:string;notified:boolean;sim:Sim;visualOffset:T.Vector3;resolve:(v:ThrowResult)=>void;reject:(e:Error)=>void;checkpoints?:FlightCheckpoints;finished:boolean;cancel:()=>void};
export class ThreeRapierEngine implements GameEngine {
 constructor(private preloaded?:WorldAssets){}
 readonly available=true;
 private shadowCache=new ShadowCache();private shadowUpdates=0;
 private motionProbe:{started:number;step:number}|null=null;
 private simulationCache=new SimulationCache();private acceptingThrow=false;private acceptAt=0;private warmup:number|undefined;
 private catchListener:(event:CatchConfirmation)=>void=()=>{};
 onCatch(listener:(event:CatchConfirmation)=>void){this.catchListener=listener;return ()=>{this.catchListener=()=>{};};}
 captureInput(input:ThrowInput):ThrowInput{return this.version==='rapier-0.21-v11'?{...input,boothSeed:this.round?.boothSeed,experience:2,catchRule:4,...(this.actor instanceof SpriteVendorActor?{vendorMotion:this.round?.challenge||this.settings.reduceMotion?{from:0,to:0}:this.actor.motionInput}:{})}:input;}
 captureFrame():HTMLCanvasElement{
  if(!this.renderer||!this.version||this.loading||this.lost||this.disposed)throw new Error('Wait for the game to finish loading, then retry.');
  // Copy immediately after drawing; no persistent WebGL drawing buffer is needed.
  this.renderer.shadowMap.needsUpdate=true;
  this.renderer.render(this.scene,this.camera);
  const frame=document.createElement('canvas');frame.width=this.renderer.domElement.width;frame.height=this.renderer.domElement.height;
  const ctx=frame.getContext('2d');if(!ctx)throw new Error('Screenshot export is unavailable.');ctx.drawImage(this.renderer.domElement,0,0);return frame;
 }
 private sizeRing(mesh:T.Mesh,scale:number,thin=true):void{const key=scale.toFixed(2)+thin;if(mesh.userData.shape===key)return;mesh.geometry.dispose();const shape=ringShape(scale,thin);mesh.geometry=new T.TorusGeometry(shape.radius,shape.tube,12,64);mesh.userData.shape=key;}
 private renderer:T.WebGLRenderer|null=null;private scene=new T.Scene();private camera:T.PerspectiveCamera|T.OrthographicCamera=new T.PerspectiveCamera(43,1,.02,60);private host:HTMLElement|null=null;private observer:ResizeObserver|null=null;
 private settings:Settings={sound:true,volume:70,subtitles:true,quality:'auto',reduceMotion:false};private round:Round|null=null;private listener:()=>void=()=>{};
 private desired:PhysicsVersion=PHYSICS_VERSION;private version:PhysicsVersion|null=null;private loading:Promise<void>|null=null;
 private originalTargets:TargetSpec[]=[];private boothSeed=0;private displayedBooth=-1;private targets:TargetSpec[]=[];private meshes=new Map<string,MeshData>();private productGroups=new Map<string,T.Group>();private vendor:T.Group|null=null;
 private fitPoints:T.Vector3[]=[];
 private actor:VendorActor|NaturalVendorActor|SpriteVendorActor|null=null;private aimInput:ThrowInput={x:0,power:0};private heldOrigin=new T.Vector3();private speaking=false;
 private readMouth:(()=>number)|undefined;
 private subtitle:VendorSubtitle|null=null;private subtitleHeight=.86;private subtitleHead=new T.Vector3();private subtitleFeet=new T.Vector3();

 private extraRings:T.Mesh[]=[];
 private materialEnvironment:T.WebGLRenderTarget|null=null;
 private ringTrail:RingTrail|null=null;
 private ring:T.Mesh|null=null;private held:T.Mesh|null=null;private guide=new T.Group();private crown=new T.Group();private crownCount=-1;private particles:T.InstancedMesh|null=null;private effect:{at:number;position:T.Vector3;id:string|null}|null=null;
 private active:Active|null=null;private paused=false;private lost=false;private disposed=false;private raf=0;private previous=0;private accumulator=0;
 private contextRestored:Promise<void>|null=null;private restored:(()=>void)|null=null;private frames:number[]=[];private renderTimes:number[]=[];private frameCount=0;
 onInterruption(listener:()=>void):()=>void{this.listener=listener;return ()=>{this.listener=()=>{};};}
 async mount(host:HTMLElement):Promise<void>{
  this.host=host;this.subtitle=new VendorSubtitle(host);this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.domElement.setAttribute('aria-label','TAOQUAN live 3D scene');host.prepend(this.renderer.domElement);
  this.renderer.domElement.addEventListener('webglcontextlost',this.onLost);this.renderer.domElement.addEventListener('webglcontextrestored',this.onRestored);
  this.configure(this.settings);this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.tick(0);await this.ensureWorld();
 }
 configure(settings:Settings):void{this.settings={...settings};if(this.renderer){const ratio=Math.min(devicePixelRatio,settings.quality==='low'?1:1.5);if(this.renderer.getPixelRatio()!==ratio){this.renderer.setPixelRatio(ratio);this.resize();}if(this.renderer.shadowMap.enabled!==(settings.quality!=='low'))this.renderer.shadowMap.needsUpdate=true;this.renderer.shadowMap.enabled=settings.quality!=='low';}if(settings.reduceMotion)this.dismissFeedback();}
 configureBooth(seed:number):void{this.boothSeed=seed;this.syncBooth();}
 private syncBooth():void{
  if(this.active||!this.version||!this.originalTargets.length)return;
  const seed=this.version===PHYSICS_VERSION?(this.round?(this.round.boothSeed||0):this.boothSeed):0;if(seed===this.displayedBooth)return;
  this.targets=boothTargets(this.originalTargets,seed);this.displayedBooth=seed;
  for(const t of this.targets){if(t.kind==='vendor')continue;const g=this.productGroups.get(t.id);if(g){g.position.set(t.x,t.top,t.z);g.userData.baseY=t.top;}}
  if(this.host)this.host.dataset.boothSeed=String(seed);
  this.scheduleWarmup();
 }
 private scheduleWarmup():void{
  if(this.warmup!==undefined)cancelIdleCallback(this.warmup);
  if(this.version!==PHYSICS_VERSION||typeof requestIdleCallback!=='function')return;
  const seed=this.displayedBooth;
  this.warmup=requestIdleCallback(()=>{
   this.warmup=undefined;
   if(this.disposed||this.active||this.acceptingThrow||seed!==this.displayedBooth||this.round&&this.round.mode!=='classic')return;
   try{const sim=this.simulationCache.create(this.targets.map(t=>({...t})),this.meshes,{x:0,power:0,experience:2,catchRule:4,vendorMotion:{from:0,to:0}});sim.dispose();}catch{this.simulationCache.clear();}
  });
 }
 configureRound(round:Round|null):void{
  // Closed rounds remain in the score record, but never restore their scene objects.
  const next=round?.status==='active'?round:null,changed=next?.id!==this.round?.id;
  this.round=next;if(next?.mode!=='magic')delete this.aimInput.ringScale;
  if(!this.active&&(!next||changed)){if(this.ring)this.ring.visible=false;this.extraRings.forEach(r=>{r.visible=false;});this.dismissFeedback();if(this.host)this.host.dataset.activeRings='0';}
  this.desired=next?(next.physicsVersion??'rapier-0.21-v1'):PHYSICS_VERSION;
  if(this.host&&!this.active&&this.version!==this.desired)void this.ensureWorld().catch(()=>this.listener());else {this.syncBooth();this.syncCrown();this.syncCleared();this.syncRingTrail();}
 }
 private syncRingTrail():void{
  const r=this.round,landings=r?.landedRings??[];
  this.ringTrail?.sync(r?.id??'',landings,Math.max(0,(r?.throws??0)-(r?.pendingShot?(r.mode==='shower'?10:1):0)-landings.length));
  if(this.host)this.host.dataset.retainedRings=String(landings.length);
 }
 private syncCleared():void{
  const clearing=!!this.round&&isClearing(this.round.mode);
  for(const [id,group] of this.productGroups)group.visible=!(clearing&&(id==='vendor-head'?(this.round!.vendorHits??0)>=5:this.round!.cleared?.includes(id)));
  this.crown.visible=!clearing||(this.round!.vendorHits??0)<5;
  if(this.host){this.host.dataset.gameMode=this.round?.mode??'none';this.host.dataset.clearedCount=String(this.round?.cleared?.length??0);}
 }
 setPaused(paused:boolean):void{if(this.paused===paused)return;this.paused=paused;this.previous=0;this.accumulator=0;}
 private ensureWorld():Promise<void>{if(this.loading)return this.loading.then(()=>this.version===this.desired?undefined:this.ensureWorld());if(this.version===this.desired)return Promise.resolve();this.loading=this.loadWorld(this.desired).finally(()=>{this.loading=null;});return this.loading;}
 private async loadWorld(version:PhysicsVersion):Promise<void>{
  const loading=document.getElementById('game-loading'),error=document.getElementById('game-load-error');if(loading)loading.hidden=false;if(error)error.hidden=true;
  try{
   const legacy=version==='rapier-0.21-v1';
   const assets=this.preloaded?.version===version?this.preloaded:new WorldAssets(version,location.origin);this.preloaded=undefined;
   const [manifest,buffer]=await Promise.all([assets.manifest,assets.collision,initPhysics()]);
   const spriteVendor=version==='rapier-0.21-v10'||version==='rapier-0.21-v11';
   if(manifest.version!==version||manifest.targets.length!==(legacy?5:(version==='rapier-0.21-v9'||spriteVendor)?41:31)||buffer.byteLength!==manifest.bytes)throw new Error('Incompatible physics assets');
   if(this.disposed)throw new Error('View closed');this.releaseScene();this.scene=new T.Scene();this.originalTargets=structuredClone(manifest.targets);this.displayedBooth=-1;this.targets=manifest.targets;this.meshes=decodeMeshes(buffer,this.targets);this.productGroups.clear();this.vendor=null;this.crownCount=-1;
   this.fitPoints=[];for(const target of this.targets){const box=new T.Box3().setFromArray(this.meshes.get(target.id)!.positions);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y+(target.kind==='vendor'?.10:0)])for(const z of [box.min.z,box.max.z])this.fitPoints.push(new T.Vector3(x+target.x,y+target.top,z+target.z));}const hold=legacy?legacyPosition:launchPosition;for(const x of [-.2,.2])for(const z of [-.2,.2])this.fitPoints.push(new T.Vector3(hold.x+x,hold.y,hold.z+z));
   if(['rapier-0.21-v5','rapier-0.21-v6','rapier-0.21-v7','rapier-0.21-v8','rapier-0.21-v9','rapier-0.21-v10','rapier-0.21-v11'].includes(version))await buildEnvironment(this.scene,this.targets,legacy,spriteVendor,version==='rapier-0.21-v11',!!this.host?.closest('.stall-shell'));
   else buildPreviousEnvironment(this.scene,this.targets,legacy);
   // A restrained reflection fill improves the toy finish; it has no physics role.
   if(spriteVendor&&this.renderer){const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(this.renderer);this.materialEnvironment=pmrem.fromScene(room,.06);this.scene.environment=this.materialEnvironment.texture;this.scene.environmentIntensity=.10;room.dispose();pmrem.dispose();}
   this.ring=this.makeRing(ringColor(0));this.held=this.makeRing(ringColor(0));this.ring.visible=false;this.held.position.copy(hold);setRingOverlay(this.held,true);this.scene.add(this.ring,this.held);this.guide=new T.Group();this.crown=new T.Group();this.scene.add(this.crown);this.ringTrail=new RingTrail();this.scene.add(this.ringTrail.mesh);this.syncRingTrail();
   const loader=new GLTFLoader(),assetCache=new Map<string,Promise<T.Group>>();let loaded=0;
   // Four concurrent decodes keep the initial allocation burst bounded.
   for(let start=0;start<this.targets.length;start+=4)await Promise.all(this.targets.slice(start,start+4).map(async target=>{
    const group=new T.Group();group.position.set(target.x,target.top,target.z);group.userData.baseY=target.top;
    if(target.file){const url=assets.url(target.file);let asset=assetCache.get(url);if(!asset){asset=assets.model(url).then(bytes=>loader.parseAsync(bytes,new URL('.',url).href)).then(gltf=>gltf.scene);assetCache.set(url,asset);}const model=(await asset).clone(true);model.scale.setScalar(target.scale);model.position.set(-target.center[0]*target.scale,-target.center[1]*target.scale,-target.center[2]*target.scale);group.add(model);}else if(target.kind!=='vendor')group.add(this.legacyLowTarget(target.id));
    group.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=o.receiveShadow=true;for(const material of Array.isArray(o.material)?o.material:[o.material])if(material instanceof T.MeshStandardMaterial){
     if(material.map)material.map.anisotropy=4;
     const id=target.productId??target.id,plush=target.tier==='middle'||id==='brocade-lion';
     material.roughness=plush?.92:id.includes('jade')||id==='celadon-qilin'?.34:.60;
     material.metalness=id==='gold-ingot'||id==='money-toad'?.24:0;
    }}});this.scene.add(group);this.productGroups.set(target.id,group);if(target.kind==='vendor')this.vendor=group;
    loaded++;if(loading)loading.textContent=`Loading the stall · ${loaded} / ${this.targets.length}`;
   }));
   if(spriteVendor){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d')!,shade=ctx.createRadialGradient(32,32,4,32,32,32);shade.addColorStop(0,'rgba(47,18,12,.38)');shade.addColorStop(.45,'rgba(47,18,12,.20)');shade.addColorStop(1,'rgba(47,18,12,0)');ctx.fillStyle=shade;ctx.fillRect(0,0,64,64);
    const map=new T.CanvasTexture(canvas),material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),geometry=new T.PlaneGeometry(1,1);
    for(const target of this.targets.filter(t=>t.kind!=='vendor')){const shadow=new T.Mesh(geometry,material);shadow.name='prize-contact-shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=.005;const size=(target.stoolSize??.4)*.88;shadow.scale.set(size,size,1);this.productGroups.get(target.id)!.add(shadow);}
   }
   if(this.disposed){this.releaseScene();throw new Error('View closed');}
   if(this.vendor&&spriteVendor){
    const textures=new T.TextureLoader();
    const performance=await textures.loadAsync(gameAssetUrl(PERFORMANCE_ATLAS)).catch(()=>undefined);
    const greeting=performance??await textures.loadAsync(gameAssetUrl('/assets/game/vendor-sprite-v1/greeting.webp'));
    if(this.disposed){greeting.dispose();throw new Error('View closed');}
    const actor=new SpriteVendorActor(this.vendor,greeting,this.targets.find(t=>t.kind==='vendor')!.height,performance,Math.random,undefined,!performance);this.actor=actor;
    for(const [kind,file] of [['greeting','/assets/game/vendor-sprite-v1/greeting.webp'],['reactions','/assets/game/vendor-sprite-v3/reactions.webp']] as const){
     if(kind==='greeting'&&!performance)continue;
     void textures.loadAsync(gameAssetUrl(file)).then(texture=>{if(this.disposed||this.actor!==actor){texture.dispose();return;}actor.attachAtlas(kind,texture);},()=>{/* Optional animation can retry on the next scene load. */});
    }
    this.actor.speak(this.speaking,this.readMouth);
    this.host!.dataset.vendorPerformance=performance?'ready':'greeting-only';
   }
   else if(this.vendor){this.actor=(version==='rapier-0.21-v8'||version==='rapier-0.21-v9')?new NaturalVendorActor(this.vendor,this.targets.find(t=>t.kind==='vendor')!.height):new VendorActor(this.vendor);this.actor.speak(this.speaking);}
   this.particles=new T.InstancedMesh(new T.OctahedronGeometry(.020,0),new T.MeshBasicMaterial({color:0xffd46c}),72);this.particles.visible=false;this.particles.frustumCulled=false;for(let i=0;i<72;i++)this.particles.setColorAt(i,new T.Color([0xffda72,0xffad58,0xff687c,0xffefbf][i%4]!));this.scene.add(this.particles);
   this.subtitleHeight=this.targets.find(t=>t.kind==='vendor')?.height??.86;
   this.version=version;if(this.renderer){this.renderer.shadowMap.autoUpdate=!spriteVendor;this.renderer.shadowMap.needsUpdate=true;}this.shadowCache.clear();this.syncBooth();this.host!.dataset.engine='ready';this.host!.dataset.physicsVersion=version;this.host!.dataset.targetCount=String(this.targets.filter(t=>t.kind!=='vendor').length);this.syncCrown();this.syncCleared();this.aim(legacy?{x:-.225,power:.16}:{x:-.10762254901960785,power:0});this.guide.visible=false;this.resize();
   if(loading)loading.hidden=true;
  }catch(e){if(loading)loading.hidden=true;if(error)error.hidden=false;throw e;}
 }
 async prepare(_mode:Mode,_roundId:string):Promise<void>{await this.ensureWorld();if(this.contextRestored)await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Graphics recovery is still pending')),3000);this.contextRestored!.then(()=>{clearTimeout(timer);resolve();});});if(this.disposed||this.lost||!this.version)throw new Error('The 3D view is not ready');}
 private makeRing(color:number):T.Mesh{const m=new T.Mesh(new T.TorusGeometry(RING.radius,RING.tube,10,48),new T.MeshStandardMaterial({color,metalness:.05,roughness:.48}));m.rotation.x=-Math.PI/2;m.castShadow=true;return m;}
 aim(input:ThrowInput):void{
  this.aimInput={...input};if(!this.held||this.active)return;this.held.visible=true;this.ring!.visible=false;this.guide.visible=false;
  this.held.position.copy(this.heldOrigin);this.held.position.x+=T.MathUtils.clamp(input.x,-1,1)*.07;this.held.rotation.z=-input.x*.10;
  this.sizeRing(this.held,this.round?.mode==='magic'?(input.ringScale??1):1);this.held.scale.setScalar(this.held.userData.baseScale??1);
  (this.held.material as T.MeshStandardMaterial).color.setHex(ringColor(this.round?.throws??0));
  if(this.round?.mode==='magic'){
   this.held.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(this.held);let bottom=1;
   for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])bottom=Math.min(bottom,new T.Vector3(x,y,z).project(this.camera).y);
   if(bottom<-.97){const projected=this.held.position.clone().project(this.camera);projected.y+=-.97-bottom;this.held.position.copy(projected.unproject(this.camera));}
  }
 }
 setThrowPending(pending:boolean):void{
  this.acceptingThrow=pending;this.acceptAt=performance.now();
  if(this.host)this.host.dataset.throwAcceptance=pending?'pending':'ready';
  if(!pending&&!this.active)this.aim(this.aimInput);
 }
 canGrabRing(x:number,y:number):boolean{if(!this.held?.visible||this.active)return false;this.held.updateMatrixWorld(true);const box=new T.Box3().setFromObject(this.held),lo=new T.Vector2(1,1),hi=new T.Vector2(-1,-1);for(const px of [box.min.x,box.max.x])for(const py of [box.min.y,box.max.y])for(const pz of [box.min.z,box.max.z]){const p=new T.Vector3(px,py,pz).project(this.camera);lo.min(new T.Vector2(p.x,p.y));hi.max(new T.Vector2(p.x,p.y));}return x>=lo.x-.08&&x<=hi.x+.08&&y>=lo.y-.10&&y<=hi.y+.10;}
 setSpeaking(active:boolean,readMouth?:()=>number):void{
  this.speaking=active;
  this.readMouth=active?readMouth:undefined;
  if(this.actor instanceof SpriteVendorActor)this.actor.speak(active,this.readMouth);
  else this.actor?.speak(active);
 }
 throw(input:ThrowInput,signal:AbortSignal,resume?:PendingThrow,checkpoint?:(step:number)=>Promise<void>):Promise<ThrowResult>{
  if(this.active||!this.version||signal.aborted)return Promise.reject(new Error('Throw unavailable'));
  if(resume&&resume.physicsVersion!==this.version)return Promise.reject(new Error('Saved physics version does not match the visible stall'));
this.dismissFeedback();this.held!.visible=false;this.ring!.visible=true;this.guide.visible=false;
  this.extraRings.forEach(r=>{r.visible=false;});
  (this.ring!.material as T.MeshStandardMaterial).color.setHex(ringColor(Math.max(0,(this.round?.throws??1)-(this.round?.mode==='shower'?10:1))));
  const targets=this.targets.map(t=>({...t})).filter(t=>!isClearing(this.round?.mode??'')||!(t.kind==='vendor'?(this.round?.vendorHits??0)>=5:this.round?.cleared?.includes(t.id)));
  const sim=this.round&&isSpecial(this.round.mode)?new SpecialSimulation(targets,this.meshes,{...input,showerPattern:resume?(resume.showerPattern??1):(input.showerPattern??2)},this.round.mode==='shower',this.round.mode==='magic',this.targets,this.simulationCache):this.version==='rapier-0.21-v1'?new LegacySimulation(this.targets,this.meshes,input):this.simulationCache.create(targets,this.meshes,input);
  if(sim instanceof SpecialSimulation)while(this.extraRings.length<sim.rings.length-1){const mesh=this.makeRing(ringColor(this.extraRings.length+1));mesh.visible=false;this.scene.add(mesh);this.extraRings.push(mesh);}
  const replayed=resume?sim.replay(resume.step):null;if(sim instanceof SpecialSimulation)sim.drainConfirmations();
  if(resume&&this.actor instanceof SpriteVendorActor)this.actor.update(0,true,this.settings.reduceMotion,false,true);
  if(replayed){if(sim instanceof SpecialSimulation)this.applySpecialPoses(sim,input.ringScale??1);else this.applyPose(replayed);this.held!.visible=true;sim.dispose();return Promise.resolve({...replayed,landings:replayed.landings??[{position:{...replayed.position},rotation:{...replayed.rotation}}]});}
  const origin=this.version==='rapier-0.21-v1'?legacyPosition:launchPosition,visualOffset=this.held!.position.clone().sub(new T.Vector3(origin.x,origin.y,origin.z));
  return new Promise((resolve,reject)=>{
   const clean=()=>{flight.checkpoints?.cancel();signal.removeEventListener('abort',abort);};
   const fail=(error:unknown)=>{if(this.active!==flight)return;if(!flight.finished)sim.dispose();flight.finished=true;this.active=null;clean();this.ring!.visible=false;this.extraRings.forEach(r=>{r.visible=false;});this.aim(this.aimInput);reject(error);};
   const abort=()=>fail(new Error('Original throw remains saved'));
   const flight:Active={sim,input,shot:resume?.shot??'live',notified:false,visualOffset,resolve:v=>{clean();resolve(v);},reject:e=>{clean();reject(e);},finished:false,cancel:abort};
   if(checkpoint)flight.checkpoints=new FlightCheckpoints(checkpoint,fail);
   // Advance one fixed step on the first painted flight frame, rather than
   // drawing the release pose once more while waiting for a second frame.
   this.active=flight;this.previous=0;this.accumulator=DT;signal.addEventListener('abort',abort,{once:true});
   const started=Number(this.host?.closest<HTMLElement>('#game-viewport')?.dataset.releaseStartedAt);this.motionProbe=started>0&&performance.now()-started<5000?{started,step:sim.steps}:null;
  });
 }
 feedback(result:ThrowResult,award:Award):void{this.ring!.visible=false;this.extraRings.forEach(r=>{r.visible=false;});this.syncRingTrail();this.syncCrown();if(this.settings.reduceMotion)return;this.actor?.react(award.total>0);const t=this.targets.find(t=>t.id===(result.instance??result.target??result.product));if(t){this.effect={at:performance.now(),position:new T.Vector3(t.x,t.top+t.height*.5,t.z),id:t.kind==='vendor'?null:t.id};if(this.particles)this.particles.visible=award.total>0;}}
 dismissFeedback():void{this.effect=null;if(this.particles)this.particles.visible=false;for(const g of this.productGroups.values()){g.position.y=g.userData.baseY;g.rotation.z=0;}}
 private confirmCatch(flight:Active,index:number,result:ThrowResult&{catches?:import('./types.js').CatchResult[]}):void{
  if(this.acceptingThrow)return;
  const catches=result.catches??(result.product||result.target?[{product:result.product,instance:result.instance,points:result.points,target:result.target}]:[]);
  if(!catches.length)return;flight.notified=true;
  // Prediction events are diagnostic only. Visible celebration is triggered by
  // feedback() after the saved settlement, never by a local catch prediction.
  this.catchListener({shot:flight.shot,index,catches});
 }
 private syncCrown():void{if(!this.version||!this.vendor)return;const count=Math.min(10,this.round?.vendorHits??0);if(count===this.crownCount)return;while(this.crown.children.length){const m=this.crown.children[0] as T.Mesh;this.crown.remove(m);m.geometry.dispose();(m.material as T.Material).dispose();}this.crownCount=count;const t=this.targets.find(t=>t.kind==='vendor')!;for(let i=0;i<count;i++){const r=this.makeRing([0xf1c45a,0xe879ad,0x41bdae][i%3]!);r.position.set(t.x,t.height*.91+i*.021,t.z);this.crown.add(r);}}
 private tick=(now:number):void=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.tick);if(document.hidden||this.lost){this.previous=0;return;}
  const start=performance.now(),rawDelta=this.previous?(now-this.previous)/1000:0,delta=Math.min(rawDelta,.1);this.previous=now;
  if(rawDelta>0){this.frames.push(rawDelta*1000);if(this.frames.length>120)this.frames.shift();}
  const flight=this.active;if(flight&&!this.paused&&!flight.finished){this.accumulator+=delta;let count=0;while(this.accumulator>=DT&&count++<12){this.accumulator-=DT;const result=flight.sim.step();
    if(flight.sim instanceof SpecialSimulation){for(const event of flight.sim.drainConfirmations()){if(event.result.reason==='catch')this.confirmCatch(flight,event.index,event.result);}}
    if(result){
     if(!(flight.sim instanceof SpecialSimulation)&&result.reason==='catch')this.confirmCatch(flight,0,result);
     if(flight.sim instanceof SpecialSimulation)this.applySpecialPoses(flight.sim,this.round?.pendingThrow?.ringScale??1);else this.applyPose(result);
     flight.finished=true;flight.sim.dispose();
     void (flight.checkpoints?.finish()??Promise.resolve()).then(()=>{if(this.active!==flight)return;this.active=null;this.held!.visible=true;flight.resolve({...result,landings:result.landings??[{position:{...result.position},rotation:{...result.rotation}}]});},error=>{if(this.active===flight){this.active=null;flight.reject(error);}});
     break;
    }
    if(flight.sim.steps%60===0)flight.checkpoints?.request(flight.sim.steps);
   }
   if(this.active&&!this.active.finished){if(this.active.sim instanceof SpecialSimulation)this.applySpecialPoses(this.active.sim,this.round?.pendingThrow?.ringScale??1);else this.applyPose({position:this.active.sim.body.translation(),rotation:this.active.sim.body.rotation()});}
  }
  if(this.acceptingThrow&&!flight&&this.held&&!this.paused&&!this.settings.reduceMotion){const t=Math.min(1,(now-this.acceptAt)/120),scale=this.held.userData.baseScale??1;this.held.scale.setScalar(scale*(1-.06*t));this.held.rotation.z=-this.aimInput.x*.10+.10*t;}
  if(this.effect&&!this.paused){const t=(now-this.effect.at)/1000;if(t>1.1)this.dismissFeedback();else{const o=new T.Object3D();for(let i=0;i<72;i++){const a=i*2.39996,s=.45+(i%7)*.11;o.position.copy(this.effect.position).add(new T.Vector3(Math.cos(a)*t*s,t*1.1-.7*t*t,Math.sin(a)*t*s));o.scale.setScalar(Math.max(0,1-t));o.rotation.set(t*3+i,t*2,0);o.updateMatrix();this.particles?.setMatrixAt(i,o.matrix);}if(this.particles)this.particles.instanceMatrix.needsUpdate=true;if(!this.active&&this.effect.id){const g=this.productGroups.get(this.effect.id);if(g)g.position.y=g.userData.baseY+Math.sin(Math.min(t,1)*Math.PI)*.025;}}}
  if(this.actor instanceof SpriteVendorActor){
   if(flight?.input.experience===2&&flight.input.vendorMotion)this.actor.follow(vendorOffset(flight.input,flight.sim.steps),delta,vendorDepth(flight.input,flight.sim.steps));
   if(this.round?.challenge)this.actor.follow(0,0,0);
   this.actor.update(delta,!!flight&&flight.input.experience!==2,this.settings.reduceMotion,this.paused,!!flight||!!this.round?.challenge);
   this.crown.position.x=this.actor.offsetX;this.crown.position.z=this.actor.offsetZ;this.host!.dataset.vendorActivity=this.actor.activity;this.host!.dataset.vendorOffsetX=this.actor.offsetX.toFixed(3);this.host!.dataset.vendorOffsetZ=this.actor.offsetZ.toFixed(3);
  }else this.actor?.update(Math.min(rawDelta,1),false,this.settings.reduceMotion,this.paused);
  if(this.renderer&&!this.renderer.shadowMap.autoUpdate&&this.renderer.shadowMap.enabled){if(this.shadowCache.changed(this.scene))this.renderer.shadowMap.needsUpdate=true;if(this.renderer.shadowMap.needsUpdate)this.shadowUpdates++;}
  this.renderer?.render(this.scene,this.camera);
  if(this.vendor&&this.subtitle?.visible){this.subtitleHead.copy(this.vendor.position);this.subtitleFeet.copy(this.vendor.position).project(this.camera);this.subtitleHead.y+=this.subtitleHeight;this.subtitleHead.project(this.camera);this.subtitle.update(this.subtitleHead,this.subtitleFeet.y,now);}
  this.renderTimes.push(performance.now()-start);if(this.renderTimes.length>120)this.renderTimes.shift();
  if(this.motionProbe&&flight&&flight.sim.steps>this.motionProbe.step&&this.host){this.host.dataset.releaseToMotionMs=(performance.now()-this.motionProbe.started).toFixed(1);this.motionProbe=null;}
  if(this.host&&++this.frameCount%30===0){const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/Math.max(1,v.length);this.host.dataset.diagnostics=JSON.stringify({physicsVersion:this.version,actorPose:this.actor?.pose,actorMode:this.actor instanceof SpriteVendorActor?'authored-frames':'legacy-3d-rig',guideVisible:this.guide.visible,products:this.targets.filter(t=>t.kind!=='vendor').length,step:this.active?.sim.steps??0,paused:this.paused,frameIntervalMs:+mean(this.frames).toFixed(2),jsFrameMs:+mean(this.renderTimes).toFixed(2),shadowUpdates:this.shadowUpdates,drawCalls:this.renderer?.info.render.calls,triangles:this.renderer?.info.render.triangles,textures:this.renderer?.info.memory.textures,geometries:this.renderer?.info.memory.geometries});}
 };
 private applySpecialPoses(sim:SpecialSimulation,scale:number):void{
  const meshes=[this.ring!,...this.extraRings];
  sim.rings.forEach((ring,i)=>{const mesh=meshes[i]!;mesh.visible=!(sim.modern&&outsideFlight(ring.body.translation(),scale));const p=ring.body.translation(),shape=ringShape(scale);const material=mesh.material as T.MeshStandardMaterial;material.transparent=true;material.opacity=sim.modern?T.MathUtils.clamp((2.46-Math.abs(p.x)-shape.radius-shape.tube)/.12,0,1):1;if(sim.resultAt(i)?.reason==='miss'&&!retainedInPlay(p))material.opacity*=Math.max(0,1-(sim.steps-sim.resultAt(i)!.steps)/90);mesh.position.copy(p);this.sizeRing(mesh,scale,sim.modern);mesh.scale.setScalar(1);const settled=sim.resultAt(i);if(settled?.reason!=='catch'&&settled&&sim.steps-settled.steps>90&&!retainedInPlay(settled.position))mesh.visible=false;mesh.quaternion.copy(ring.body.rotation()).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));(mesh.material as T.Material).depthTest=true;(mesh.material as T.Material).depthWrite=true;(mesh.material as T.MeshStandardMaterial).color.setHex(ringColor(Math.max(0,(this.round?.throws??sim.rings.length)-sim.rings.length)+i));});
  if(this.host)this.host.dataset.activeRings=String(sim.rings.length);
 }
 private applyPose(p:{position:{x:number;y:number;z:number};rotation:{x:number;y:number;z:number;w:number}}):void{this.ring!.visible=!(this.active?.input.experience===2&&outsideFlight(p.position));this.sizeRing(this.ring!,1);const blend=this.active?Math.max(0,1-this.active.sim.steps/18):0;this.ring!.position.copy(p.position);if(this.active)this.ring!.position.addScaledVector(this.active.visualOffset,blend);this.ring!.scale.setScalar(1+((this.held?.scale.x??1)-1)*blend);setRingOverlay(this.ring!,blend>0);this.ring!.quaternion.set(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));}
 private resize():void{
  if(!this.host||!this.renderer)return;const w=this.host.clientWidth,h=this.host.clientHeight;if(w<1||h<1)return;this.renderer.setSize(w,h,false);const aspect=w/h;
  const overlayShell=this.host.closest('.stall-shell');
  if(overlayShell&&this.version){
   if(!(this.camera instanceof T.OrthographicCamera))this.camera=new T.OrthographicCamera(-1,1,1,-1,.02,60);
   const portrait=matchMedia('(max-width:760px) and (orientation:portrait)').matches;
   const compact=this.version==='rapier-0.21-v10'||this.version==='rapier-0.21-v11';
   const stallWidth=compact?4.96:6.10;
   const mobileLandscape=document.documentElement.dataset.gameLayout==='mobile-landscape';
   const frame=composeMarketOverlay(this.camera,aspect,portrait,stallWidth,compact?.32:.26,mobileLandscape);
   if(this.held){
    // These anchors share the CSS ticket center. Portrait puts both tickets below the ring.
    const ringY=portrait?1-2*(h-106)/h:-.87;
    this.sizeRing(this.held,1);positionHeldRing(this.held,this.version==='rapier-0.21-v1'?legacyPosition:launchPosition,true,this.camera,compact,{x:0,y:ringY});
    if(portrait)this.held.scale.multiplyScalar(1.2);
    this.held.userData.baseScale=this.held.scale.x;this.heldOrigin.copy(this.held.position);this.aim(this.aimInput);
   }
   const outside=this.fitPoints.filter(point=>{const p=point.clone().project(this.camera);return Math.abs(p.x)>1||Math.abs(p.y)>1||p.z>1;}).length;
   this.host.dataset.cameraFit=JSON.stringify({projection:'market-overlay',outsideBounds:outside,aspect:+aspect.toFixed(3),width:+frame.width.toFixed(3),height:+frame.height.toFixed(3),distance:+frame.distance.toFixed(3)});
   return;
  }
  if(aspect>=1){
   if(!(this.camera instanceof T.OrthographicCamera))this.camera=new T.OrthographicCamera(-1,1,1,-1,.02,60);
   const market=['rapier-0.21-v5','rapier-0.21-v6','rapier-0.21-v7','rapier-0.21-v8','rapier-0.21-v9','rapier-0.21-v10','rapier-0.21-v11'].includes(this.version??''),hud=this.host.closest('.game-shell')?.querySelector<HTMLElement>('.hud'),footer=this.host.closest('.game-shell')?.querySelector<HTMLElement>('.game-links'),overlay=((hud&&getComputedStyle(hud).position==='absolute'?hud.getBoundingClientRect().height:0)+(footer&&getComputedStyle(footer).position==='absolute'?footer.getBoundingClientRect().height:0))/h,frame=composeCompactStall(this.camera,aspect,market,overlay,this.version==='rapier-0.21-v8'||this.version==='rapier-0.21-v9'||this.version==='rapier-0.21-v10',this.version==='rapier-0.21-v9',this.version==='rapier-0.21-v10',this.version==='rapier-0.21-v11');const outside=this.fitPoints.filter(point=>{const p=point.clone().project(this.camera);return Math.abs(p.x)>1||Math.abs(p.y)>1||p.z>1;}).length;
   // The unused ring is a held UI prop. Its physical launch stays versioned.
   if(this.held){this.sizeRing(this.held,1);positionHeldRing(this.held,this.version==='rapier-0.21-v1'?legacyPosition:launchPosition,market,this.camera,this.version==='rapier-0.21-v11');this.held.userData.baseScale=this.held.scale.x;this.heldOrigin.copy(this.held.position);this.aim(this.aimInput);}
   this.host.dataset.cameraFit=JSON.stringify({projection:'compact-orthographic',outsideBounds:outside,aspect:+aspect.toFixed(3),width:+frame.width.toFixed(3),height:+frame.height.toFixed(3),distance:+frame.distance.toFixed(3)});
  }else{
   if(!(this.camera instanceof T.PerspectiveCamera))this.camera=new T.PerspectiveCamera(43,aspect,.02,60);
   if(this.held){this.held.position.copy(this.version==='rapier-0.21-v1'?legacyPosition:launchPosition);this.held.rotation.x=-Math.PI/2;this.held.scale.setScalar(1);this.held.userData.baseScale=this.held.scale.x;this.heldOrigin.copy(this.held.position);this.aim(this.aimInput);}
   this.camera.aspect=aspect;this.camera.fov=43;let distance=Math.max(6.4,4.0/aspect);this.camera.updateProjectionMatrix();let outside=0;
   for(let attempt=0;attempt<45;attempt++){this.camera.position.set(.18,distance*.468,distance);this.camera.lookAt(.13,.78,-.05);this.camera.updateMatrixWorld();outside=this.fitPoints.filter(point=>{const p=point.clone().project(this.camera);return Math.abs(p.x)>.94||Math.abs(p.y)>.94||p.z>1;}).length;if(!outside)break;distance*=1.035;}
   this.host.dataset.cameraFit=JSON.stringify({projection:'portrait-perspective',outsideBounds:outside,distance:+distance.toFixed(3),aspect:+aspect.toFixed(3)});
  }
 }
 debugContext(lost:boolean):void{if(lost)this.renderer?.forceContextLoss();else this.renderer?.forceContextRestore();}
 private onLost=(e:Event):void=>{e.preventDefault();this.lost=true;this.previous=0;this.contextRestored=new Promise(resolve=>{this.restored=resolve;});if(this.host)this.host.dataset.context='lost';this.listener();};
 private onRestored=():void=>{this.lost=false;this.shadowCache.clear();if(this.renderer)this.renderer.shadowMap.needsUpdate=true;this.restored?.();this.restored=null;this.contextRestored=null;this.previous=0;if(this.host)this.host.dataset.context='restored';};
 private releaseScene():void{this.subtitle?.unanchor();if(this.warmup!==undefined){cancelIdleCallback(this.warmup);this.warmup=undefined;}this.simulationCache.clear();this.ringTrail?.mesh.dispose();this.ringTrail=null;this.extraRings=[];this.actor?.dispose();this.actor=null;this.materialEnvironment?.dispose();this.materialEnvironment=null;this.scene.environment=null;const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();if(this.scene.background instanceof T.Texture)textures.add(this.scene.background);this.scene.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);}}});for(const t of textures){const bitmap=t.source.data;t.dispose();if(typeof ImageBitmap!=='undefined'&&bitmap instanceof ImageBitmap)bitmap.close();}for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
 private legacyLowTarget(id:string):T.Group{const g=new T.Group(),add=(v:T.BufferGeometry,c:number)=>g.add(new T.Mesh(v,new T.MeshStandardMaterial({color:c,roughness:.65})));if(id==='market-lantern'){add(new T.SphereGeometry(.078,20,12).scale(1,1.28,1).translate(0,.145,0),0xd52c1b);for(const y of [.04,.251])add(new T.CylinderGeometry(.047,.047,.025,20).translate(0,y,0),0xe6b84d);add(new T.CylinderGeometry(.015,.015,.04,12).translate(0,.02,0),0x9c271c);}else{add(new T.CylinderGeometry(.014,.014,.16,12).translate(0,.08,0),0x9b642a);add(new T.CylinderGeometry(.085,.085,.055,24).rotateX(Math.PI/2).translate(0,.2,0),0xbd3021);}return g;}
 dispose():void{if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);this.observer?.disconnect();this.subtitle?.dispose();this.subtitle=null;this.active?.cancel();this.releaseScene();this.renderer?.domElement.removeEventListener('webglcontextlost',this.onLost);this.renderer?.domElement.removeEventListener('webglcontextrestored',this.onRestored);this.renderer?.dispose();this.renderer?.domElement.remove();}
}

