import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {dailyTasks,dailyCoinMax,DAILY_COIN_MAX,CLASSIC_COMPLETION} from '../.compiled/daily-tasks.js';
import {ProgressStore} from '../.compiled/store.js';
import {DailyTaskDock,ScoreResult,DailyRewardStrip} from '../.compiled/components.js';

const now=Date.UTC(2026,10,28,12);let seq=0;
const act=(s,cmd,time=now,id=`daily-${++seq}`)=>applyCommand(s,cmd,id,time);
const player=()=>act(newProgress(now),{type:'age',value:'accepted'});
const share=s=>act(act(s,{type:'share-start'}),{type:'share-claim',confirmed:true});
function finish(s){s=act(s,{type:'start',mode:'classic'});for(let i=0;i<20;i++){const shot=`daily-shot-${++seq}`;s=act(s,{type:'throw',shot});s=act(s,{type:'settle',shot,product:null,points:0});}return s;}

test('starting a share never grants coins; explicit post confirmation is required',()=>{
 const s=player();assert.throws(()=>act(s,{type:'share-claim',confirmed:true}),/Share the game/);
 const started=act(s,{type:'share-start'});assert.equal(started.coins,100);assert.equal(started.daily.shareClaimed,false);
 assert.throws(()=>act(started,{type:'share-claim',confirmed:false}),/Share the game/);
 assert.equal(act(started,{type:'share-claim',confirmed:true}).coins,130);
});

test('30 share coins can be claimed only once, including replaying the same receipt',()=>{
 const started=act(player(),{type:'share-start'}),cmd={type:'share-claim',confirmed:true};
 const claimed=act(started,cmd,now,'share-receipt');
 assert.equal(act(claimed,cmd,now,'share-receipt'),claimed);
 assert.throws(()=>act(claimed,cmd),/already been claimed/);
 const again=act(claimed,{type:'share-start'});assert.equal(again.coins,130);assert.equal(again.daily.shareClaimed,true);
});

test('UTC rollover resets share eligibility and requires a new share preparation',()=>{
 const before=Date.UTC(2026,10,28,23,59,59);const claimed=share(player());
 assert.throws(()=>act(claimed,{type:'share-claim',confirmed:true},before),/already/);
 assert.throws(()=>act(claimed,{type:'share-claim',confirmed:true},before+2000),/Share the game/);
 let next=act(claimed,{type:'share-start'},before+2000);next=act(next,{type:'share-claim',confirmed:true},before+2000);
 assert.equal(next.coins,160);assert.equal(next.daily.day,'2026-11-29');
});

test('old progress without share fields keeps wallet, inventory, collection and saved round',()=>{
 let s=act(player(),{type:'exchange',pack:'rings-100'});s=act(s,{type:'start',mode:'classic'});s.collection['bamboo-panda']=now;s.settings.volume=23;
 delete s.daily.shareStarted;delete s.daily.shareClaimed;
 assert(validProgress(s));let value=JSON.stringify(s);const store=new ProgressStore({read:()=>value,write:v=>{value=v;}},now);
 assert.equal(store.status,'ready');assert.deepEqual(store.state,s);
 const claimed=share(store.state);assert.equal(claimed.coins,s.coins+30);assert.deepEqual(claimed.round,s.round);assert.deepEqual(claimed.collection,s.collection);assert.equal(claimed.inventory,s.inventory);assert.equal(claimed.settings.volume,23);
});

test('corrupt sharing fields are rejected and age eligibility still gates rewards',()=>{
 const s=player();assert.equal(validProgress({...s,daily:{...s.daily,shareStarted:'yes'}}),false);
 assert.equal(validProgress({...s,daily:{...s.daily,shareClaimed:true,shareStarted:false}}),false);
 for(const value of ['unknown','denied'])for(const cmd of [{type:'share-start'},{type:'share-claim',confirmed:true}])assert.throws(()=>act({...s,age:value},cmd),/18 or older/);
});

