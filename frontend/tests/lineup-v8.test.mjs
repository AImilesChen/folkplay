import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v8/manifest.json')),bytes=await readFile('public/assets/game/lineup-v8/collision.bin'),meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets),calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v8.json')).found;
test('compact rows retain 30 distinct real prizes and put a smaller proportional vendor in the middle',async()=>{
 const previous=JSON.parse(await readFile('public/assets/game/lineup-v7/manifest.json')),oldBytes=await readFile('public/assets/game/lineup-v7/collision.bin'),oldMeshes=decodeMeshes(oldBytes.buffer.slice(oldBytes.byteOffset,oldBytes.byteOffset+oldBytes.byteLength),previous.targets);
 assert.equal(manifest.version,'rapier-0.21-v8');assert.equal(manifest.targets.length,31);
 for(const target of manifest.targets){const old=previous.targets.find(t=>t.id===target.id);if(target.kind==='vendor')continue;for(const key of ['file','points','height','scale','radius'])assert.equal(target[key],old[key]);assert.deepEqual(meshes.get(target.id),oldMeshes.get(target.id));assert(Math.abs(target.x-old.x*.8)<1e-8);assert(Math.abs(target.z-(1.3+(old.z-1.3)*.82))<1e-8);assert.equal(target.stoolSize,.30);}
 const vendor=manifest.targets.find(t=>t.kind==='vendor');assert.equal(vendor.x,0);assert.equal(vendor.z,-1.05);assert(vendor.height>1.01&&vendor.height<1.03);assert(vendor.radius<.156);
 const records=JSON.parse(await readFile('evidence/animated-stall-v7/verification.json')).sourceHashes.filter(r=>r.path.includes('public/assets/game/lineup-v7/'));assert.equal(records.length,2);for(const r of records)assert.equal(createHash('sha256').update(await readFile('../'+r.path)).digest('hex').toUpperCase(),r.sha256);
});
for(const target of manifest.targets)test(`compact stall real launch reaches ${target.id}`,()=>{
 assert(calibrated[target.id],target.id+' needs a real launch');const sim=new TossSimulation(manifest.targets,meshes,calibrated[target.id].input);try{let result;while(!result)result=sim.step();assert.equal(result.target??result.product,target.id);assert.equal(result.reason,'catch');assert.equal(result.points,target.points);}finally{sim.dispose();}
});
test('a ring dropped around the natural head settles on the actual collar',()=>{
 const t=manifest.targets.find(t=>t.kind==='vendor'),sim=new TossSimulation(manifest.targets,meshes,{x:0,power:0},{position:{x:t.catchX,y:1.45,z:t.catchZ},velocity:{x:0,y:0,z:0}});try{let result;while(!result)result=sim.step();assert.equal(result.target,'vendor-head');assert.equal(result.reason,'catch');assert(result.position.y<.80*t.height,'the collar is below the chin; do not squeeze the face to fit a fixed scoring band');}finally{sim.dispose();}
});
test('new rounds use v8 while a saved v7 round keeps its original world and inventory',()=>{
 let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},'age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'start',100000);assert.equal(s.round.physicsVersion,PHYSICS_VERSION);s.round.physicsVersion='rapier-0.21-v7';s=applyCommand(s,{type:'throw',shot:'saved-v7'},'throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v7');assert.equal(s.coins,100);assert.equal(s.round.ringsLeft,19);assert(validProgress(s));
});
