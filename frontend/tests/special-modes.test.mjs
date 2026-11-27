import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {newProgress,applyCommand,validProgress,isExpired} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
import {SPECIAL_TARGETS} from '../.compiled/special-modes.js';
import {SpecialSimulation} from '../.compiled/game/special-simulation.js';
import {TossSimulation,initPhysics,decodeMeshes,magicRingIsAround} from '../.compiled/game/physics.js';
const time=100000;let sequence=0;
const apply=(s,c,at=time,id='special-'+(++sequence))=>applyCommand(s,c,id,at);
function start(mode){let s=apply(newProgress(time),{type:'age',value:'accepted'});s.inventory=60;return apply(s,{type:'start',mode});}
const catchSlot=slot=>({product:slot.product,instance:slot.id,points:slot.points});
const head={product:null,instance:'vendor-head',points:3,target:'vendor-head'};
function settle(s,catches=[],scale){const shot='shot-'+(++sequence);s=apply(s,{type:'throw',shot,input:{x:0,power:.2,...(scale?{ringScale:scale}:{})}});return apply(s,{type:'settle',shot,product:null,points:0,outcomes:[{catches}]},time+1000);}

test('each special mode charges 100 coins once and never consumes ring inventory',()=>{
 for(const mode of ['clear','shower','magic']){
  const base=apply(newProgress(time),{type:'age',value:'accepted'});base.inventory=60;
  const cmd={type:'start',mode},s=apply(base,cmd,time,'entry-'+mode);
  assert.equal(s.coins,0);assert.equal(s.inventory,60);assert(validProgress(s));
  assert.equal(apply(s,cmd,time,'entry-'+mode),s);
  assert.throws(()=>apply(s,{type:'start',mode}),/Resume or leave/);
  const closed=apply(s,{type:'leave'});assert.equal(closed.coins,0);assert.equal(closed.inventory,60);
  assert.throws(()=>apply(closed,{type:'start',mode}),/100 coins/);
 }
});
test('paid clearing rounds retain 40 distinct positions and require five head catches',()=>{
 let s=start('clear');
 for(const slot of SPECIAL_TARGETS)s=settle(s,[catchSlot(slot)]);
 assert.equal(s.round.status,'active');assert.equal(s.round.cleared.length,40);
 s=settle(s,[catchSlot(SPECIAL_TARGETS[0])]);assert.equal(s.round.cleared.length,40);
 for(let i=0;i<5;i++)s=settle(s,[head]);
 assert.equal(s.round.status,'complete');assert.equal(s.round.throws,46);
 assert.equal(s.daily.rounds,0);assert.equal(s.daily.throws,0);
 assert.equal(Object.keys(s.collection).length,30);assert(s.specialBests.clear);assert(validProgress(s));
 assert.throws(()=>settle(s,[head]),/Start a round/);
});
test('magic clears several positions with one scored ring and rejects duplicate targets in a ring',()=>{
 let s=start('magic');s=settle(s,SPECIAL_TARGETS.slice(0,3).map(catchSlot),2.5);
 assert.equal(s.round.throws,1);assert.equal(s.round.hits,1);assert.equal(s.round.cleared.length,3);
 assert.equal(s.round.score,SPECIAL_TARGETS.slice(0,3).reduce((n,t)=>n+t.points,0));
 assert.throws(()=>settle(s,[head],3.1),/Invalid ring size/);
 assert.throws(()=>settle(s,[catchSlot(SPECIAL_TARGETS[4]),catchSlot(SPECIAL_TARGETS[4])],2),/Invalid target/);
 s=settle(s,SPECIAL_TARGETS.slice(3).map(catchSlot),2.5);
 for(let i=0;i<5;i++)s=settle(s,[head],1);
 assert.equal(s.round.status,'complete');assert.equal(s.round.throws,7);assert(s.specialBests.magic);assert(validProgress(s));
});
test('shower spends exactly ten rings per batch and finishes after thirty physical batches',()=>{
 let s=start('shower');
 for(let i=0;i<30;i++){
  const shot='batch-'+i;s=apply(s,{type:'throw',shot});
  assert.equal(s.round.ringsLeft,300-(i+1)*10);assert.equal(s.round.throws,(i+1)*10);
  assert.throws(()=>apply(s,{type:'throw',shot:'parallel'}),/unsettled/);
  assert.throws(()=>apply(s,{type:'settle',shot,product:null,points:0,outcomes:[]}),/Invalid ring batch/);
  s=apply(s,{type:'settle',shot,product:null,points:0,outcomes:Array.from({length:10},()=>({catches:[catchSlot(SPECIAL_TARGETS[0])]}))});
 }
 assert.equal(s.round.status,'complete');assert.equal(s.round.hits,300);assert.equal(s.round.score,300);
 assert.equal(s.daily.throws,0);assert.equal(s.daily.rounds,0);assert(s.specialBests.shower);
 assert.throws(()=>apply(s,{type:'throw',shot:'extra'}),/Start a round/);
});
test('saved magic size and cleared positions survive reload and replay without a second fee',async()=>{
 let s=settle(start('magic'),[catchSlot(SPECIAL_TARGETS[0])],2);
 s=apply(s,{type:'throw',shot:'pending',input:{x:.1,power:.4,ringScale:2.2}});
 s=apply(s,{type:'checkpoint',shot:'pending',step:120});
 let raw=JSON.stringify(s);const store=new ProgressStore({read:()=>raw,write:v=>{raw=v;}},time+2000);
 assert.equal(store.status,'ready');assert.equal(store.state.coins,0);assert.equal(store.state.inventory,60);
 assert.equal(store.state.round.pendingThrow.ringScale,2.2);assert.equal(store.state.round.pendingThrow.step,120);
 assert.deepEqual(store.state.round.cleared,s.round.cleared);
 assert.throws(()=>apply(store.state,{type:'leave'}),/current throw/);
 await store.commit({type:'settle',shot:'pending',product:null,points:0,outcomes:[{catches:[]}]},'settlement',time+3000);
 assert.equal(store.state.round.throws,2);assert.equal(store.state.coins,0);
 assert(isExpired(store.state.round,time+24*3600000));
});

