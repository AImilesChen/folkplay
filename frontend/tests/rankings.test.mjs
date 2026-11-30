import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleAuth,hash} from '../.compiled/server/auth.js';
import {handleLeaderboards} from '../.compiled/server/leaderboards.js';
import {newProgress,applyCommand,utcDay,validProgress} from '../.compiled/model.js';
import {availableRings} from '../.compiled/ring-balance.js';
import {RANK_AVATARS,validCountry,publicNickname,weekStart} from '../.compiled/ranking.js';
import {productById} from '../.compiled/catalog.js';
import {LeaderboardContent,RankingPodium} from '../.compiled/leaderboard-page.js';
const origin='https://folkplay.org',token='c'.repeat(64),today=()=>utcDay(Date.now());
const hit={product:'bamboo-panda',points:2,steps:300,position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1}};
const miss={...hit,product:null,points:0};
const request=(path,data,auth=true,extra={})=>Object.assign(new Request(origin+path,{method:data===undefined?'GET':'POST',headers:{...(auth?{Cookie:'__Host-folkplay_session='+token}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json','X-FolkPlay-Request':'1'}),...extra},...(data===undefined?{}:{body:JSON.stringify(data)})}),{cf:{country:'HK'}});
async function fixture(){
 const sql=new DatabaseSync(':memory:');for(const file of ['auth-schema.sql','ranking-schema.sql'])sql.exec(readFileSync(new URL('../worker/'+file,import.meta.url),'utf8'));
 function statement(query,args=[]){return {bind(...params){return statement(query,params);},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}
 let concurrent=false;
 const e={RANKING_READY:'1',ASSETS:{fetch:async()=>new Response('not used by injected test verifier')},AUTH_DB:{prepare:statement,async batch(statements){if(concurrent){concurrent=false;sql.prepare('UPDATE account_users SET revision=revision+1 WHERE id=?').run('u1');}sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}}};
 let p=applyCommand(newProgress(),{type:'age',value:'accepted'},'adult',Date.now());p.inventory=40;
 sql.prepare('INSERT INTO account_users VALUES(?,?,?,?,?,?,?,?)').run('u1','g1','private@example.test','Private Google Name',JSON.stringify(p),p.revision,Date.now(),Date.now());sql.prepare('INSERT INTO account_sessions VALUES(?,?,?)').run(await hash(token),'u1',Date.now()+86400000);
 let result=hit,replays=0;
 const state=()=>JSON.parse(sql.prepare('SELECT progress FROM account_users WHERE id=?').get('u1').progress);
 const profile=async(value={nickname:'Test Panda',country:'HK',avatar:'bamboo-panda',listed:true})=>handleLeaderboards(request('/api/leaderboards/profile',value),e);
 const raw=async(command,{id=crypto.randomUUID(),revision=state().revision}={})=>handleAuth(request('/api/account/command',{command,id,revision}),e,{replay:async()=>{replays++;return result;}});
 const command=async(command,options)=>{const response=await raw(command,options);assert.equal(response.status,200,JSON.stringify(await response.clone().json()));return (await response.json()).progress;};
 const board=async(period='total',country='')=>(await (await handleLeaderboards(request('/api/leaderboards?period='+period+'&country='+country),e)).json());
 const shot=async(value=hit)=>{result=value;const shot=crypto.randomUUID();await command({type:'throw',shot,input:{x:0,power:.5,experience:2,catchRule:4,vendorMotion:{from:0,to:0}}});return shot;};
 return {sql,e,state,profile,raw,command,board,shot,get replays(){return replays;},race(){concurrent=true;},setResult(value){result=value;}};
}
test('country and avatar catalog, nickname validation, UTC Monday boundary',()=>{
 for(const avatar of RANK_AVATARS)assert(productById(avatar));assert(validCountry('HK'));assert(validCountry('TW'));assert(!validCountry('ZZ'));assert(!validCountry('hk'));assert.equal(publicNickname('<script>'),null);assert.equal(publicNickname(' Admin '),null);assert.equal(publicNickname('  Panda   88 '),'Panda 88');assert.equal(weekStart(Date.UTC(2026,10,29)),'2026-11-23');
});
test('old clients cannot submit new stool-hook scoring throws; no ring is charged',async()=>{
 const f=await fixture();try{await f.profile();await f.command({type:'start',mode:'classic'});const rings=f.state().round.ringsLeft;const response=await f.raw({type:'throw',shot:'old-rule',input:{x:0,power:.2,experience:2,catchRule:3}});assert.equal(response.status,400);assert.equal((await response.json()).code,'rules-changed');assert.equal(f.state().round.ringsLeft,rings);assert.equal(f.state().round.pendingShot,null);}finally{f.sql.close();}
});
test('public profile is opt-in, authenticated, same origin and uses safe display data',async()=>{
 const f=await fixture();assert.equal((await handleLeaderboards(request('/api/leaderboards/profile',{},false),f.e)).status,401);assert.equal((await handleLeaderboards(request('/api/leaderboards/profile',{},true,{Origin:'https://evil.test'}),f.e)).status,403);assert.equal((await f.profile({nickname:'test',country:'ZZ',avatar:'invalid',listed:true})).status,400);assert.equal((await f.profile()).status,200);
 const board=await f.board();assert.equal(board.profile.country,'HK');assert.equal(board.entries.length,0);assert(!JSON.stringify(board).includes('private@example'));assert(!JSON.stringify(board).includes('Private Google Name'));assert.equal((await handleLeaderboards(request('/api/leaderboards?country=ZZ'),f.e)).status,400);f.sql.close();
});
test('Classic account scores are verified even when a round starts before profile creation',async()=>{
 const f=await fixture();await f.command({type:'start',mode:'classic'});await f.profile();const shot=await f.shot();await f.command({type:'settle',shot,...hit});assert.equal(f.state().scoreBook.totals.classic,2);assert.equal((await f.board()).entries.length,1);assert.equal(f.replays,1);f.sql.close();
});
test('verified points are retained privately before joining and appear immediately after opt-in',async()=>{
 const f=await fixture();try{await f.command({type:'start',mode:'classic'});const shot=await f.shot();await f.command({type:'settle',shot,...hit});let board=await f.board();assert.equal(board.profile,null);assert.equal(board.verifiedTotal,2);assert.equal(board.players,0);
 await f.profile({nickname:'Visible Panda',country:'US',avatar:'bamboo-panda',listed:true});board=await f.board();assert.equal(board.mine.score,2);assert.equal(board.profile.country,'HK');assert.equal((await f.board('total','US')).players,0);assert.equal((await f.board('total','HK')).players,1);
 }finally{f.sql.close();}
});
test('existing untracked active Classic round starts verification at its next throw without copying personal history',async()=>{
 const f=await fixture();try{const now=Date.now(),p=applyCommand(f.state(),{type:'start',mode:'classic'},'old-running',now);p.round.score=20;p.scoreBook.totals.classic=20;
 f.sql.prepare("UPDATE account_users SET progress=?,revision=? WHERE id='u1'").run(JSON.stringify(p),p.revision);const rings=p.round.ringsLeft,shot=await f.shot();await f.command({type:'settle',shot,...hit});assert.equal(f.state().round.ringsLeft,rings-1);assert.equal(f.state().round.score,22);assert.equal((await f.board()).verifiedTotal,2);
 await f.profile();assert.equal((await f.board()).mine.score,2);
 }finally{f.sql.close();}
});
test('verified Classic result overrides forged client catch; retries count once and early end keeps points',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'start',mode:'classic'});const shot=await f.shot();assert.deepEqual(f.state().round.pendingThrow.authoritative,hit);
 const cmd={type:'settle',shot,product:'jinxiu-dragon',points:8},id=crypto.randomUUID();await f.command(cmd,{id});await f.command(cmd,{id});assert.equal(f.state().round.score,2);assert.equal(f.state().scoreBook.totals.classic,2);await f.command({type:'leave',discardPending:true});assert.equal((await f.board()).mine.score,2);assert.equal(f.replays,1);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM ranking_shots').get().n,1);f.sql.close();
});
test('Classic total ties share ranks, country filter works, hidden profiles disappear',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'start',mode:'classic'});let shot=await f.shot();await f.command({type:'settle',shot,...hit});
 const now=Date.now();f.sql.prepare('INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES(?,?,?,?,?,?)').run('u2','g2','other@test.invalid','Private 2',now,now);f.sql.prepare('INSERT INTO ranking_profiles VALUES(?,?,?,?,?,?,?,?,?)').run('u2','public-2','Test Tiger','test tiger','US','fortune-pig',1,now,now);f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,created,updated) VALUES('r2','u2','classic',?,'rapier-0.21-v11','complete',?,1,2,1,?,?)").run(today(),now,now,now);
 let board=await f.board();assert.equal(board.players,2);assert.deepEqual(board.entries.map(e=>e.rank),[1,1]);board=await f.board('total','HK');assert.equal(board.players,1);assert.equal(board.entries[0].country,'HK');await f.profile({nickname:'Test Panda',country:'HK',avatar:'bamboo-panda',listed:false});assert.equal((await f.board()).players,1);assert.equal((await f.board()).mine,null);f.sql.close();
});
test('concurrent progress revision prevents leaderboard writes atomically',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'start',mode:'classic'});f.race();assert.equal((await f.raw({type:'throw',shot:'race',input:{x:0,power:.5,experience:2,catchRule:4,vendorMotion:{from:0,to:0}}})).status,409);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM ranking_shots').get().n,0);assert.equal(f.sql.prepare('SELECT throws FROM ranking_rounds').get().throws,0);f.sql.close();
});
test('daily allocation is independent; preview does not consume attempt; first accepted throw does',async()=>{
 const f=await fixture();assert.equal((await f.raw({type:'challenge-start'})).status,400);await f.profile();const before=f.state();await f.command({type:'challenge-start'});assert.equal(f.state().coins,before.coins);assert.equal(f.state().inventory,before.inventory);assert.equal(availableRings(f.state()),before.inventory);assert.equal((await f.board()).challenge.started,false);
 await f.command({type:'challenge-start',replaceRound:true});const shot=await f.shot();assert.equal((await f.board()).challenge.started,true);assert.equal((await f.raw({type:'challenge-start',replaceRound:true})).status,400);await f.command({type:'settle',shot,...hit});assert.equal(f.state().round.challenge.deadline-f.state().round.challenge.firstAt,900000);f.sql.close();
});
test('daily accepted scores are retained on early leave, no Classic score/tasks or combo',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'challenge-start'});let shot=await f.shot();await f.command({type:'settle',shot,...miss});shot=await f.shot();await f.command({type:'leave',discardPending:true});assert.equal(f.state().round.score,4);assert.equal(f.state().scoreBook.totals.classic,0);assert.equal(f.state().daily.throws,0);assert.equal(f.state().daily.rounds,0);assert.equal((await f.board()).mine,null);const daily=await f.board('daily');assert.equal(daily.mine.score,4);assert.equal(daily.mine.throws,20);assert.equal(daily.mine.hits,2);assert.equal((await f.board('weekly')).mine.throws,140);assert.equal((await f.raw({type:'challenge-start'})).status,400);f.sql.close();
});
test('twenty challenge throws complete without Classic completed-round reward; deadline rejects new throws',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'challenge-start'});for(let i=0;i<20;i++){const shot=await f.shot(miss);await f.command({type:'settle',shot,...hit});}assert.equal(f.state().round.status,'complete');assert.equal(f.state().daily.rounds,0);assert.equal(f.state().scoreBook.history.length,0);assert.equal((await f.board('daily')).mine.score,0);f.sql.close();
 const g=await fixture();await g.profile();await g.command({type:'challenge-start'});await g.shot();const progress=g.state(),day=utcDay(Date.now()-1000000);progress.round.challenge={day,firstAt:Date.now()-1000000,deadline:Date.now()-100000};g.sql.prepare('UPDATE account_users SET progress=? WHERE id=?').run(JSON.stringify(progress),'u1');assert(validProgress(progress));assert.equal((await g.raw({type:'throw',shot:'late',input:{x:0,power:.5}})).status,400);await g.command({type:'expire'});assert.equal(g.state().round.status,'expired');assert.equal(g.state().round.score,2);g.sql.close();
});
test('daily timing spans midnight but new unopened challenge expires at midnight',()=>{
 const time=Date.UTC(2026,10,29,23,59);let p=applyCommand(newProgress(time),{type:'age',value:'accepted'},'age',time);p=applyCommand(p,{type:'challenge-start'},'daily',time);p=applyCommand(p,{type:'throw',shot:'s',input:{x:0,power:.4}},'throw',time);p=applyCommand(p,{type:'settle',shot:'s',...hit},'settle',time+120000);assert.equal(p.round.score,2);assert.equal(p.round.challenge.day,'2026-11-29');assert.throws(()=>applyCommand(p,{type:'throw',shot:'late',input:{x:0,power:.4}},'late',time+900001),/expired/);
});
test('ranking markup has real empty state, countries, consent, no Google identity',async()=>{
 const f=await fixture();await f.profile();const data=await f.board();const html=LeaderboardContent(f.state(),data,'total','', '',false);assert(html.includes('The first place is waiting'));assert(html.includes('/assets/flags/hk.svg'));assert(!html.includes('Private Google Name'));assert(html.includes('Existing personal records stay'));f.sql.close();
});
test('Top 100 pagination keeps own rank beyond the page and historical weekly sums are isolated',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'start',mode:'classic'});const shot=await f.shot();await f.command({type:'settle',shot,...hit});
 const now=Date.now();
 for(let i=0;i<103;i++){
  const uid='other-'+i;
  f.sql.prepare('INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES(?,?,?,?,?,?)').run(uid,'g-'+uid,uid+'@test.invalid','Hidden',now,now);
  f.sql.prepare('INSERT INTO ranking_profiles VALUES(?,?,?,?,?,?,?,?,?)').run(uid,'public-'+i,'Test '+i,'test '+i,'US','fortune-pig',1,now,now);
  f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,created,updated) VALUES(?,?,'classic',?,'rapier-0.21-v11','complete',?,20,?,1,?,?)").run('r-'+i,uid,today(),now,200-i,now,now);
 }
 let board=await f.board();assert.equal(board.entries.length,20);assert.equal(board.players,104);assert.equal(board.mine.rank,104);assert.equal(board.more,true);assert.equal(board.leaders.length,3);assert.equal(board.leaders[0].score,200);assert.equal(board.gap,96);
 board=await(await handleLeaderboards(request('/api/leaderboards?period=total&offset=80'),f.e)).json();assert.equal(board.entries.length,20);assert.equal(board.more,false);assert.equal(board.mine.rank,104);assert.equal(board.leaders[0].score,200);assert.equal(board.leaders[2].score,198);
 const week=weekStart(now),prior=utcDay(Date.parse(week+'T00:00:00Z')-86400000);
 for(const [id,day,score] of [['d-a',week,10],['d-b',today(),7],['d-old',prior,99]]){
  // On Monday only one of today's rows is needed; a formal attempt is unique per day.
  if(id==='d-b'&&today()===week)continue;
  f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,created,updated) VALUES(?,'u1','daily',?,'rapier-0.21-v11','complete',?,20,?,1,?,?)").run(id,day,now,score,now,now);
 }
 assert.equal((await f.board('weekly')).mine.score,today()===week?10:17);f.sql.close();
});
test('disabled ranking does not break ordinary account play and challenge input ignores advantages',async()=>{
 const f=await fixture();f.e.RANKING_READY='0';await f.command({type:'start',mode:'classic'});const shot=await f.shot();await f.command({type:'settle',shot,...hit});assert.equal(f.replays,0);assert.equal(f.state().round.score,2);assert.equal((await f.raw({type:'challenge-start',replaceRound:true})).status,400);f.sql.close();
 const time=Date.now();let p=applyCommand(newProgress(time),{type:'age',value:'accepted'},'age',time);p=applyCommand(p,{type:'challenge-start'},'daily',time);p=applyCommand(p,{type:'throw',shot:'fair',input:{x:.1,power:.3,ringScale:3,vendorMotion:{from:.42,to:-.42}}},'throw',time);assert.deepEqual(p.round.pendingThrow.vendorMotion,{from:0,to:0});assert.equal(p.round.pendingThrow.ringScale,undefined);assert.equal(p.round.pendingThrow.experience,2);assert.equal(p.round.pendingThrow.catchRule,4);
});

