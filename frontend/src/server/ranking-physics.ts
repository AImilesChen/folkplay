import {boothTargets} from '../game/booth-layout.js';
import {initPhysics,decodeMeshes} from '../game/physics.js';
import {SimulationCache} from '../game/simulation-cache.js';
import type {CollisionManifest,MeshData,PendingThrow,PhysicalResult} from '../game/types.js';
export interface ReplayAssets {fetch(request:Request):Promise<Response>}
let loaded:Promise<{manifest:CollisionManifest;meshes:Map<string,MeshData>;cache:SimulationCache}>|null=null;
async function assets(binding:ReplayAssets){
 return loaded??=(async()=>{
  await initPhysics();
  const [m,b]=await Promise.all([binding.fetch(new Request('https://folkplay.org/assets/game/lineup-v11/manifest.json')),binding.fetch(new Request('https://folkplay.org/assets/game/lineup-v11/collision.bin'))]);
  if(!m.ok||!b.ok)throw new Error('Ranking physics assets unavailable');
  const manifest=await m.json() as CollisionManifest;if(manifest.version!=='rapier-0.21-v11')throw new Error('Ranking physics version mismatch');
  const meshes=decodeMeshes(await b.arrayBuffer(),manifest.targets);
  // Avoid snapshot construction for one-off layouts when different players
  // alternate requests in the same isolate. Retain at most one warmed layout.
  return {manifest,meshes,cache:new SimulationCache(2)};
 })().catch(error=>{loaded=null;throw error;});
}
export async function replayRankingThrow(binding:ReplayAssets,input:PendingThrow):Promise<PhysicalResult>{
 if(input.physicsVersion!=='rapier-0.21-v11'||input.experience!==2||![3,4].includes(input.catchRule??0))throw new Error('Unsupported ranked physics');
 const world=await assets(binding),sim=world.cache.create(boothTargets(world.manifest.targets,input.boothSeed||0),world.meshes,input);
 try{let result:PhysicalResult|null=null;while(!result)result=sim.step();return result;}finally{sim.dispose();}
}
