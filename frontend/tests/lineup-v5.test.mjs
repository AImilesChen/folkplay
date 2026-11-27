import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v5/manifest.json')),data=await readFile('public/assets/game/lineup-v5/collision.bin');
const meshes=decodeMeshes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),manifest.targets),calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v5.json')).found,records=[];
function run(input,checkpoint=0){const sim=new TossSimulation(manifest.targets,meshes,input);try{let result=sim.replay(checkpoint);while(!result)result=sim.step();return result;}finally{sim.dispose();}}
test('market has 30 distinct real prizes in four rows and a separate standing vendor',async()=>{
 assert.equal(manifest.version,'rapier-0.21-v5');assert.equal(manifest.targets.length,31);assert.equal(data.length,manifest.bytes);
 const products=manifest.targets.filter(t=>t.kind!=='vendor'),rows=new Map(),hashes=[];
 for(const target of products){rows.set(target.z,(rows.get(target.z)??0)+1);const bytes=await readFile('public/assets/game/lineup-v5/'+target.file);hashes.push(createHash('sha256').update(bytes).digest('hex'));assert(target.radius<.156);}
 assert.deepEqual([...rows.values()],[12,8,6,4]);assert.equal(new Set(hashes).size,30);
 const vendor=manifest.targets.find(t=>t.kind==='vendor');assert(vendor.height>1.4);assert(vendor.radius<.156);assert.equal(vendor.points,3);
 for(const [id,mesh]of meshes){assert(mesh.positions.every(Number.isFinite),id);assert(mesh.indices.every(i=>i<mesh.positions.length/3),id);}
});
for(const target of manifest.targets)test(`market full-world launch reaches ${target.id}`,()=>{
 assert(calibrated[target.id],`Missing real launch for ${target.id}`);const input=calibrated[target.id].input,result=run(input);
 assert.equal(result.target??result.product,target.id);assert.equal(result.reason,'catch');assert.equal(result.points,target.points);assert(result.stableSeconds>=.45);records.push({target:target.id,input,result});
});
for(const id of ['festival-rattle','bamboo-panda','jinxiu-dragon','vendor-head'])test(`market saved input replays ${id}`,()=>{const input=calibrated[id].input;assert.deepEqual(run(input,60),run(input));});
test('previous v4 resources remain byte-identical and saved rounds stay valid',async()=>{
 const oldHashes=JSON.parse(await readFile('evidence/compact-stall-v1/source-hashes.json','utf8')).filter(r=>r.path.includes('lineup-v4/'));
 assert.equal(oldHashes.length,2);
 for(const entry of oldHashes)assert.equal(createHash('sha256').update(await readFile(entry.path)).digest('hex').toUpperCase(),entry.sha256);
 for(const version of ['rapier-0.21-v1','rapier-0.21-v3','rapier-0.21-v4']){
  let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},version+'-age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},version+'-start',100000);s.round.physicsVersion=version;
  s=applyCommand(s,{type:'throw',shot:'old-shot'},version+'-throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,version);assert(validProgress(s));
 }
});
test('new market classic scoring retains streaks and the existing coin/ring economy',()=>{
 let s=newProgress(100000),n=0;const apply=c=>s=applyCommand(s,c,'market-'+(++n),100000);
 apply({type:'age',value:'accepted'});apply({type:'exchange',pack:'rings-20'});apply({type:'start',mode:'classic'});s.round.physicsVersion='rapier-0.21-v5';
 for(let i=0;i<2;i++){apply({type:'throw',shot:'catch-'+i});apply({type:'settle',shot:'catch-'+i,product:'bamboo-panda',points:2});}
 assert.equal(s.round.score,5);assert.equal(s.coins,80);assert.equal(s.round.ringsLeft,18);assert(validProgress(s));
});
after(async()=>{await writeFile('evidence/physics-v5-regression.json',JSON.stringify({version:manifest.version,scope:'Actual full-world launch regression in local runtime; no physical-phone claim',collisionSHA256:createHash('sha256').update(data).digest('hex'),records},null,2));});
