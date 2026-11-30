import {showerLaunches} from './shower-pattern.js';
import {TossSimulation,launchPosition,launchVelocity} from './physics.js';
import type {TargetSpec,MeshData,LaunchInput,PhysicalResult,RingOutcome} from './types.js';
import type {SimulationCache} from './simulation-cache.js';

/** Ten dynamic rings share one Rapier world, including ring-to-ring collisions. */
export class SpecialSimulation {
 readonly rings:TossSimulation[]=[];
 private results:Array<PhysicalResult|null>=[];
 steps=0;
 private confirmations:Array<{index:number;result:PhysicalResult}>=[];
 readonly modern:boolean;private scale:number;
 constructor(targets:TargetSpec[],meshes:Map<string,MeshData>,input:LaunchInput,shower:boolean,multiHit=false,environmentTargets=targets,cache?:SimulationCache){
  this.scale=input.ringScale??1;this.modern=input.experience===2;targets=targets.map(t=>({...t}));
  const count=shower?10:1,natural=shower&&input.showerPattern===3?showerLaunches(input):null;
  for(let i=0;i<count;i++){
   const legacy=input.showerPattern===1;
   const lane=i%5-2,row=Math.floor(i/5),spread=shower?{...input,x:Math.max(-1,Math.min(1,input.x+lane*.045)),power:Math.max(0,Math.min(1,input.power+row*.045*(legacy?1:-1)))}:input;
   const drop=natural?natural[i]:shower?{position:{x:launchPosition.x+lane*.38,y:launchPosition.y,z:launchPosition.z+row*.38},velocity:launchVelocity(spread),spin:{x:0,y:legacy?0:.35,z:0}}:undefined;
   const options={scale:input.ringScale??1,multiHit,environmentTargets};
   const sim=!i&&cache?cache.create(targets,meshes,spread,drop,options):new TossSimulation(targets,meshes,spread,drop,{...(i?{world:this.rings[0]!.world}:{}),...options});
   this.rings.push(sim);this.results.push(null);
  }
 }
 get body(){return this.rings[0]!.body;}
 step():PhysicalResult|null{
  this.rings[0]!.advanceVendor(this.steps+1);this.rings[0]!.world.step();this.steps++;
  for(let i=0;i<this.rings.length;i++)if(!this.results[i]){
   const result=this.rings[i]!.step(false);if(!result)continue;this.results[i]=result;
   this.confirmations.push({index:i,result});
   if(this.modern){this.rings[i]!.body.setLinvel({x:0,y:0,z:0},true);this.rings[i]!.body.setAngvel({x:0,y:0,z:0},true);this.rings[i]!.body.setBodyType(1,true);}
  }
  if(this.results.some(r=>!r))return null;
  const outcomes:RingOutcome[]=this.results.map(r=>({catches:r!.catches??(r!.product||r!.target?[{product:r!.product,instance:r!.instance??r!.product??'vendor-head',points:r!.points,...(r!.target?{target:r!.target}:{})}]:[])}));
  const first=this.results.find(r=>r?.product||r?.target)??this.results[0]!;
  const landings=this.rings.map((r,i)=>({position:{...(this.modern?this.results[i]!.position:r.body.translation())},rotation:{...(this.modern?this.results[i]!.rotation:r.body.rotation())},...(this.scale!==1?{scale:this.scale}:{})}));
  return {...first!,outcomes,landings,steps:this.steps};
 }
 drainConfirmations(){return this.confirmations.splice(0);}
 resultAt(index:number){return this.results[index]??null;}
 replay(steps:number):PhysicalResult|null{let result:PhysicalResult|null=null;while(this.steps<steps&&!result)result=this.step();return result;}
 dispose():void{this.rings[0]!.dispose();}
}
