import RAPIER from '@dimforge/rapier3d-compat';
import {DT,RING,MAX_STEPS} from './types.js';
import type {Vec3,TargetSpec,MeshData,LaunchInput,PhysicalResult,CatchResult} from './types.js';
import {ringShape,outsideFlight,vendorOffset,vendorDepth} from './play-space.js';
export {initPhysics,decodeMeshes} from './physics-v1.js';
import {launchVelocity,launchPosition} from './launch.js';
export {launchVelocity,launchPosition} from './launch.js';
import {sectionIsCaught,seatIsCaught} from './catch-section.js';
export interface ReplayTemplate {bytes:Uint8Array;body:number;vendor:number|null;vendorBase?:TargetSpec}
export function ringIsAround(position:Vec3,rotation:{x:number;y:number;z:number;w:number},velocity:Vec3,spin:Vec3,target:TargetSpec,scale=1):boolean {
 const upY=1-2*(rotation.x*rotation.x+rotation.z*rotation.z),minY=target.catchMinY??target.top+.006,maxY=target.catchMaxY??target.top+.047;
 return Math.abs(upY)>(target.kind==='vendor'?.70:.94)&&Math.hypot(velocity.x,velocity.y,velocity.z)<.045&&Math.hypot(spin.x,spin.y,spin.z)<.22&&position.y>=minY&&position.y<=maxY&&Math.hypot(position.x-(target.catchX??target.x),position.z-(target.catchZ??target.z))+target.radius<=RING.inner*scale;
}
export function magicRingIsAround(p:Vec3,q:{x:number;y:number;z:number;w:number},v:Vec3,w:Vec3,t:TargetSpec,scale:number,allowSeat=true):boolean{
 if(t.kind==='vendor'||scale<=1.1)return ringIsAround(p,q,v,w,t,scale);
 const nx=2*(q.x*q.y-q.z*q.w),ny=1-2*(q.x*q.x+q.z*q.z),nz=2*(q.y*q.z+q.x*q.w);
 if(Math.abs(ny)<.70||Math.hypot(v.x,v.y,v.z)>=.045||Math.hypot(w.x,w.y,w.z)>=.22)return false;
 const dx=(t.catchX??t.x)-p.x,dz=(t.catchZ??t.z)-p.z,dy=-(nx*dx+nz*dz)/ny,planeY=p.y+dy;
 if(planeY<.006||planeY>t.top+t.height-.006)return false;
 if(!allowSeat&&planeY<t.top+.004)return false;
 const radius=planeY<t.top?Math.max(t.radius,(t.stoolSize??.40)/Math.SQRT2):t.radius;
 return Math.hypot(dx,dy,dz)+radius<=RING.inner*scale;
}
export class TossSimulation {
 readonly world:RAPIER.World;readonly body:RAPIER.RigidBody;steps=0;
 private stable=new Map<string,number>();private settledFor=0;private result:PhysicalResult|null=null;
 private vendorBody:RAPIER.RigidBody|null=null;private vendorBase:TargetSpec|undefined;
 constructor(readonly targets:TargetSpec[],meshes:Map<string,MeshData>,input:LaunchInput,drop?:{position:Vec3;velocity?:Vec3;tilt?:number;spin?:Vec3},private options:{world?:RAPIER.World;scale?:number;multiHit?:boolean;environmentTargets?:TargetSpec[];restore?:ReplayTemplate}={}){
  this.input=input;this.meshes=meshes;
  this.world=options.restore?RAPIER.World.restoreSnapshot(options.restore.bytes):options.world??new RAPIER.World({x:0,y:-9.81,z:0});this.world.timestep=DT;
  if(options.restore){
   this.body=this.world.getRigidBody(options.restore.body);
   const p=drop?.position??launchPosition,a=drop?.tilt??0;
   this.body.setTranslation(p,true);this.body.setRotation({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)},true);
   this.body.setLinvel(drop?.velocity??launchVelocity(input),true);this.body.setAngvel(drop?.spin??{x:0,y:drop?0:.35,z:0},true);
   if(options.restore.vendor!==null&&options.restore.vendorBase){
    this.vendorBody=this.world.getRigidBody(options.restore.vendor);this.vendorBase={...options.restore.vendorBase};
    const t=targets.find(t=>t.kind==='vendor')!,x=this.vendorBase.x+vendorOffset(input,0),z=this.vendorBase.z+vendorDepth(input,0);
    this.vendorBody.setTranslation({x,y:this.vendorBase.top,z},true);this.vendorBody.setNextKinematicTranslation({x,y:this.vendorBase.top,z});
    t.x=x;t.z=z;t.catchX=(this.vendorBase.catchX??this.vendorBase.x)+x-this.vendorBase.x;t.catchZ=(this.vendorBase.catchZ??this.vendorBase.z)+z-this.vendorBase.z;
   }
   return;
  }
  if(!options.world){
  this.world.createCollider(RAPIER.ColliderDesc.cuboid(4,.05,4).setTranslation(0,-.05,0).setFriction(.72).setRestitution(.02));
  const activeIds=new Set(targets.map(t=>t.id));
  for(const environmentTarget of options.environmentTargets??targets){
   const t=targets.find(t=>t.id===environmentTarget.id)??environmentTarget;
   if(t.kind!=='vendor'){const half=(t.stoolSize??.40)/2,depth=(t.stoolThickness??.036)/2;this.world.createCollider(RAPIER.ColliderDesc.cuboid(half,depth,half).setTranslation(t.x,t.top-depth,t.z).setFriction(.65));}
   if(!activeIds.has(t.id))continue;
   const mesh=meshes.get(t.id);if(!mesh)throw new Error('Missing collision mesh');
   const collider=RAPIER.ColliderDesc.trimesh(mesh.positions,mesh.indices).setFriction(.55).setRestitution(.025);
   if(t.kind==='vendor'&&input.experience===2&&input.vendorMotion){
    this.vendorBase={...t};this.vendorBody=this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(t.x+input.vendorMotion.from,t.top,t.z+vendorDepth(input,0)));
    this.world.createCollider(collider,this.vendorBody);t.x+=input.vendorMotion.from;if(t.catchX!==undefined)t.catchX+=input.vendorMotion.from;const dz=vendorDepth(input,0);t.z+=dz;if(t.catchZ!==undefined)t.catchZ+=dz;
   }else this.world.createCollider(collider.setTranslation(t.x,t.top,t.z));
  }
  }
  const p=drop?.position??launchPosition,v=drop?.velocity??launchVelocity(input),a=drop?.tilt??0;
  this.body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)}).setLinvel(v.x,v.y,v.z).setAngvel(drop?.spin??{x:0,y:drop?0:.35,z:0}).setCcdEnabled(true).setLinearDamping(.045).setAngularDamping(.35));
  const shape=ringShape(options.scale??1,input.experience===2);
  for(let i=0;i<RING.segments;i++){const a=i/RING.segments*2*Math.PI,b=(i+1)/RING.segments*2*Math.PI,x1=shape.radius*Math.cos(a),z1=shape.radius*Math.sin(a),x2=shape.radius*Math.cos(b),z2=shape.radius*Math.sin(b),dx=x2-x1,dz=z2-z1,length=Math.hypot(dx,dz);this.world.createCollider(RAPIER.ColliderDesc.capsule(length/2,shape.tube).setTranslation((x1+x2)/2,0,(z1+z2)/2).setRotation({x:dz/length*Math.SQRT1_2,y:0,z:-dx/length*Math.SQRT1_2,w:Math.SQRT1_2}).setDensity(350).setFriction(.65).setRestitution(.035),this.body);}
 }
 private input:LaunchInput;private meshes:Map<string,MeshData>;
 advanceVendor(step=this.steps+1):void{if(this.vendorBody&&this.vendorBase){const x=this.vendorBase.x+vendorOffset(this.input,step),z=this.vendorBase.z+vendorDepth(this.input,step);this.vendorBody.setNextKinematicTranslation({x,y:this.vendorBase.top,z});const t=this.targets.find(t=>t.kind==='vendor')!;t.x=x;t.z=z;t.catchX=(this.vendorBase.catchX??this.vendorBase.x)+x-this.vendorBase.x;t.catchZ=(this.vendorBase.catchZ??this.vendorBase.z)+z-this.vendorBase.z;}}

 step(advance=true):PhysicalResult|null {
  if(this.result)return this.result;if(advance){this.advanceVendor();this.world.step();}this.steps++;
  const p=this.body.translation(),q=this.body.rotation(),v=this.body.linvel(),w=this.body.angvel();
  // One deterministic candidate: a single ring never scores multiple targets.
  const caught:TargetSpec[]=[];
  for(const t of this.targets){
   // Large rings may rest across unequal stool heights. Intersect each target's
   // vertical column with the ring plane; a touch or an upright ring is no catch.
   const scale=this.options.scale??1,catchScale=this.input.experience===2?ringShape(scale).inner/RING.inner:scale;
   const original=this.options.multiHit?magicRingIsAround(p,q,v,w,t,catchScale,this.input.catchRule!==4):ringIsAround(p,q,v,w,t,catchScale);
   const around=original||(this.input.catchRule!==undefined&&t.kind!=='vendor'&&(sectionIsCaught(p,q,v,w,t,this.meshes.get(t.id)!,scale,this.input.catchRule)||(this.input.catchRule===3&&seatIsCaught(p,q,v,w,t,scale))));
   const seconds=around?(this.stable.get(t.id)??0)+DT:0;
   this.stable.set(t.id,seconds);if(seconds>=.45){if(!this.options.multiHit)return this.finish(t,'catch',seconds);caught.push(t);}
  }
  if(caught.length){const result=this.finish(caught[0]!,'catch',.45);result.catches=caught.map(t=>this.catchResult(t));return result;}
  const still=Math.hypot(v.x,v.y,v.z)<.045&&Math.hypot(w.x,w.y,w.z)<.22;this.settledFor=still?this.settledFor+DT:0;
  if(this.input.experience===2&&outsideFlight(p,this.options.scale??1))return this.finish(null,'miss',0);
  if(this.settledFor>=.8||p.y<-.8||Math.abs(p.x)>3.8||Math.abs(p.z)>3.8)return this.finish(null,'miss',0);
  return this.steps>=MAX_STEPS?this.finish(null,'timeout',0):null;
 }
 private finish(t:TargetSpec|null,reason:PhysicalResult['reason'],seconds:number):PhysicalResult {return this.result={product:t&&t.kind!=='vendor'?(t.productId??t.id):null,...(t?.productId?{instance:t.id}:{}),points:t?.points??0,...(t?.kind==='vendor'?{target:'vendor-head' as const}:{}),reason,steps:this.steps,position:{...this.body.translation()},rotation:{...this.body.rotation()},stableSeconds:seconds};}
 replay(steps:number):PhysicalResult|null {let result:PhysicalResult|null=null;while(this.steps<steps&&!result)result=this.step();return result;}
 template():ReplayTemplate{if(this.steps!==0)throw new Error('Only an unstepped world can be a replay template');return {bytes:this.world.takeSnapshot(),body:this.body.handle,vendor:this.vendorBody?.handle??null,...(this.vendorBase?{vendorBase:{...this.vendorBase}}:{})};}
 private catchResult(t:TargetSpec):CatchResult{return {product:t.kind==='vendor'?null:(t.productId??t.id),instance:t.id,points:t.points,...(t.kind==='vendor'?{target:'vendor-head' as const}:{})};}
 dispose():void{if(!this.options.world)this.world.free();}
}
