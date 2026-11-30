import {walkRoute,walkPose} from './vendor-path.js';
import type {WalkPoint} from './vendor-path.js';
import * as T from 'three';
import {performanceCell, walkFrame, WALK_FRAME_COUNT} from './vendor-performance.js';

/** Whole-frame playback: no skinning, vertex distortion or image crossfades. */
export class SpriteVendorActor {
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private time=0;private greeting=0;private speaking=false;private reaction=false;private frame=0;
 private readMouth:(()=>number)|undefined;
 private destination:number|null=null;private route:WalkPoint[]=[];private routeTime=0;private readonly homeZ:number;
 private idleWait=0;

 private traveled=0;
 private reactionTime=0;private reactionKind=0;
 private readonly homeX:number;
 private action:'idle'|'greet'|'speak'|'walk'|'clap'|'present'|'hat'='idle';
 constructor(private group:T.Group,private texture:T.Texture,height:number,private performance?:T.Texture,private random:()=>number=Math.random,private reactions?:T.Texture,private greetingReady=true){
  this.homeX=group.position.x;this.homeZ=group.position.z;
  this.rest();
  for(const atlas of [texture,performance,reactions]){
   if(!atlas)continue;
   atlas.colorSpace=T.SRGBColorSpace;
   atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;
   atlas.generateMipmaps=false;
   atlas.minFilter=atlas.magFilter=T.LinearFilter;
   atlas.repeat.set(1/4,1/3);
  }
  // Packed body is 352px of a 384px cell; feet remain at exactly y=0.
  const h=height*384/352,w=h*256/384;
  this.mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.04,depthWrite:true,toneMapped:false,side:T.DoubleSide}));
  this.mesh.position.y=h/2-height*16/352;this.mesh.name='vendor-authored-sprite';group.add(this.mesh);
  const shadow=new T.Mesh(new T.CircleGeometry(.145,32),new T.MeshBasicMaterial({color:0x35110b,transparent:true,opacity:.22,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.scale.y=.60;shadow.position.set(0,.006,0);shadow.name='vendor-foot-shadow';group.add(shadow);this.setFrame(0);
 }
 speak(active:boolean,readMouth?:()=>number):void{
  if(!this.performance&&active&&!this.speaking&&this.greeting===0)this.greeting=.001;
  this.speaking=active;
  this.readMouth=active?readMouth:undefined;
 }
 react(happy:boolean):void{this.reaction=happy;if(this.reactions){this.reactionKind=happy?0:2;this.reactionTime=.001;this.greeting=0;}else this.greeting=.001;}
 follow(offset:number,delta:number,depth=0):void{const dx=offset-this.offsetX,dz=depth-this.offsetZ,distance=Math.hypot(dx,dz),direction=Math.sign(dx)||this.mesh.scale.x||1;this.traveled+=distance;this.group.position.set(this.homeX+offset,this.group.position.y,this.homeZ+depth);this.route=[];this.routeTime=0;this.destination=null;if(Math.abs(delta)>0)this.setFrame(distance>.00001?walkFrame(this.traveled):0,distance>.00001?'walk':'idle',direction);}

 get motionInput(){const route=this.route.length?([{x:this.offsetX,z:this.offsetZ},...this.remainingRoute()]):walkRoute({x:this.offsetX,z:this.offsetZ},this.random);return {from:this.offsetX,to:route.at(-1)!.x,route};}
 private remainingRoute():WalkPoint[]{let time=this.routeTime;for(let i=1;i<this.route.length;i++){const a=this.route[i-1]!,b=this.route[i]!,duration=Math.hypot(b.x-a.x,b.z-a.z)/.42;if(time<duration+1.3)return this.route.slice(i);time-=duration+1.3;}return walkRoute({x:this.offsetX,z:this.offsetZ},this.random).slice(1);}

 private setFrame(frame:number,action:typeof this.action='idle',direction=1):void{
  if(!this.greetingReady&&(action==='idle'||action==='greet')){frame=WALK_FRAME_COUNT;action='speak';}
  this.frame=frame;
  this.action=action;
  const atlas=['clap','present','hat'].includes(action)?this.reactions!:(action==='speak'||action==='walk') ? this.performance! : this.texture;
  const {column,row}=performanceCell(frame);
  atlas.offset.set(column/4,1-(row+1)/3);
  this.mesh.material.map=atlas;
  this.mesh.scale.x=direction;
 }

 private speakFrame():void{
  this.setFrame(WALK_FRAME_COUNT+(this.readMouth?.()??0),'speak');
 }
 attachAtlas(kind:'greeting'|'reactions',atlas:T.Texture):void{
  atlas.colorSpace=T.SRGBColorSpace;atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;atlas.generateMipmaps=false;atlas.minFilter=atlas.magFilter=T.LinearFilter;atlas.repeat.set(1/4,1/3);
  if(kind==='greeting'){this.texture=atlas;this.greetingReady=true;}else this.reactions=atlas;
 }

 private rest():void{
  this.destination=null;
  this.idleWait=1.2+this.random()*1.6;
 }

 private chooseIdleAction():void{
  if(!this.reactions&&this.random()<.25){this.greeting=.001;this.rest();return;}
  if(this.reactions&&this.random()<.25){this.reactionKind=1;this.reactionTime=.001;this.rest();return;}
  this.route=walkRoute({x:this.offsetX,z:this.offsetZ},this.random);this.routeTime=0;this.destination=1;

 }

 update(delta:number,contact:boolean,reduced:boolean,paused:boolean,inFlight=false):void{
  if(this.performance){
   if(reduced||contact){
    this.group.position.x=this.homeX;this.group.position.z=this.homeZ;this.route=[];
    this.rest();
    if(this.speaking&&!reduced)this.speakFrame();
    else this.setFrame(WALK_FRAME_COUNT,'speak');
    return;
   }
   if(paused){
    if(this.speaking)this.speakFrame();
    else if(this.action==='speak')this.setFrame(0);
    return;
   }
   if(this.reactionTime>0&&this.reactions){this.reactionTime+=delta;const n=Math.floor(this.reactionTime*5);if(n<8){this.setFrame(this.reactionKind*4+[0,1,2,2,2,3,3,0][n]!,(['clap','present','hat'] as const)[this.reactionKind]!);return;}this.reactionTime=0;this.rest();}
   if(this.speaking){this.speakFrame();return;}
   if(inFlight)return;
   if(this.greeting===0){
    if(this.destination!==null){
     this.routeTime+=Math.max(0,delta);const p=walkPose(this.route,this.routeTime),route=this.route,time=this.routeTime;this.follow(p.x,delta,p.z);this.route=route;this.routeTime=time;this.destination=1;if(p.done){this.route=[];this.setFrame(0);this.rest();}

     return;
    }
    this.idleWait-=Math.max(0,delta);
    if(this.idleWait<=0)this.chooseIdleAction();
   }
  }else{
   if(reduced||contact){this.setFrame(0);return;}
   if(paused)return;
  }
  if(!this.performance)this.time+=Math.max(0,delta);
  if(this.greeting>0){this.greeting+=Math.max(0,delta);const frame=Math.floor(this.greeting*10);if(frame>=12){this.greeting=0;this.reaction=false;this.setFrame(0);}else this.setFrame(frame,'greet');}
  else{this.setFrame(0);if(!this.performance&&this.time>=6.5){this.time=0;this.greeting=.001;}}
 }
 get offsetZ():number{return this.group.position.z-this.homeZ;}
 get offsetX():number{return this.group.position.x-this.homeX;}
 get activity():typeof this.action{return this.action;}
 get pose():number[]{return [this.frame,this.greeting>0?1:0,this.speaking?1:0,this.reaction?1:0];}
 dispose():void{
  // The scene disposes the current map; release the inactive atlas here.
  if(this.mesh.material.map!==this.texture)this.texture.dispose();
  if(this.performance&&this.mesh.material.map!==this.performance)this.performance.dispose();
  if(this.reactions&&this.mesh.material.map!==this.reactions)this.reactions.dispose();
 }
}
