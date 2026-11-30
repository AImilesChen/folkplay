import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initPhysics,decodeMeshes,TossSimulation,magicRingIsAround} from '../.compiled/game/physics.js';
import {replayRankingThrow} from '../.compiled/server/ranking-physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
await initPhysics();const m=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json')),b=await readFile('public/assets/game/lineup-v11/collision.bin'),buffer=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),meshes=decodeMeshes(buffer,m.targets);
const run=input=>{const sim=new TossSimulation(structuredClone(m.targets),meshes,input);try{let result;while(!(result=sim.step())){}return result;}finally{sim.dispose();}};
test('reproduced stool-edge hook no longer scores; original saved rule still replays exactly',async()=>{
 const base={x:-.10762254901960785+17*.025,power:.225,experience:2,vendorMotion:{from:0,to:0}};
 assert.equal(run({...base,catchRule:3}).product,'lucky-pouch');
 const corrected=run({...base,catchRule:4});assert.equal(corrected.product,null);assert.equal(corrected.points,0);assert.equal(corrected.reason,'miss');
 const binding={fetch:async req=>new Response(new URL(req.url).pathname.endsWith('.json')?JSON.stringify(m):buffer)};
 assert.deepEqual(await replayRankingThrow(binding,{...base,catchRule:4,shot:'edge',step:0,physicsVersion:'rapier-0.21-v11'}),corrected);
});
test('ring enclosing the actual pouch body still catches and scores',()=>{const result=run({x:-.10762254901960785+17*.025,power:.09,experience:2,catchRule:4,vendorMotion:{from:0,to:0}});assert.equal(result.product,'lucky-pouch');assert.equal(result.points,1);});
test('large ring around only a stool below the prize cannot count under the new rule',()=>{
 const target={kind:'product',x:0,z:0,top:.4,height:.25,radius:.05,stoolSize:.4},p={x:0,y:.2,z:0},q={x:0,y:0,z:0,w:1},zero={x:0,y:0,z:0};
 assert.equal(magicRingIsAround(p,q,zero,zero,target,3,true),true);assert.equal(magicRingIsAround(p,q,zero,zero,target,3,false),false);
});
test('new pending rule is valid while an existing rule-three throw remains resumable',()=>{
 const time=Date.now();let state=newProgress(time);for(const [i,command] of [{type:'age',value:'accepted'},{type:'exchange',pack:'rings-20'},{type:'start',mode:'classic'},{type:'throw',shot:'old',input:{x:0,power:.2,experience:2,catchRule:3}}].entries())state=applyCommand(state,command,'setup'+i,time);
 assert.equal(validProgress(state),true);assert.equal(state.round.pendingThrow.catchRule,3);
 state.round.pendingThrow.catchRule=4;assert.equal(validProgress(state),true);
});
