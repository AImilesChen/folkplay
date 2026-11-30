import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initPhysics,decodeMeshes,TossSimulation} from '../.compiled/game/physics.js';
test('cached ranking world preserves every physical outcome and vendor trajectory',async()=>{
 await initPhysics();const manifest=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8')),bytes=await readFile('public/assets/game/lineup-v11/collision.bin'),meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets);
 const initial=new TossSimulation(structuredClone(manifest.targets),meshes,{x:0,power:0,experience:2,catchRule:3,vendorMotion:{from:0,to:0}}),template=initial.template();initial.dispose();
 for(let i=0;i<12;i++){
  const input={x:(i%5-2)*.08,power:(i%4)*.12,experience:2,catchRule:3,vendorMotion:i%2?{from:.1,to:-.2,route:[{x:.1,z:.1},{x:-.2,z:-.2}]}:{from:0,to:0}};
  const run=restore=>{const sim=new TossSimulation(structuredClone(manifest.targets),meshes,input,undefined,restore?{restore:template}:{});try{let result;while(!(result=sim.step())){}return result;}finally{sim.dispose();}};
  assert.deepEqual(run(true),run(false),'input '+i);
 }
});


test('refreshed booth uses identical live and server collision layouts',async()=>{
 const {boothTargets}=await import('../.compiled/game/booth-layout.js');const {replayRankingThrow}=await import('../.compiled/server/ranking-physics.js');
 await initPhysics();const manifest=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8')),bytes=await readFile('public/assets/game/lineup-v11/collision.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),meshes=decodeMeshes(buffer,manifest.targets);
 const binding={fetch:async req=>new Response(new URL(req.url).pathname.endsWith('.json')?JSON.stringify(manifest):buffer)};
 for(const seed of [101,123456]){const input={x:-.1,power:.2,experience:2,catchRule:3,boothSeed:seed,vendorMotion:{from:0,to:0},shot:'layout-'+seed,step:0,physicsVersion:'rapier-0.21-v11'};
  const sim=new TossSimulation(boothTargets(manifest.targets,seed),meshes,input);let live;try{while(!(live=sim.step())){}}finally{sim.dispose();}
  assert.deepEqual(await replayRankingThrow(binding,input),live);
 }
});
test('reused server templates preserve fresh results across changed seeds and moving/stationary vendor inputs',async()=>{
 const {boothTargets}=await import('../.compiled/game/booth-layout.js'),{replayRankingThrow}=await import('../.compiled/server/ranking-physics.js');
 await initPhysics();const m=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8')),b=await readFile('public/assets/game/lineup-v11/collision.bin'),buffer=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),meshes=decodeMeshes(buffer,m.targets),binding={fetch:async req=>new Response(new URL(req.url).pathname.endsWith('.json')?JSON.stringify(m):buffer)};
 for(const seed of [471,0,471])for(const moving of [true,false])for(let repeat=0;repeat<3;repeat++){
  const input={x:moving?-.11:.21,power:moving?.12:.4,experience:2,catchRule:3,boothSeed:seed,...(moving?{vendorMotion:{from:.12,to:-.2,route:[{x:.12,z:.15},{x:-.2,z:-.2}]}}:{}),shot:'cached-'+seed,step:0,physicsVersion:'rapier-0.21-v11'};
  const sim=new TossSimulation(boothTargets(m.targets,seed),meshes,input);let result;try{while(!(result=sim.step())){}}finally{sim.dispose();}assert.deepEqual(await replayRankingThrow(binding,input),result);
 }
});
