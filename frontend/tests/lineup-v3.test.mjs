import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v3/manifest.json'));
const data=await readFile('public/assets/game/lineup-v3/collision.bin');
const meshes=decodeMeshes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),manifest.targets);
const calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v3.json')).found;
const records=[];
function run(input,checkpoint=0){const sim=new TossSimulation(manifest.targets,meshes,input);try{let r=sim.replay(checkpoint);while(!r)r=sim.step();return r;}finally{sim.dispose();}}
test('30 products have distinct real GLBs and an independent vendor collider',async()=>{
 assert.equal(manifest.targets.length,31);assert.equal(manifest.targets.filter(t=>t.kind!=='vendor').length,30);assert.equal(data.length,manifest.bytes);
 const hashes=[];
 for(const t of manifest.targets){const mesh=meshes.get(t.id);assert(mesh.positions.every(Number.isFinite));assert.equal(mesh.indices.length%3,0);assert(mesh.indices.every(i=>i<mesh.positions.length/3));const bytes=await readFile('public/assets/game/lineup-v3/'+t.file);assert.equal(bytes.readUInt32LE(0),0x46546c67);hashes.push(createHash('sha256').update(bytes).digest('hex'));}
 assert.equal(new Set(hashes).size,31);
});
for(const t of manifest.targets)test(`full-world launch reaches ${t.id}`,()=>{
 assert(calibrated[t.id]);const input=calibrated[t.id].input,result=run(input);assert.equal(result.target??result.product,t.id);assert.equal(result.reason,'catch');assert.equal(result.points,t.points);assert(result.stableSeconds>=.45);records.push({target:t.id,input,result});
});
for(const id of ['festival-rattle','bamboo-panda','jinxiu-dragon','vendor-head'])test(`v3 original input checkpoint replays ${id}`,()=>{const input=calibrated[id].input;assert.deepEqual(run(input,60),run(input));});
let sequence=0;const time=Date.UTC(2026,10,25,12),apply=(s,c)=>applyCommand(s,c,'v3-'+(++sequence),time);
function start(mode='classic'){let s=apply(newProgress(time),{type:'age',value:'accepted'});if(mode==='classic')s=apply(s,{type:'exchange',pack:'rings-20'});return apply(s,{type:'start',mode});}
function shot(s,product='gold-ingot',points=1,target){const id='shot-'+(++sequence);s=apply(s,{type:'throw',shot:id});return apply(s,{type:'settle',shot:id,product,points,...(target?{target}:{})});}
test('classic streak awards 0/1/2/2/3 then resets after a miss',()=>{let s=start();for(const bonus of [0,1,2,2,3,3]){s=shot(s);assert.equal(s.round.lastAward.bonus,bonus);}assert.equal(s.round.score,17);s=shot(s,null,0);assert.equal(s.round.streak,0);s=shot(s);assert.equal(s.round.lastAward.bonus,0);assert.equal(s.round.bestStreak,6);});
test('only the first five head catches score; ten hits remain non-collectible',()=>{let s=start();for(let i=0;i<10;i++)s=shot(s,null,3,'vendor-head');assert.equal(s.round.vendorHits,10);assert.equal(s.round.vendorScoredHits,5);assert.equal(s.round.score,23);assert.equal(s.round.lastAward.headCapped,true);assert.deepEqual(s.collection,{});assert.deepEqual(s.round.catches,[]);assert(validProgress(s));});
test('retired teaching mode cannot be started to obtain free rings',()=>{assert.throws(()=>start('tutorial'),/mode is unavailable/);});
test('v3 rejects fabricated target scores without consuming the pending result',()=>{let s=start();s=apply(s,{type:'throw',shot:'invalid-score'});assert.throws(()=>apply(s,{type:'settle',shot:'invalid-score',product:'gold-ingot',points:8}),/target score/);assert.equal(s.round.score,0);assert.equal(s.round.pendingShot,'invalid-score');});
test('legacy active saves retain their original physics version and score convention',()=>{let s=start();delete s.round.physicsVersion;delete s.round.streak;delete s.round.bestStreak;delete s.round.vendorHits;delete s.round.vendorScoredHits;assert(validProgress(s));s=apply(s,{type:'throw',shot:'legacy-input',input:{x:0,power:.5}});assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v1');s=apply(s,{type:'settle',shot:'legacy-input',product:'festival-rattle',points:2});assert.equal(s.round.score,2);assert.equal(s.round.lastAward.bonus,0);});
after(async()=>{await writeFile('evidence/physics-v3-regression.json',JSON.stringify({version:manifest.version,scope:'Headless Rapier tests in this runtime; no real-phone performance claim',collisionSHA256:createHash('sha256').update(data).digest('hex'),recordedAt:new Date().toISOString(),records},null,2));});
