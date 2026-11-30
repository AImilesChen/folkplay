import {TossSimulation} from './physics.js';
import type {ReplayTemplate} from './physics.js';
import type {TargetSpec,MeshData,LaunchInput,Vec3} from './types.js';
type Drop={position:Vec3;velocity?:Vec3;tilt?:number;spin?:Vec3};
type Options={scale?:number;multiHit?:boolean;environmentTargets?:TargetSpec[]};
/** Bounded to one unstepped world. A booth/layout/scale change replaces it. */
export class SimulationCache {
 constructor(private snapshotAfter=1){}
 private uses=0;
 private key='';private meshes:Map<string,MeshData>|null=null;private template:ReplayTemplate|null=null;
 create(targets:TargetSpec[],meshes:Map<string,MeshData>,input:LaunchInput,drop?:Drop,options:Options={}):TossSimulation{
  const key=JSON.stringify([targets,options.environmentTargets,options.scale??1,input.experience??0,!!(input.experience===2&&input.vendorMotion)]);
  const same=this.meshes===meshes&&this.key===key,restore=same?this.template:null;
  if(!same){this.clear();this.key=key;this.meshes=meshes;}
  const sim=new TossSimulation(targets,meshes,input,drop,{...options,...(restore?{restore}:{})});
  if(!restore&&++this.uses>=this.snapshotAfter)this.template=sim.template();
  return sim;
 }
 clear():void{this.template=null;this.meshes=null;this.key='';this.uses=0;}
}
