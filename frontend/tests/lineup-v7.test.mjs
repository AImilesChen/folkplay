import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v7/manifest.json')),bytes=await readFile('public/assets/game/lineup-v7/collision.bin'),meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets),calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v7.json')).found;
test('new character collision matches its visible mesh; all 30 prizes and older worlds stay unchanged',async()=>{
 const previous=JSON.parse(await readFile('public/assets/game/lineup-v6/manifest.json')),oldBytes=await readFile('public/assets/game/lineup-v6/collision.bin'),oldMeshes=decodeMeshes(oldBytes.buffer.slice(oldBytes.byteOffset,oldBytes.byteOffset+oldBytes.byteLength),previous.targets);
 assert.equal(manifest.version,'rapier-0.21-v7');assert.equal(manifest.targets.length,31);
 for(const target of manifest.targets){if(target.kind==='vendor')continue;assert.deepEqual(target,previous.targets.find(t=>t.id===target.id));assert.deepEqual(meshes.get(target.id),oldMeshes.get(target.id));}
 const vendor=manifest.targets.find(t=>t.kind==='vendor');assert.equal(vendor.file,'../vendor-animation-v1/vendor.glb');assert(vendor.radius<.156);assert.equal(vendor.height,1.5);
 const records=JSON.parse(await readFile('evidence/stool-proportions-v6/verification.json')).sourceHashes.filter(r=>r.path.includes('public/assets/game/lineup-v6/'));
 assert.equal(records.length,2);for(const r of records)assert.equal(createHash('sha256').update(await readFile(r.path)).digest('hex').toUpperCase(),r.sha256);
});
for(const target of manifest.targets)test(`animated stall full-world launch reaches ${target.id}`,()=>{
 assert(calibrated[target.id],target.id+' needs a genuine calibrated launch');const sim=new TossSimulation(manifest.targets,meshes,calibrated[target.id].input);
 try{let result;while(!result)result=sim.step();assert.equal(result.target??result.product,target.id);assert.equal(result.reason,'catch');assert.equal(result.points,target.points);if(target.kind==='vendor'){const replay=new TossSimulation(manifest.targets,meshes,calibrated[target.id].input);try{replay.replay(60);let restored;while(!restored)restored=replay.step();assert.deepEqual(restored,result);}finally{replay.dispose();}}}finally{sim.dispose();}
});
test('new rounds use the current world; an unfinished v6 throw retains its original world and resources',()=>{
 let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},'age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'start',100000);assert.equal(s.round.physicsVersion,PHYSICS_VERSION);
 s.round.physicsVersion='rapier-0.21-v6';s=applyCommand(s,{type:'throw',shot:'saved-v6'},'throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v6');assert.equal(s.coins,100);assert.equal(s.round.ringsLeft,19);assert(validProgress(s));
});