test('two tabs sharing a save cannot each collect the same daily sharing reward',async()=>{
 const s=act(player(),{type:'share-start'});let value=JSON.stringify(s);const port={read:()=>value,write:v=>{value=v;}};
 const a=new ProgressStore(port,now),b=new ProgressStore(port,now);
 const results=await Promise.allSettled([a.commit({type:'share-claim',confirmed:true},'tab-a-share',now),b.commit({type:'share-claim',confirmed:true},'tab-b-share',now)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(JSON.parse(value).coins,130);
});

test('six daily tasks separate 50 login + 5 check-in + 10 + 15 + 25 + 30; collection success is not required',()=>{
 let s=act(player(),{type:'exchange',pack:'rings-100'}),wallet=s.coins;
 s=act(act(s,{type:'login'}),{type:'check-in'});s=finish(s);s=act(s,{type:'mission',mission:'throws-10'});s=act(s,{type:'mission',mission:'rounds-1'});s=finish(s);s=act(s,{type:'mission',mission:'rounds-2'});s=share(s);
 assert.equal(DAILY_COIN_MAX,130);assert.equal(s.coins-wallet,135);assert.equal(s.daily.rounds,2);assert.equal(dailyTasks(s,now).length,6);assert(dailyTasks(s,now).every(t=>t.claimed));
});

test('the twentieth launched ring does not complete a task until its final settlement',()=>{
 let s=act(player(),{type:'exchange',pack:'rings-20'});s=act(s,{type:'start',mode:'classic'});
 for(let i=0;i<19;i++){const shot=`finish-${i}`;s=act(s,{type:'throw',shot});s=act(s,{type:'settle',shot,product:null,points:0});}
 s=act(s,{type:'throw',shot:'last-ring'});assert.equal(s.round.ringsLeft,0);assert.equal(s.daily.rounds,0);assert.equal(s.round.status,'active');
 assert.throws(()=>act(s,{type:'mission',mission:'rounds-1'}),/Complete/);
 s=act(s,{type:'settle',shot:'last-ring',product:null,points:0});assert.equal(s.daily.rounds,1);assert.equal(s.round.status,'complete');
 assert.equal(act(s,{type:'mission',mission:'rounds-1'}).coins,s.coins+15);
 assert(ScoreResult(s,s.round).includes('All 20 rings are settled'));
});

test('task dock keeps six actions but sends long rules to the readable guide',()=>{
 const html=DailyTaskDock(player());assert.equal((html.match(/data-task-id=/g)||[]).length,6);assert(html.includes('data-action="toggle-tasks"'));assert(html.includes('data-action="close-tasks"'));assert(!html.includes(CLASSIC_COMPLETION));assert(!html.includes('Rules & reset'));assert(html.includes('href="/how-to-play/#coins"'));assert(html.includes('Share on social media'));
});

test('claimed tasks remain visible with distinct login and check-in icons and no completed accordion',t=>{
 t.mock.method(Date,'now',()=>now);
 let s=act(player(),{type:'exchange',pack:'rings-100'});s=finish(finish(s));
 s=act(s,{type:'login'});for(const mission of ['throws-10','rounds-1','rounds-2'])s=act(s,{type:'mission',mission});
 const html=DailyTaskDock(s);
 assert.equal((html.match(/data-task-id=/g)||[]).length,6);
 assert.equal((html.match(/aria-label="Reward claimed"/g)||[]).length,4);
 assert(!html.includes('<details'));assert(!html.includes('task-completed'));
 for(const id of ['login','checkin','throws-10','rounds-1','rounds-2','share'])assert(html.includes(`data-task-icon="${id}"`));
 assert(html.includes('data-action="share"'));assert(html.includes('data-action="toggle-tasks"'));
});

test('Plus daily entitlement resets at UTC midnight and returns to free when expired',()=>{
 const start=Date.UTC(2026,10,28,23,59,59),next=start+2000;
 let s=player();s.vipUntil=next+86400000;
 s=applyCommand(s,{type:'login'},'plus-day-1',start,false,150);
 assert.equal(s.coins,250);assert.equal(dailyTasks(s,start)[0].claimed,true);assert.equal(dailyCoinMax(s,start),245);
 assert.equal(dailyTasks(s,next)[0].coins,150);
 s=applyCommand(s,{type:'login'},'plus-day-2',next,false,150);assert.equal(s.coins,400);
 const expired=next+86400000;assert.equal(dailyCoinMax(s,expired),135);assert.equal(dailyTasks(s,expired)[0].coins,50);
});
test('historical 100-coin claims load safely and receive only the remaining 50 under Plus',()=>{
 let s=player();s.vipUntil=now+86400000;s.daily.loginClaimed=true;s.daily.loginCoinsGranted=100;s.coins=200;
 assert.equal(validProgress(s),true);assert.equal(dailyTasks(s,now)[0].coins,50);
 s=applyCommand(s,{type:'login'},'plus-legacy-topup',now,false,150);assert.equal(s.coins,250);assert.equal(validProgress(s),true);
 assert.throws(()=>applyCommand(s,{type:'login'},'plus-legacy-again',now,false,150),/already/);
});

test('the home reward strip shows the remaining Plus bonus instead of a false claimed state',()=>{
 const current=Date.now();let s=applyCommand(newProgress(current),{type:"age",value:"accepted"},"strip-age",current);s.vipUntil=current+86400000;
 s.daily.loginClaimed=true;s.daily.loginCoinsGranted=50;
 assert.match(DailyRewardStrip(s),/100 login coins ready/);
 s=applyCommand(s,{type:'login'},'strip-plus-claim',current,false,150);
 assert.match(DailyRewardStrip(s),/Login reward claimed for this UTC day/);
});
