import {boothTargets} from '../game/booth-layout.js';
import {initPhysics,decodeMeshes,TossSimulation} from '../game/physics.js';
import type {ReplayTemplate} from '../game/physics.js';
import type {CollisionManifest,MeshData,PendingThrow,PhysicalResult} from '../game/types.js';
export interface ReplayAssets {fetch(request:Request):Promise<Response>}
let loaded:Promise<{manifest:CollisionManifest;meshes:Map<string,MeshData>;template:ReplayTemplate}>|null=null;
async function assets(binding:ReplayAssets){
 return loaded??=(async()=>{
  await initPhysics();
  const [m,b]=await Promise.all([binding.fetch(new Request('https://folkplay.org/assets/game/lineup-v11/manifest.json')),binding.fetch(new Request('https://folkplay.org/assets/game/lineup-v11/collision.bin'))]);
  if(!m.ok||!b.ok)throw new Error('Ranking physics assets unavailable');
  const manifest=await m.json() as CollisionManifest;if(manifest.version!=='rapier-0.21-v11')throw new Error('Ranking physics version mismatch');
  const meshes=decodeMeshes(await b.arrayBuffer(),manifest.targets);
  const base=new TossSimulation(structuredClone(manifest.targets),meshes,{x:0,power:0,experience:2,catchRule:3,vendorMotion:{from:0,to:0}});
  try{return {manifest,meshes,template:base.template()};}finally{base.dispose();}
 })().catch(error=>{loaded=null;throw error;});
}
export async function replayRankingThrow(binding:ReplayAssets,input:PendingThrow):Promise<PhysicalResult>{
 if(input.physicsVersion!=='rapier-0.21-v11'||input.experience!==2||input.catchRule!==3)throw new Error('Unsupported ranked physics');
 const world=await assets(binding),sim=new TossSimulation(boothTargets(world.manifest.targets,input.boothSeed||0),world.meshes,input,undefined,!input.boothSeed&&input.vendorMotion?{restore:world.template}:{});
 try{let result:PhysicalResult|null=null;while(!result)result=sim.step();return result;}finally{sim.dispose();}
}
