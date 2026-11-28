import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {GameShell} from '../.compiled/components.js';
import {ProgressStore} from '../.compiled/store.js';
let seq=0;const t=100000,apply=(s,c)=>applyCommand(s,c,'switch-'+(++seq),t);
function ready(mode){let s=newProgress(t);s=apply(s,{type:'age',value:'accepted'});s.coins=500;s.inventory=100;return apply(s,{type:'start',mode});}
test('picking up the ring replaces the detached start menu while power stays present in every state',()=>{
 const idle=GameShell(newProgress(t),true,true);
 assert.equal((idle.match(/data-action="classic-intro"/g)||[]).length,0);
 assert(!idle.includes('controller-start'));assert(idle.includes('id="throw-power"'));assert(idle.includes('Hold the ring'));assert(!idle.includes('class="button classic-entry"'));
 const classic=GameShell(ready('classic'),true,true);
 assert(!classic.includes('data-action="classic-intro"'));assert(classic.includes('controller-classic'));
 for(const mode of ['clear','shower','magic']){
  let state=ready(mode),html=GameShell(state,true,true);
  assert.equal((html.match(/data-action="classic-intro"/g)||[]).length,1);
  assert(html.includes('Switch to Classic Toss'));assert(!html.includes('controller-start'));
  state=apply(state,{type:'leave'});html=GameShell(state,true,true);
  assert.equal((html.match(/data-action="classic-intro"/g)||[]).length,0);
  assert(!html.includes('Switch to Classic Toss'));assert(!html.includes('controller-start'));assert(html.includes('id="throw-power"'));
 }
});
for(const mode of ['classic','clear','shower','magic'])test(mode+' can explicitly discard a paused shot and switch without duplicate charges',()=>{
 let s=ready(mode);s=apply(s,{type:'throw',shot:'paused',input:{x:0,power:.2}});const coins=s.coins,inventory=s.inventory,throws=s.round.throws;
 assert.throws(()=>apply(s,{type:'leave'}),/current throw/);
 s=apply(s,{type:'leave',discardPending:true});assert.equal(s.round.status,'abandoned');assert.equal(s.round.pendingShot,null);assert.equal(s.round.pendingThrow,null);assert.equal(s.round.throws,throws);assert.equal(s.coins,coins);assert.equal(s.inventory,inventory);assert.equal(s.daily.rounds,0);assert(validProgress(s));
 assert.throws(()=>apply(s,{type:'settle',shot:'paused',product:'gold-ingot',points:1}),/unsettled throw/i);
 const next=mode==='magic'?'shower':'magic';s=apply(s,{type:'start',mode:next});assert.equal(s.coins,coins-100);assert.equal(s.inventory,inventory);assert.equal(s.round.mode,next);
});
test('saved pending classic record restores and exits without clearing balance or confirmed collection',()=>{
 let s=ready('classic');s=apply(s,{type:'throw',shot:'hit'});s=apply(s,{type:'settle',shot:'hit',product:'gold-ingot',points:1});s=apply(s,{type:'throw',shot:'stuck'});let data=JSON.stringify(s);const store=new ProgressStore({read:()=>data,write:v=>{data=v;}},t+1);assert.equal(store.status,'ready');s=apply(store.state,{type:'leave',discardPending:true});assert.equal(s.coins,500);assert.equal(s.inventory,80);assert.equal(s.round.score,1);assert.equal(s.collection['gold-ingot'],t);assert(validProgress(s));
});
for(const mode of ['classic','clear','shower','magic'])test(mode+' has the same visible pause controller during pending throws',()=>{
 let s=ready(mode);s=apply(s,{type:'throw',shot:'flight'});const html=GameShell(s,true,true);assert(html.includes('controller-'+mode));assert(html.includes('aria-label="Pause game"'));assert(html.includes('data-action="leave"'));if(mode==='magic')assert(html.includes('id="ring-size"'));else assert(!html.includes('id="ring-size"'));
});

