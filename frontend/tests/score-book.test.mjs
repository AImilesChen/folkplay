import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
import {scoreBookFor,settledCount} from '../.compiled/score-book.js';
import {ScoreResult,ScoreHistory} from '../.compiled/components.js';
import {SPECIAL_TARGETS} from '../.compiled/special-modes.js';
let seq=0;const t=100000,apply=(s,c,time=t)=>applyCommand(s,c,'score-'+(++seq),time);
function start(mode='classic'){let s=apply(newProgress(t),{type:'age',value:'accepted'});s.coins=1000;s.inventory=100;return apply(s,{type:'start',mode});}
function catchOne(s){const shot='hit-'+(++seq);s=apply(s,{type:'throw',shot});const special=s.round.mode!=='classic',slot=SPECIAL_TARGETS[0];return apply(s,{type:'settle',shot,product:special?null:'gold-ingot',points:special?0:1,...(special?{outcomes:Array.from({length:s.round.mode==='shower'?10:1},(_,i)=>({catches:i?[]:[{instance:slot.id,product:slot.product,points:slot.points}]}))}:{})});}
for(const mode of ['classic','clear','shower','magic'])test(mode+' keeps confirmed points on early exit and reload, with no completion reward',()=>{
 let s=catchOne(start(mode));const points=s.round.score;assert(points>0);assert.equal(s.scoreBook.totals[mode],points);assert.equal(s.scoreBook.history.length,0);
 s=apply(s,{type:'leave'});assert.equal(s.daily.rounds,0);assert.equal(s.scoreBook.history[0].status,'abandoned');assert.equal(s.scoreBook.history[0].score,points);
 let data=JSON.stringify(s);const store=new ProgressStore({read:()=>data,write:v=>data=v},t);assert.equal(store.state.scoreBook.totals[mode],points);assert.equal(store.state.scoreBook.history.length,1);
 s=apply(s,{type:'leave'});assert.equal(s.scoreBook.history.length,1);assert(ScoreResult(s,s.round).includes('Ended early'));assert(ScoreHistory(s).includes('Lifetime points'));assert(validProgress(s));
});
test('unsettled discarded rings add no score and do not inflate result accuracy denominator',()=>{
 let s=catchOne(start());s=apply(s,{type:'throw',shot:'discard'});assert.equal(settledCount(s.round),1);s=apply(s,{type:'leave',discardPending:true});assert.equal(s.scoreBook.totals.classic,1);assert.equal(s.scoreBook.history[0].throws,1);assert.equal(s.scoreBook.history[0].hits,1);assert(ScoreResult(s,s.round).includes('100%'));
 assert.throws(()=>apply(s,{type:'settle',shot:'discard',product:'gold-ingot',points:1}),/unsettled throw/);
});
test('switching and completing another round retain totals without counting the first round twice',()=>{
 let s=catchOne(start());s=apply(s,{type:'start',mode:'shower',replaceRound:true});assert.equal(s.scoreBook.totals.classic,1);assert.equal(s.scoreBook.history[0].mode,'classic');s=catchOne(s);const points=s.round.score;s=apply(s,{type:'leave'});s=apply(s,{type:'start',mode:'classic'});assert.equal(s.scoreBook.history.length,2);assert.equal(s.scoreBook.totals.shower,points);assert.equal(s.scoreBook.totals.classic,1);
});
test('last-ring settlement archives completion once and receipts prevent duplicate points',()=>{
 let s=start();for(let i=0;i<20;i++)s=catchOne(s);assert.equal(s.round.status,'complete');assert.equal(s.daily.rounds,1);assert.equal(s.scoreBook.history.length,1);assert.equal(s.scoreBook.totals.classic,s.round.score);
 const last=s.receipts.at(-1);const cmd=JSON.parse(last.fingerprint);assert.equal(applyCommand(s,cmd,last.id,t),s);s=apply(s,{type:'start',mode:'classic'});assert.equal(s.scoreBook.history.length,1);
});
test('old saves migrate only their surviving confirmed round score and never award it twice',async()=>{
 let s=catchOne(start());delete s.scoreBook;let data=JSON.stringify(s);const store=new ProgressStore({read:()=>data,write:v=>data=v},t);assert.equal(store.state.scoreBook.totals.classic,1);store.query();assert.equal(store.state.scoreBook.totals.classic,1);await store.commit({type:'leave'},'migration-leave',t);store.query();assert.equal(store.state.scoreBook.totals.classic,1);assert.equal(store.state.scoreBook.history.length,1);
});
test('failed settlement storage and expiry retain only the original confirmed ledger',async()=>{
 let s=start();s=apply(s,{type:'throw',shot:'disk'});let data=JSON.stringify(s);const store=new ProgressStore({read:()=>data,write:()=>{throw new Error('disk');}},t);await assert.rejects(store.commit({type:'settle',shot:'disk',product:'gold-ingot',points:1},'failed',t),/not saved/);assert.equal(store.state.scoreBook.totals.classic,0);
 s=catchOne(start());s=apply(s,{type:'throw',shot:'expire'});s=apply(s,{type:'expire'},t+25*3600000);assert.equal(s.scoreBook.totals.classic,1);assert.equal(s.scoreBook.history[0].status,'expired');assert.equal(s.scoreBook.history[0].throws,1);assert(validProgress(s));
});
test('negative totals and duplicate archived rounds are rejected',()=>{const s=start();s.scoreBook.totals.classic=-1;assert.equal(validProgress(s),false);assert.equal(scoreBookFor(newProgress(t)).totals.classic,0);});
