import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v4/manifest.json'));
const data=await readFile('public/assets/game/lineup-v4/collision.bin');
const meshes=decodeMeshes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),manifest.targets);
const calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v4.json')).found;
const records=[];
function run(input,checkpoint=0){const sim=new TossSimulation(manifest.targets,meshes,input);try{let r=sim.replay(checkpoint);while(!r)r=sim.step();return r;}finally{sim.dispose();}}
test('30 products have distinct real GLBs and an independent vendor collider',async()=>{
 assert.equal(manifest.targets.length,31);assert.equal(manifest.targets.filter(t=>t.kind!=='vendor').length,30);assert.equal(data.length,manifest.bytes);
 const hashes=[];
 for(const t of manifest.targets){const mesh=meshes.get(t.id);assert(mesh.positions.every(Number.isFinite));assert.equal(mesh.indices.length%3,0);assert(mesh.indices.every(i=>i<mesh.positions.length/3));const bytes=await readFile('public/assets/game/lineup-v4/'+t.file);assert.equal(bytes.readUInt32LE(0),0x46546c67);hashes.push(createHash('sha256').update(bytes).digest('hex'));}
 assert.equal(new Set(hashes).size,31);
});
for(const t of manifest.targets)test(`full-world launch reaches ${t.id}`,()=>{
 assert(calibrated[t.id]);const input=calibrated[t.id].input,result=run(input);assert.equal(result.target??result.product,t.id);assert.equal(result.reason,'catch');assert.equal(result.points,t.points);assert(result.stableSeconds>=.45);records.push({target:t.id,input,result});
});
for(const id of ['festival-rattle','bamboo-panda','jinxiu-dragon','vendor-head'])test(`v4 original input checkpoint replays ${id}`,()=>{const input=calibrated[id].input;assert.deepEqual(run(input,60),run(input));});

test('the refinement changes exactly two models and preserves all scores/positions',async()=>{
 const baseline=JSON.parse(await readFile('public/assets/game/lineup-v3/manifest.json'));
 const refined=new Set(['bamboo-panda','brocade-lion']);
 assert.equal(manifest.version,'rapier-0.21-v4');
 for(const target of manifest.targets){const old=baseline.targets.find(t=>t.id===target.id);for(const key of ['id','name','tier','points','x','z','top'])assert.equal(target[key],old[key],target.id+' '+key);if(refined.has(target.id)){assert.notEqual(target.height,old.height);assert(!target.file.includes('../'));const m=meshes.get(target.id);let volume=0;for(let i=0;i<m.indices.length;i+=3){const a=m.indices[i]*3,b=m.indices[i+1]*3,c=m.indices[i+2]*3,p=m.positions;volume+=(p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]))/6;}assert(volume>0,'outward winding '+target.id);assert(target.radius<.15);}else{assert.equal(target.file,'../lineup-v3/'+old.file);assert.equal(target.height,old.height);assert.equal(target.radius,old.radius);}}
});
test('existing v3 unfinished rounds retain input version and streak rewards',()=>{
 let n=0,s=newProgress(100000);const apply=c=>s=applyCommand(s,c,'compat-'+(++n),100000);apply({type:'age',value:'accepted'});apply({type:'exchange',pack:'rings-20'});apply({type:'start',mode:'classic'});s.round.physicsVersion='rapier-0.21-v3';for(let i=0;i<2;i++){apply({type:'throw',shot:'v3-'+i});assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v3');apply({type:'settle',shot:'v3-'+i,product:'gold-ingot',points:1});}assert.equal(s.round.score,3);assert(validProgress(s));
});
after(async()=>{await writeFile('evidence/physics-v4-regression.json',JSON.stringify({version:manifest.version,scope:'Headless full-world launch tests in this runtime; no phone performance claim',collisionSHA256:createHash('sha256').update(data).digest('hex'),recordedAt:new Date().toISOString(),records},null,2));});
