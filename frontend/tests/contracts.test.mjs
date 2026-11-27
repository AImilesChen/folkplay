import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand,isExpired,validProgress} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
import {UnconnectedEngine} from '../.compiled/engine.js';
import {Analytics} from '../.compiled/analytics.js';
import {renderPage} from '../.compiled/components.js';
const t=Date.UTC(2026,10,25,12);let seq=0;
const apply=(s,c,time=t,key=`op-${++seq}`)=>applyCommand(s,c,key,time);
const accepted=()=>apply(newProgress(t),{type:'age',value:'accepted'});
function memory(initial=null){let value=initial;return {read:()=>value,write:v=>{value=v;}};}
function finish(s,mode,hits=false,time=t){s=apply(s,{type:'start',mode},time);const n=20;for(let i=0;i<n;i++){const shot=`shot-${++seq}`;s=apply(s,{type:'throw',shot},time);s=apply(s,{type:'settle',shot,product:hits?'bamboo-panda':null,points:hits?2:0},time);}return s;}
test('age eligibility gates resource actions; denied players cannot claim',()=>{let s=newProgress(t);assert.throws(()=>apply(s,{type:'exchange',pack:'rings-20'}),/18 or older/);s=apply(s,{type:'age',value:'denied'});assert.throws(()=>apply(s,{type:'login'}),/18 or older/);});
test('fixed packs and inventory allocation do not charge coins twice',()=>{let s=apply(accepted(),{type:'exchange',pack:'rings-100'});assert.equal(s.coins,40);assert.equal(s.inventory,100);s=apply(s,{type:'start',mode:'classic'});assert.equal(s.coins,40);assert.equal(s.inventory,80);assert.equal(s.round.ringsLeft,20);assert.throws(()=>apply(s,{type:'start',mode:'classic'}),/Resume or leave/);});
test('idempotent same request returns the prior state, mismatched command is rejected',()=>{const base=accepted();const cmd={type:'exchange',pack:'rings-20'};const s=apply(base,cmd,t,'one-request');assert.equal(apply(s,cmd,t,'one-request'),s);assert.throws(()=>apply(s,{type:'exchange',pack:'rings-100'},t,'one-request'),/different action/);});
test('insufficient coins and inventory leave original state untouched',()=>{const base=accepted();const s={...base,coins:10};assert.throws(()=>apply(s,{type:'exchange',pack:'rings-20'}),/Not enough/);assert.equal(s.coins,10);assert.throws(()=>apply(base,{type:'start',mode:'classic'}),/20 inventory/);assert.equal(base.inventory,0);});
test('UTC rollover grants once per day and does not expire inventory',()=>{const before=Date.UTC(2026,10,25,23,59,59);let s=apply(accepted(),{type:'login'},before);assert.equal(s.coins,150);assert.throws(()=>apply(s,{type:'login'},before),/already/);s=apply(s,{type:'exchange',pack:'rings-20'},before);s=apply(s,{type:'login'},before+2000);assert.equal(s.coins,180);assert.equal(s.inventory,20);assert.equal(s.daily.day,'2026-11-26');});
test('removed and unknown modes cannot be started, even through a direct command',()=>{
 const s=accepted();
 for(const mode of ['tutorial','practice','unlimited','unknown'])assert.throws(()=>apply(s,{type:'start',mode}),/mode is unavailable/);
 assert.equal(s.round,null);assert.equal(s.coins,100);assert.equal(s.inventory,0);
});
test('every playable mode stops when its allocated rings run out',()=>{
 for(const mode of ['classic']){
  let s=accepted();if(mode==='classic')s=apply(s,{type:'exchange',pack:'rings-20'});
  s=finish(s,mode);assert.equal(s.round.ringsLeft,0);assert.equal(s.round.status,'complete');
  assert.throws(()=>apply(s,{type:'throw',shot:'extra'}),/Start a round/);
  if(mode==='classic')assert.throws(()=>apply(s,{type:'start',mode}),/20 inventory/);
 }
});
for(const retiredMode of ['practice','tutorial'])test(retiredMode+' saves close that round and preserve wallet, collection and settings',async()=>{
 const s=accepted();s.inventory=40;s.coins=17;s.collection['bamboo-panda']=t;s.settings.volume=23;
 s.round={id:'old-session',mode:retiredMode,status:'active',pendingShot:'old-shot'};
 assert.equal(validProgress(s),false);
 const port=memory(JSON.stringify(s)),store=new ProgressStore(port,t);
 assert.equal(store.status,'ready');assert.equal(store.state.round,null);
 assert.equal(store.state.coins,17);assert.equal(store.state.inventory,40);
 assert.equal(store.state.collection['bamboo-panda'],t);assert.equal(store.state.settings.volume,23);
 store.query();assert.equal(store.state.round,null);
 await store.commit({type:'start',mode:'classic'},'after-retirement',t);
 assert.equal(store.state.inventory,20);assert.equal(store.state.coins,17);
 assert.equal(JSON.parse(port.read()).round.mode,'classic');
});
test('game, guide and terms never advertise a free unlimited mode',()=>{
 for(const route of ['/','/games/ring-toss/','/how-to-play/','/terms','/__dev/game/v11/']){
  assert.doesNotMatch(renderPage(route,accepted()),/free tutorial|tutorial rings|5 free|practice|unlimited|∞/i);
 }
});
test('one unsettled shot and one matching settlement; no double score',()=>{let s=apply({...accepted(),inventory:20},{type:'start',mode:'classic'});s=apply(s,{type:'throw',shot:'a'});assert.throws(()=>apply(s,{type:'throw',shot:'b'}),/unsettled/);assert.throws(()=>apply(s,{type:'settle',shot:'wrong',product:null,points:0}),/does not match/);s=apply(s,{type:'settle',shot:'a',product:'bamboo-panda',points:2});assert.equal(s.round.score,2);assert.throws(()=>apply(s,{type:'settle',shot:'a',product:'bamboo-panda',points:2}),/does not match/);});
test('classic throw/round missions grant 10+15+25 exactly once; zero-hit completion counts',()=>{let s=apply(accepted(),{type:'exchange',pack:'rings-100'});s=finish(s,'classic');s=apply(s,{type:'mission',mission:'throws-10'});s=apply(s,{type:'mission',mission:'rounds-1'});assert.equal(s.coins,65);assert.throws(()=>apply(s,{type:'mission',mission:'rounds-2'}),/Complete/);s=finish(s,'classic');s=apply(s,{type:'mission',mission:'rounds-2'});assert.equal(s.coins,90);assert.equal(s.daily.rounds,2);assert.throws(()=>apply(s,{type:'mission',mission:'rounds-2'}),/already/);});
test('leaving forfeits assigned rings only and does not complete a task',()=>{let s=apply(accepted(),{type:'exchange',pack:'rings-100'});s=apply(s,{type:'start',mode:'classic'});s=apply(s,{type:'throw',shot:'catch'});s=apply(s,{type:'settle',shot:'catch',product:'bamboo-panda',points:2});s=apply(s,{type:'leave'});assert.equal(s.inventory,80);assert.equal(s.coins,40);assert.equal(s.collection['bamboo-panda'],t);assert.equal(s.daily.rounds,0);assert.equal(s.round.status,'abandoned');});
test('24-hour expiry preserves inventory and collection; no new action in expired round',()=>{let s=apply(accepted(),{type:'exchange',pack:'rings-100'});s=apply(s,{type:'start',mode:'classic'});assert(!isExpired(s.round,t+24*3600000-1));assert(isExpired(s.round,t+24*3600000));assert.throws(()=>apply(s,{type:'throw',shot:'late'},t+24*3600000),/expired/);s=apply(s,{type:'expire'},t+25*3600000);assert.equal(s.inventory,80);assert.equal(s.round.status,'expired');});
test('save failure never publishes an unconfirmed balance',async()=>{const port=memory(JSON.stringify(accepted()));const store=new ProgressStore({...port,write(){throw new Error('quota');}},t);await assert.rejects(store.commit({type:'exchange',pack:'rings-20'},'fail',t),/not saved/);assert.equal(store.state.coins,100);assert.equal(store.status,'failed');});
test('lost response with readable original receipt resolves without a duplicate charge',async()=>{const port=memory(JSON.stringify(accepted()));const store=new ProgressStore({read:port.read,write(v){port.write(v);throw new Error('lost response');}},t);await store.commit({type:'exchange',pack:'rings-20'},'same',t);assert.equal(store.state.coins,80);await store.commit({type:'exchange',pack:'rings-20'},'same',t);assert.equal(store.state.coins,80);});
test('unknown result blocks a new action until querying the original record',async()=>{const port=memory(JSON.stringify(accepted()));let unavailable=false;const store=new ProgressStore({read(){if(unavailable)throw new Error('unavailable');return port.read();},write(v){port.write(v);unavailable=true;throw new Error('lost');}},t);await assert.rejects(store.commit({type:'exchange',pack:'rings-20'},'unknown',t),/unknown/);assert.equal(store.state.coins,100);await assert.rejects(store.commit({type:'login'},'new',t),/original request/);unavailable=false;store.query();assert.equal(store.state.coins,80);assert.equal(store.state.inventory,20);});
test('another tab revision reloads rather than overwriting its progress',async()=>{const port=memory(JSON.stringify(accepted()));const a=new ProgressStore(port,t),b=new ProgressStore(port,t);await a.commit({type:'exchange',pack:'rings-20'},'tab-a',t);await assert.rejects(b.commit({type:'login'},'tab-b',t),/another tab/);assert.equal(b.state.coins,80);await b.commit({type:'login'},'tab-b-retry',t);assert.equal(b.state.coins,130);});
test('corrupt save is retained; invalid balances/settings are not accepted',async()=>{const port=memory('{broken');const store=new ProgressStore(port,t);assert.equal(store.status,'corrupt');assert.equal(port.read(),'{broken');await assert.rejects(store.commit({type:'login'},'bad',t),/could not be read/);assert(!validProgress({...accepted(),coins:-1}));assert(!validProgress({...accepted(),settings:{sound:true}}));});
test('unconnected engine produces no fabricated hit result',async()=>{const engine=new UnconnectedEngine();assert.equal(engine.available,false);await assert.rejects(engine.throw({x:0,power:.5},new AbortController().signal),/not connected/);});
test('unconfigured or preview analytics does not load scripts or send events',()=>{for(const config of [{measurementId:'',preview:false},{measurementId:'G-TEST123',preview:true}]){const analytics=new Analytics(config);analytics.setConsent('accepted');assert.equal(analytics.configured,false);assert.equal(analytics.event('ring_thrown',{mode:'classic'}),false);analytics.setConsent('rejected');}});
