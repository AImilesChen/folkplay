import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
const time=100000;
const ready=()=>applyCommand(newProgress(time),{type:'age',value:'accepted'},'adult',time);
for(const [pack,coins,inventory] of [['rings-20',80,0],['rings-100',40,80]])test(pack+' exchanges and starts in one saved operation, with one charge',()=>{
 const base=ready(),cmd={type:'start',mode:'classic',pack},next=applyCommand(base,cmd,'one-click',time);
 assert.equal(next.coins,coins);assert.equal(next.inventory,inventory);assert.equal(next.round.ringsLeft,20);assert.equal(next.round.mode,'classic');assert(validProgress(next));
 assert.equal(next.revision,base.revision+1);assert.equal(applyCommand(next,cmd,'one-click',time),next);
 assert.equal(base.coins,100);assert.equal(base.inventory,0);assert.equal(base.round,null);
 assert.throws(()=>applyCommand(next,cmd,'second-click',time),/Resume or leave/);
});
test('invalid or unaffordable combined starts cannot debit coins or create a partial round',()=>{
 const s=ready();s.coins=19;
 assert.throws(()=>applyCommand(s,{type:'start',mode:'classic',pack:'rings-20'},'low',time),/Not enough coins/);
 assert.equal(s.coins,19);assert.equal(s.inventory,0);assert.equal(s.round,null);
 assert.throws(()=>applyCommand(ready(),{type:'start',mode:'magic',pack:'rings-20'},'wrong',time),/Classic Toss/);
});
test('combined start storage failure preserves both wallet and inventory and can be retried once',async()=>{
 let data=JSON.stringify(ready()),fail=true,writes=0;
 const store=new ProgressStore({read:()=>data,write:v=>{writes++;if(fail)throw new Error('disk');data=v;}},time);
 const cmd={type:'start',mode:'classic',pack:'rings-100'};
 await assert.rejects(store.commit(cmd,'combined',time),/not saved/);
 assert.equal(store.state.coins,100);assert.equal(store.state.inventory,0);assert.equal(store.state.round,null);
 fail=false;await store.commit(cmd,'combined',time);assert.equal(store.state.coins,40);assert.equal(store.state.inventory,80);assert.equal(store.state.round.ringsLeft,20);
 await store.commit(cmd,'combined',time);assert.equal(store.state.coins,40);assert.equal(writes,2);
});
test('switch confirmation replaces the paid round once and an unaffordable switch preserves it',()=>{
 let s=applyCommand(ready(),{type:'start',mode:'shower'},'shower',time);
 s=applyCommand(s,{type:'throw',shot:'pending'},'throw',time);
 const old=structuredClone(s),switchCmd={type:'start',mode:'classic',pack:'rings-20',replaceRound:true};
 assert.throws(()=>applyCommand(s,switchCmd,'no-money',time),/Not enough coins/);assert.deepEqual(s,old);
 s=applyCommand(s,{type:'login'},'reward',time);
 const next=applyCommand(s,switchCmd,'switch',time);
 assert.equal(next.coins,30);assert.equal(next.inventory,0);assert.equal(next.round.mode,'classic');assert.equal(next.round.ringsLeft,20);assert.equal(next.round.pendingShot,null);assert.equal(next.daily.rounds,0);
 assert.equal(applyCommand(next,switchCmd,'switch',time),next);assert(validProgress(next));
});
