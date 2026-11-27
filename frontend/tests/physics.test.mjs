import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {initPhysics,TossSimulation,decodeMeshes,ringIsAround} from '../.compiled/game/physics-v1.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/legacy-v1/manifest.json'));
const bytes=await readFile('public/assets/game/legacy-v1/collision.bin');
const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const meshes=decodeMeshes(buffer,manifest.targets);
const calibrated=JSON.parse(await readFile('evidence/calibrated-throws.json')).found;
const records=[];
const run=(input,drop,checkpoint=0)=>{
 const sim=new TossSimulation(manifest.targets,meshes,input,drop);
 try {let result=sim.replay(checkpoint);while(!result)result=sim.step();return result;}finally{sim.dispose();}
};
test('five unique target assets contain complete triangle indices and consistent footprints',()=>{
 assert.equal(new Set(manifest.targets.map(t=>t.id)).size,5);assert.equal(bytes.length,manifest.bytes);
 for(const target of manifest.targets){const mesh=meshes.get(target.id);assert.equal(mesh.indices.length%3,0);assert(mesh.indices.length>=400);assert([...mesh.indices].every(i=>i<mesh.positions.length/3));let baseRadius=0;for(let i=0;i<mesh.positions.length;i+=3)if(mesh.positions[i+1]<=.05)baseRadius=Math.max(baseRadius,Math.hypot(mesh.positions[i],mesh.positions[i+2]));assert(Math.abs(baseRadius-target.radius)<1e-6);}
});
for(const target of manifest.targets){
 test(`centered physical drop settles around ${target.id}`,()=>{const result=run({x:0,power:0},{position:{x:target.x,y:target.top+target.height+.25,z:target.z},velocity:{x:0,y:0,z:0}});assert.equal(result.product,target.id);assert(result.stableSeconds>=.45);assert.equal(result.points,target.points);records.push({case:'centered-drop',target:target.id,result});});
 test(`actual launch reaches ${target.id} without a forced outcome`,()=>{assert(calibrated[target.id]);const input=calibrated[target.id].input,result=run(input);assert.equal(result.product,target.id);assert.equal(result.reason,'catch');records.push({case:'calibrated-launch',input,result});});
}
test('touching, moving, tilted or hanging rings are not stable encirclements',()=>{
 const t=manifest.targets[0],p={x:t.x,y:t.top+.014,z:t.z},q={x:0,y:0,z:0,w:1},zero={x:0,y:0,z:0};
 assert(ringIsAround(p,q,zero,zero,t));
 assert(!ringIsAround({...p,x:p.x+.16},q,zero,zero,t));
 assert(!ringIsAround({...p,y:t.top+.08},q,zero,zero,t));
 assert(!ringIsAround(p,{x:.7071,y:0,z:0,w:.7071},zero,zero,t));
 assert(!ringIsAround(p,q,{x:.1,y:0,z:0},zero,t));
});
test('an off-target launch settles as a zero-point miss',()=>{const result=run({x:.9,power:.1});assert.equal(result.product,null);assert.equal(result.points,0);assert.equal(result.reason,'miss');records.push({case:'off-target',result});});
for(const id of ['gold-ingot','bamboo-panda','brocade-lion'])test(`saved checkpoint replays the exact original ${id} trajectory in this runtime`,()=>{
 const input=calibrated[id].input,original=run(input),resumed=run(input,undefined,60);assert.deepEqual(resumed,original);records.push({case:'checkpoint-replay',target:id,step:60,result:resumed});
});
test('pending input and checkpoint survive store recreation with one ring charge and one settlement',async()=>{
 const now=Date.UTC(2026,10,25,12);let seq=0,s=newProgress(now);const apply=cmd=>s=applyCommand(s,cmd,'test-'+(++seq),now);
 apply({type:'age',value:'accepted'});apply({type:'exchange',pack:'rings-20'});apply({type:'start',mode:'classic'});
 s.round.physicsVersion='rapier-0.21-v1'; // This suite replays the preserved v1 world.
 apply({type:'throw',shot:'original',input:calibrated['gold-ingot'].input});assert.equal(s.round.ringsLeft,19);
 apply({type:'checkpoint',shot:'original',step:60});assert(validProgress(s));
 let raw=JSON.stringify(s);const store=new ProgressStore({read:()=>raw,write:value=>{raw=value;}},now);
 assert.equal(store.state.round.pendingThrow.step,60);assert.equal(store.state.round.ringsLeft,19);assert.equal(store.state.coins,80);assert.equal(store.state.daily.throws,1);
 assert.throws(()=>applyCommand(s,{type:'checkpoint',shot:'original',step:59},'backwards',now));
 assert.throws(()=>applyCommand(s,{type:'checkpoint',shot:'other',step:120},'other',now));
 const result=run(store.state.round.pendingThrow,undefined,60);
 await store.commit({type:'settle',shot:'original',...result},'settlement',now);
 assert.equal(store.state.round.score,1);assert.equal(store.state.round.pendingThrow,null);assert.equal(store.state.collection['gold-ingot'],now);
 await store.commit({type:'settle',shot:'original',...result},'settlement',now);assert.equal(store.state.round.score,1);
});
after(async()=>{await writeFile('evidence/physics-v1-regression.json',JSON.stringify({scope:'Headless Rapier 0.21.0 simulation; no browser/GPU/phone performance claim',recordedAt:new Date().toISOString(),version:manifest.version,records},null,2));});
