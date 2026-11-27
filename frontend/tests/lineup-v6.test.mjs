import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v6/manifest.json')),data=await readFile('public/assets/game/lineup-v6/collision.bin'),meshes=decodeMeshes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),manifest.targets);
const calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v6.json')).found;
test('slimmer stool tops match physical surfaces; prizes, scores and positions stay the same',async()=>{
 const old=JSON.parse(await readFile('public/assets/game/lineup-v5/manifest.json'));
 assert.equal(manifest.version,'rapier-0.21-v6');assert.equal(manifest.targets.length,31);
 for(const target of manifest.targets){
  const previous=old.targets.find(t=>t.id===target.id);for(const key of ['x','z','top','height','scale','file','radius','points'])assert.equal(target[key],previous[key]);
  if(target.kind==='vendor')continue;
  assert.equal(target.stoolSize,.32);assert.equal(target.stoolThickness,.024);
  const sim=new TossSimulation([target],meshes,{x:0,power:0});
  try{let top;sim.world.forEachCollider(c=>{const half=c.halfExtents();if(half&&Math.abs(half.x-.16)<1e-6)top=half;});assert(top);assert(Math.abs(top.z-.16)<1e-6);assert(Math.abs(top.y-.012)<1e-6);}finally{sim.dispose();}
 }
 const hashes=JSON.parse(await readFile('evidence/night-market-v2/source-hashes.json')).filter(r=>r.path.includes('lineup-v5/'));
 assert.equal(hashes.length,2);for(const r of hashes)assert.equal(createHash('sha256').update(await readFile(r.path)).digest('hex').toUpperCase(),r.sha256);
});
for(const target of manifest.targets)test(`slim-stool world reaches ${target.id}`,()=>{
 assert(calibrated[target.id],target.id+' needs a calibrated actual launch');const sim=new TossSimulation(manifest.targets,meshes,calibrated[target.id].input);
 try{let result;while(!result)result=sim.step();assert.equal(result.target??result.product,target.id);assert.equal(result.points,target.points);assert.equal(result.reason,'catch');}finally{sim.dispose();}
});
test('new rounds use the current world while saved v5 rounds retain their version and progress',()=>{
 let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},'age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'start',100000);assert.equal(s.round.physicsVersion,PHYSICS_VERSION);
 s.round.physicsVersion='rapier-0.21-v5';s=applyCommand(s,{type:'throw',shot:'old-throw'},'throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v5');assert.equal(s.round.ringsLeft,19);assert.equal(s.coins,100);assert(validProgress(s));
});
