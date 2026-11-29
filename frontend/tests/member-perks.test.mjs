import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyCommand,newProgress,validProgress} from '../.compiled/model.js';
import {loyaltyStatus,refreshAllowance,FRAME_IDS,activeFrame} from '../.compiled/member-perks.js';
import {dailyCoinMax} from '../.compiled/daily-tasks.js';
import {framePicker,frameAvatar} from '../.compiled/avatar-frame.js';
import {boothTargets} from '../.compiled/game/booth-layout.js';
const start=Date.UTC(2026,10,1,12);let serial=0;
const player=()=>({...newProgress(start),age:'accepted'});
const act=(s,cmd,day=0,member=false,id='perk-'+ ++serial)=>applyCommand(s,cmd,id,start+day*86400000,false,member?150:50,{member,boothSeed:100+serial});
test('seven consecutive UTC claims award one bonus, next cycle starts on day eight',()=>{
 for(const member of [false,true]){let s=player();for(let day=0;day<7;day++)s=act(s,{type:'login'},day,member);
  assert.equal(s.coins,100+7*(member?150:50)+(member?200:150));assert.equal(s.checkin.days,7);assert(validProgress(s));assert.equal(dailyCoinMax({...s,...(member?{vipUntil:start+8*86400000}:{})},start+6*86400000),member?430:280);
  assert.throws(()=>act(s,{type:'login'},6,member),/already been claimed/);
  s=act(s,{type:'login'},7,member);assert.equal(s.checkin.days,1);assert.equal(s.checkin.bonusGranted,0);
 }
});
test('missing a UTC day resets the streak; crossing midnight counts once per day',()=>{
 let s=act(player(),{type:'login'});s=act(s,{type:'login'},2);assert.equal(s.checkin.days,1);
 const night=Date.UTC(2026,10,4,23,59,59);s=applyCommand(s,{type:'login'},'night',night);assert.equal(s.checkin.days,2);
 s=applyCommand(s,{type:'login'},'morning',night+2000);assert.equal(s.checkin.days,3);assert.equal(loyaltyStatus(s,night+2000).days,3);
});
test('upgrade on day seven grants only the 100 daily and 50 loyalty difference',()=>{
 let s=player();for(let day=0;day<7;day++)s=act(s,{type:'login'},day);
 const coins=s.coins;s=act(s,{type:'login'},6,true,'upgrade');assert.equal(s.coins,coins+150);assert.equal(s.checkin.days,7);assert.equal(s.checkin.bonusGranted,200);
 assert.equal(act(s,{type:'login'},6,true,'upgrade'),s);assert.throws(()=>act(s,{type:'login'},6,true),/already/);
 assert.throws(()=>act(s,{type:'login'},6,false),/already/);
});
test('legacy check-ins do not backfill unrecorded seven-day history',()=>{
 let s=player();s.daily.loginClaimed=true;s.daily.loginCoinsGranted=50;
 assert.throws(()=>act(s,{type:'login'}),/already/);s=act(s,{type:'login'},1);assert.equal(s.checkin.days,1);
});
test('three free refreshes, paid fourth, UTC reset and expired member are distinct',()=>{
 let s=player();for(let n=0;n<3;n++)s=act(s,{type:'refresh-booth'},0,true);
 assert.equal(s.coins,100);assert.equal(s.daily.freeRefreshesUsed,3);s=act(s,{type:'refresh-booth'},0,true);assert.equal(s.coins,90);
 s=act(s,{type:'refresh-booth'},1,true);assert.equal(s.daily.freeRefreshesUsed,1);assert.equal(s.coins,90);
 s=act(s,{type:'refresh-booth'},1,false);assert.equal(s.coins,80);assert.equal(s.daily.freeRefreshesUsed,1);
 assert.equal(refreshAllowance({...s,vipUntil:start},start+86400000).free,0);
});
test('refresh idempotency, low funds, active round lock and saved layout seed',()=>{
 let s=act(player(),{type:'refresh-booth'},0,true,'refresh-once');assert.equal(act(s,{type:'refresh-booth'},0,true,'refresh-once'),s);
 assert.throws(()=>act({...player(),coins:0},{type:'refresh-booth'}),/10 coins/);
 s.inventory=40;s=act(s,{type:'start',mode:'classic'});assert.equal(s.round.boothSeed,s.boothSeed);
 assert.throws(()=>act(s,{type:'refresh-booth'},0,true),/Finish or end/);
 s=act(s,{type:'throw',shot:'test',input:{x:0,power:.5,boothSeed:999}});assert.equal(s.round.pendingThrow.boothSeed,s.boothSeed);
 let daily=act({...player(),boothSeed:42},{type:'challenge-start'});daily=act(daily,{type:'throw',shot:'fair',input:{x:0,power:.5,boothSeed:999}});assert.equal(daily.round.pendingThrow.boothSeed,undefined);
});
test('frames require trusted membership, retain selection on expiry and offer ten distinct vector designs',()=>{
 let s=player();assert.equal(FRAME_IDS.length,11);
 for(const id of FRAME_IDS.slice(1)){assert.throws(()=>act(s,{type:'avatar-frame',frame:id}),/active Plus/);s=act(s,{type:'avatar-frame',frame:id},0,true);assert(validProgress(s));}
 s.vipUntil=start+1000;assert.equal(activeFrame(s,start),s.avatarFrame);assert.equal(activeFrame(s,start+1000),'none');assert.equal(s.avatarFrame,'laurel');
 const html=framePicker('jade',true);assert.equal((html.match(/data-action="avatar-frame:/g)||[]).length,11);assert.equal(new Set(FRAME_IDS.slice(1).map(id=>frameAvatar('/test.webp',id))).size,10);
 assert(!frameAvatar('/test.webp','<script>').includes('<script>'));
});
test('booth transformation is deterministic, moves prizes, preserves slots, meshes and target values',()=>{
 const manifest=JSON.parse(readFileSync('public/assets/game/lineup-v11/manifest.json','utf8')),original=structuredClone(manifest.targets),a=boothTargets(original,123),b=boothTargets(original,456);
 assert.deepEqual(boothTargets(original,0),original);assert.deepEqual(boothTargets(original,123),a);assert.notDeepEqual(a,b);
 assert(a.filter(t=>t.kind!=='vendor').some((t,i)=>t.x!==original[i].x));assert.deepEqual(original,manifest.targets);
 assert.deepEqual(a.find(t=>t.kind==='vendor'),original.find(t=>t.kind==='vendor'));
 for(const t of a){const old=original.find(v=>v.id===t.id);assert.equal(t.points,old.points);assert.equal(t.file,old.file);assert.equal(t.verticesOffset,old.verticesOffset);assert(original.some(v=>v.x===t.x&&v.z===t.z&&v.top===t.top));}
});
