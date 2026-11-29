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
