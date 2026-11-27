import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
import {renderPage} from '../.compiled/components.js';
test('test credit is blocked by default and absent from ordinary page output',()=>{
 assert.throws(()=>applyCommand(newProgress(100),{type:'preview-credit'},'credit',100),/local playtest/);
 assert.doesNotMatch(renderPage('/',newProgress(100)),/data-action="preview-credit"/);
 assert.doesNotMatch(renderPage('/',newProgress(100),true),/data-action="preview-credit"/);
});
test('local credit adds 5000 once on load, preserves a pending round and permits explicit top-ups',async()=>{
 let s=applyCommand(newProgress(100),{type:'age',value:'accepted'},'age',100);
 s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'classic',100);
 s=applyCommand(s,{type:'throw',shot:'pending'},'throw',100);
 const round=structuredClone(s.round),settings=structuredClone(s.settings);
 let saved=JSON.stringify(s);const port={read:()=>saved,write:v=>{saved=v;}};
 const store=new ProgressStore(port,100,false,true);
 await store.commit({type:'preview-credit',initial:true},'first',100);
 assert.equal(store.state.coins,5100);assert.deepEqual(store.state.round,round);assert.deepEqual(store.state.settings,settings);
 await store.commit({type:'preview-credit',initial:true},'refresh',100);assert.equal(store.state.coins,5100);
 await store.commit({type:'preview-credit'},'manual',100);assert.equal(store.state.coins,10100);
 await store.commit({type:'preview-credit'},'manual',100);assert.equal(store.state.coins,10100);
 assert.equal(new ProgressStore(port,100).state.coins,10100);
});
