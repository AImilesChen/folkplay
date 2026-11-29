import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand} from '../.compiled/model.js';
import {availableRings} from '../.compiled/ring-balance.js';
import {GameHud,GameShell} from '../.compiled/components.js';
const now=Date.UTC(2026,10,28,12);let seq=0;
const apply=(s,cmd)=>applyCommand(s,cmd,'balance-'+(++seq),now);
function player(){let s=apply(newProgress(now),{type:'age',value:'accepted'});s.coins=1000;return s;}
test('exchange adds to one available balance before and during a Classic round',()=>{
 let s=apply(player(),{type:'exchange',pack:'rings-20'});assert.equal(availableRings(s),20);
 s=apply(s,{type:'start',mode:'classic'});assert.equal(availableRings(s),20);
 for(let i=0;i<2;i++){s=apply(s,{type:'throw',shot:'balance-shot-'+i});s=apply(s,{type:'settle',shot:'balance-shot-'+i,product:null,points:0});}
 assert.equal(availableRings(s),18);const score=s.round.score;
 s=apply(s,{type:'exchange',pack:'rings-20'});assert.equal(availableRings(s),38);assert.equal(s.round.ringsLeft,18);assert.equal(s.round.score,score);
 s=apply(s,{type:'exchange',pack:'rings-100'});assert.equal(availableRings(s),138);
 assert.equal(availableRings(JSON.parse(JSON.stringify(s))),138);
 const html=GameHud(s,true);assert(html.includes('Available rings'));assert(html.includes('data-stat="rings">138'));assert(!html.includes('Inventory'));assert(!html.includes('Rings left'));
 assert(GameShell(s,true,true).includes('18<small>/20'));
});
test('completion and the next allocation do not duplicate or discard purchased rings',()=>{
 let s=apply(player(),{type:'exchange',pack:'rings-100'});s=apply(s,{type:'start',mode:'classic'});
 for(let i=0;i<20;i++){const shot='finish-balance-'+i;s=apply(s,{type:'throw',shot});s=apply(s,{type:'settle',shot,product:null,points:0});}
 assert.equal(availableRings(s),80);s=apply(s,{type:'start',mode:'classic'});assert.equal(availableRings(s),80);
 s=apply(s,{type:'leave'});assert.equal(availableRings(s),60); // Existing early-end rules still forfeit this round's rings.
});
test('special-mode rings never inflate the Classic ring balance',()=>{
 for(const mode of ['clear','shower','magic']){let s=apply(player(),{type:'exchange',pack:'rings-20'});s=apply(s,{type:'start',mode});assert.equal(availableRings(s),20);assert(GameHud(s,true).includes('Classic rings'));s=apply(s,{type:'exchange',pack:'rings-20'});assert.equal(availableRings(s),40);}
});