test('podium displays real leading players, keeps shared ranks and labels vacant places',()=>{
 const first={player:'a',nickname:'Test <Panda>',country:'CN',avatar:'bamboo-panda',score:123,hits:5,throws:20,hardHits:1,rank:1,state:'complete'};
 const second={...first,player:'b',nickname:'Test Tiger',country:'US',score:123};
 const html=RankingPodium([first,second],'a');assert.equal((html.match(/class="podium-card/g)||[]).length,3);assert.equal((html.match(/RANK #1/g)||[]).length,2);assert(!html.includes('RANK #2'));assert(html.includes('Open place'));assert(html.includes('Test &lt;Panda&gt;'));assert(html.includes('/assets/flags/cn.svg'));assert(html.includes('podium-you'));
 const empty=RankingPodium([]);assert.equal((empty.match(/No score yet/g)||[]).length,3);assert(!empty.includes('podium-score'));assert(!empty.includes('podium-you'));
});


test('ranked replay uses the saved layout and rejects stale or tampered layouts before spending a ring',async()=>{
 const f=await fixture();await f.profile();await f.command({type:'refresh-booth'});const seed=f.state().boothSeed;
 await f.command({type:'start',mode:'classic'});let seen;
 for(const boothSeed of [undefined,999]){const denied=await f.raw({type:'throw',shot:'tampered',input:{x:0,power:.5,experience:2,catchRule:4,boothSeed}});assert.equal(denied.status,400);assert.equal(f.state().round.throws,0);}
 const response=await handleAuth(request('/api/account/command',{command:{type:'throw',shot:'layout-check',input:{x:0,power:.5,experience:2,catchRule:4,boothSeed:seed,vendorMotion:{from:0,to:0}}},id:'layout-throw',revision:f.state().revision}),f.e,{replay:async(_assets,input)=>{seen=input.boothSeed;return miss;}});
 assert.equal(response.status,200);assert.equal(seen,seed);assert.equal(f.state().round.pendingThrow.boothSeed,seed);
 await f.command({type:'settle',shot:'layout-check',...miss});await f.command({type:'leave'});await f.command({type:'challenge-start'});
 assert.equal(f.state().round.boothSeed,undefined);assert.equal((await f.raw({type:'refresh-booth'})).status,400);f.sql.close();
});
