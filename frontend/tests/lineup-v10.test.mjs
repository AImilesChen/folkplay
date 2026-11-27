import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {decodeMeshes,initPhysics,TossSimulation} from '../.compiled/game/physics.js';
import {composeCompactStall} from '../.compiled/game/camera-composition.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v10/manifest.json')),bytes=await readFile('public/assets/game/lineup-v10/collision.bin'),meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets);
test('five rows keep all thirty designs and forty independently scored slots',()=>{
 assert.equal(manifest.version,'rapier-0.21-v10');assert.equal(manifest.bytes,bytes.length);assert.equal(manifest.targets.length,41);
 const products=manifest.targets.filter(t=>t.kind==='product'),rows=new Map();for(const t of products)rows.set(t.z,[...(rows.get(t.z)??[]),t]);assert.equal(new Set(products.map(t=>t.productId)).size,30);assert.equal(new Set(manifest.targets.map(t=>t.id)).size,41);assert.deepEqual([...rows.values()].map(v=>v.length),[8,8,8,8,8]);assert.deepEqual([...rows.values()].map(v=>[...new Set(v.map(t=>t.points))].sort()),[[1],[1],[2],[3],[5,8]]);
 assert(Math.max(...products.map(t=>t.x))-Math.min(...products.map(t=>t.x))<3.4);const npc=manifest.targets.find(t=>t.kind==='vendor');assert.equal(npc.file,null);assert.equal(npc.height,.86);assert.equal(npc.x,0);assert(npc.catchMinY<npc.catchMaxY);
});
for(const aspect of [1,1.4,1.8,2.423,3.0,3.303])test(`five-row camera fits actual target bounds at aspect ${aspect}`,()=>{
 const camera=new T.OrthographicCamera(-1,1,1,-1,.02,60);composeCompactStall(camera,aspect,true,.10,true,false,true);
 for(const t of manifest.targets){const box=new T.Box3().setFromArray(meshes.get(t.id).positions);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const p=new T.Vector3(x+t.x,y+t.top,z+t.z).project(camera);assert(Math.abs(p.x)<1&&Math.abs(p.y)<.90,`${t.id}: ${p.toArray()}`);}}
});
test('new throws coexist with saved v9 progress without resetting coins or rings',()=>{
 let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},'age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'start',100000);assert.equal(s.round.physicsVersion,PHYSICS_VERSION);s.round.physicsVersion='rapier-0.21-v9';s=applyCommand(s,{type:'throw',shot:'old'},'throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v9');assert.equal(s.coins,100);assert.equal(s.round.ringsLeft,19);assert(validProgress(s));
});
test('a ring dropped over the sprite head actually rests on the matching shoulder proxy',()=>{
 const head=manifest.targets.find(t=>t.kind==='vendor'),sim=new TossSimulation(manifest.targets,meshes,{x:0,power:0},{position:{x:head.x,y:1.2,z:head.z},velocity:{x:0,y:0,z:0}});try{let r;while(!r)r=sim.step();assert.equal(r.target,'vendor-head');assert.equal(r.reason,'catch');assert(r.position.y>=head.catchMinY&&r.position.y<=head.catchMaxY);assert(r.stableSeconds>=.45);}finally{sim.dispose();}
});
// Genuine, calibrated full-world launches: adjacent prizes and stools are present.
const calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v10.json')).found;
for(const target of manifest.targets)test(`five-row full world reaches ${target.id}`,()=>{
 assert(calibrated[target.id],target.id+' needs a real launch');const sim=new TossSimulation(manifest.targets,meshes,calibrated[target.id].input);try{let result;while(!result)result=sim.step();assert.equal(result.instance??result.target??result.product,target.id);assert.equal(result.reason,'catch');assert.equal(result.points,target.points);}finally{sim.dispose();}
});