await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json'));
const bin=await readFile('public/assets/game/lineup-v11/collision.bin');
const meshes=decodeMeshes(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),manifest.targets);
const calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v11.json')).found;
const cornerChecks=JSON.parse(await readFile('evidence/far-corners-shower.json')).records;
function finishPhysics(sim){let r;while(!r)r=sim.step();return r;}
for(const record of cornerChecks)test(`ten-ring shower reaches the far corner ${record.target} from the player launch point`,()=>{
 const target=manifest.targets.find(t=>t.id===record.target),back=manifest.targets.filter(t=>t.kind!=='vendor'&&t.points>=5);
 assert.equal(target.x,target.x<0?Math.min(...back.map(t=>t.x)):Math.max(...back.map(t=>t.x)));
 const sim=new SpecialSimulation(manifest.targets,meshes,record.input,true);
 try{const r=finishPhysics(sim);assert(r.outcomes.some(o=>o.catches.some(c=>c.instance===record.target)));assert.equal(r.landings.length,10);}finally{sim.dispose();}
});
test('real shower creates ten colliding rings in one world and deterministically replays a saved batch',()=>{
 const input={x:0,power:.35},a=new SpecialSimulation(manifest.targets,meshes,input,true),b=new SpecialSimulation(manifest.targets,meshes,input,true);
 try{
  assert.equal(a.rings.length,10);assert(a.rings.every(r=>r.world===a.rings[0].world));
  assert.equal(a.rings[0].world.bodies.len(),10);
  for(let i=0;i<120;i++)a.step();b.replay(120);
  const result=finishPhysics(a),replay=finishPhysics(b);
  assert.equal(result.outcomes.length,10);assert.deepEqual(replay,result);
  assert.equal(result.outcomes.filter(o=>o.catches.length).length<=10,true);
 }finally{a.dispose();b.dispose();}
});
test('real special clear uses calibrated physics and no longer collides with a cleared prize',()=>{
 const input=calibrated['gold-ingot'].input,sim=new SpecialSimulation(manifest.targets,meshes,input,false);
 try{const result=finishPhysics(sim);assert.equal(result.outcomes[0].catches[0].instance,'gold-ingot');}finally{sim.dispose();}
 const removed=new SpecialSimulation(manifest.targets.filter(t=>t.id!=='gold-ingot'),meshes,input,false,false,manifest.targets);
 try{const result=finishPhysics(removed);assert(!result.outcomes[0].catches.some(c=>c.instance==='gold-ingot'));assert.equal(removed.rings[0].world.colliders.len(),manifest.targets.length*2-2+24+1,'only the cleared prize mesh is removed; its stool stays solid');}finally{removed.dispose();}
});
test('a physically enlarged ring settles around two targets while an ordinary ring cannot enclose both',()=>{
 const geometry=new T.CylinderGeometry(.045,.045,.10,12);geometry.translate(0,.05,0);
 const mesh={positions:geometry.attributes.position.array,indices:new Uint32Array(geometry.index.array)};
 const targets=[-.17,.17].map((x,i)=>({id:'target-'+i,kind:'product',productId:'gold-ingot',x,z:0,top:.1,height:.1,radius:.045,points:1,stoolSize:.25}));
 const data=new Map(targets.map(t=>[t.id,mesh]));
 for(const scale of [1,2.5]){
  const sim=new TossSimulation(targets,data,{x:0,power:0},{position:{x:0,y:.4,z:0},velocity:{x:0,y:0,z:0}},{scale,multiHit:true});
  try{const r=finishPhysics(sim);if(scale===2.5)assert.equal(r.catches?.length,2);else assert.notEqual(r.catches?.length,2);}finally{sim.dispose();}
 }
 geometry.dispose();
});
test('large-ring catches still reject motion, vertical rings and planes that miss the target',()=>{
 const t={kind:'product',x:0,z:0,top:.1,height:.2,radius:.1,stoolSize:.28},p={x:0,y:.15,z:0},q={x:0,y:0,z:0,w:1},zero={x:0,y:0,z:0};
 assert(magicRingIsAround(p,q,zero,zero,t,3));
 assert(!magicRingIsAround(p,q,{x:1,y:0,z:0},zero,t,3));
 assert(!magicRingIsAround(p,{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},zero,zero,t,3));
 assert(!magicRingIsAround({...p,y:1},q,zero,zero,t,3));
 assert(!magicRingIsAround({...p,x:1},q,zero,zero,t,3));
});

test('the maximum magic ring really clears adjacent prizes in the full forty-position stall',()=>{
 const a=manifest.targets.find(t=>t.id==='gold-ingot'),b=manifest.targets.find(t=>t.id==='market-lantern');
 const sim=new TossSimulation(manifest.targets,meshes,{x:0,power:0},{position:{x:(a.x+b.x)/2,y:.6,z:(a.z+b.z)/2},velocity:{x:0,y:0,z:0}},{scale:3,multiHit:true});
 try{const result=finishPhysics(sim);assert(result.catches?.some(t=>t.instance===a.id));assert(result.catches?.some(t=>t.instance===b.id));}finally{sim.dispose();}
});
