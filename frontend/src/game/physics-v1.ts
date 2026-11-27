import RAPIER from '@dimforge/rapier3d-compat';
import {DT,RING,MAX_STEPS} from './types.js';
import type {Vec3,TargetSpec,MeshData,LaunchInput,PhysicalResult} from './types.js';
let ready:Promise<void>|null=null;
export const initPhysics=():Promise<void>=>ready??=RAPIER.init();
export const launchVelocity=(input:LaunchInput):Vec3=>({x:input.x*3.8,y:3.2+1.5*input.power,z:-(2+2*input.power)});
export const launchPosition:Vec3={x:0,y:.43,z:2.6};
export function decodeMeshes(buffer:ArrayBuffer,targets:TargetSpec[]):Map<string,MeshData>{const out=new Map<string,MeshData>();for(const t of targets){if(t.verticesOffset%4||t.indicesOffset%4||t.indicesOffset+t.indicesCount*4>buffer.byteLength)throw new Error('Invalid collision asset');out.set(t.id,{positions:new Float32Array(buffer,t.verticesOffset,t.verticesCount),indices:new Uint32Array(buffer,t.indicesOffset,t.indicesCount)});}return out;}
export function ringIsAround(position:Vec3,rotation:{x:number;y:number;z:number;w:number},velocity:Vec3,spin:Vec3,target:TargetSpec):boolean {
 const upY=1-2*(rotation.x*rotation.x+rotation.z*rotation.z);
 return Math.abs(upY)>.94&&Math.hypot(velocity.x,velocity.y,velocity.z)<.045&&Math.hypot(spin.x,spin.y,spin.z)<.22&&position.y>=target.top+.006&&position.y<=target.top+.047&&Math.hypot(position.x-target.x,position.z-target.z)+target.radius<=RING.inner;
}
export class TossSimulation {
 readonly world:RAPIER.World;readonly body:RAPIER.RigidBody;steps=0;
 private stable=new Map<string,number>();private settledFor=0;private result:PhysicalResult|null=null;
 constructor(readonly targets:TargetSpec[],meshes:Map<string,MeshData>,input:LaunchInput,drop?:{position:Vec3;velocity?:Vec3;tilt?:number}){
  this.world=new RAPIER.World({x:0,y:-9.81,z:0});this.world.timestep=DT;
  this.world.createCollider(RAPIER.ColliderDesc.cuboid(4,.05,4).setTranslation(0,-.05,.6).setFriction(.72).setRestitution(.02));
  for(const t of targets){this.world.createCollider(RAPIER.ColliderDesc.cuboid(.21,.015,.21).setTranslation(t.x,t.top-.015,t.z).setFriction(.65));const mesh=meshes.get(t.id);if(!mesh)throw new Error('Missing collision mesh');this.world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.positions,mesh.indices).setTranslation(t.x,t.top,t.z).setFriction(.55).setRestitution(.025));}
  const at=drop?.position??launchPosition,vel=drop?.velocity??launchVelocity(input),angle=drop?.tilt??0;
  this.body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z).setRotation({x:Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)}).setLinvel(vel.x,vel.y,vel.z).setAngvel({x:0,y:drop?0:.35,z:0}).setCcdEnabled(true).setLinearDamping(.045).setAngularDamping(.35));
  for(let i=0;i<RING.segments;i++){const a=i/RING.segments*2*Math.PI,b=(i+1)/RING.segments*2*Math.PI;const x1=RING.radius*Math.cos(a),z1=RING.radius*Math.sin(a),x2=RING.radius*Math.cos(b),z2=RING.radius*Math.sin(b);const dx=x2-x1,dz=z2-z1,length=Math.hypot(dx,dz);const axisX=dz/length,axisZ=-dx/length;this.world.createCollider(RAPIER.ColliderDesc.capsule(length/2,RING.tube).setTranslation((x1+x2)/2,0,(z1+z2)/2).setRotation({x:axisX*Math.SQRT1_2,y:0,z:axisZ*Math.SQRT1_2,w:Math.SQRT1_2}).setDensity(350).setFriction(.65).setRestitution(.035),this.body);}
 }
 step():PhysicalResult|null {
  if(this.result)return this.result;
  this.world.step();this.steps++;
  const p=this.body.translation(),q=this.body.rotation(),v=this.body.linvel(),w=this.body.angvel();
  for(const t of this.targets){const seconds=ringIsAround(p,q,v,w,t)?(this.stable.get(t.id)??0)+DT:0;this.stable.set(t.id,seconds);if(seconds>=.45)return this.finish(t,'catch',seconds);}
  const still=Math.hypot(v.x,v.y,v.z)<.045&&Math.hypot(w.x,w.y,w.z)<.22;
  this.settledFor=still?this.settledFor+DT:0;
  if(this.settledFor>=.8||p.y<-.8||Math.abs(p.x)>3.8||Math.abs(p.z)>4.2)return this.finish(null,'miss',0);
  if(this.steps>=MAX_STEPS)return this.finish(null,'timeout',0);
  return null;
 }
 private finish(target:TargetSpec|null,reason:PhysicalResult['reason'],seconds:number):PhysicalResult {return this.result={product:target?.id??null,points:target?.points??0,reason,steps:this.steps,position:{...this.body.translation()},rotation:{...this.body.rotation()},stableSeconds:seconds};}
 replay(steps:number):PhysicalResult|null {let result:PhysicalResult|null=null;while(this.steps<steps&&!result)result=this.step();return result;}
 dispose():void{this.world.free();}
}
