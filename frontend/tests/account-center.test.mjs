import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {membership} from '../.compiled/server/membership.js';
import {handleAuth,hash} from '../.compiled/server/auth.js';
import {handleAccountCenter} from '../.compiled/server/account-center.js';
import {handleLeaderboards} from '../.compiled/server/leaderboards.js';
import {newProgress,applyCommand,utcDay} from '../.compiled/model.js';
import {AccountContent,AccountProfileForm,CoinActivityContent} from '../.compiled/account-page.js';
import {loginReturnPath} from '../.compiled/auth-navigation.js';
const token='c'.repeat(64),origin='https://folkplay.org';
const request=(path,data,auth=true)=>Object.assign(new Request(origin+path,{method:data===undefined?'GET':'POST',headers:{...(auth?{Cookie:'__Host-folkplay_session='+token}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json','X-FolkPlay-Request':'1'})},...(data===undefined?{}:{body:JSON.stringify(data)})}),{cf:{country:'HK'}});
async function fixture(){
 const sql=new DatabaseSync(':memory:');for(const file of ['auth-schema.sql','billing-schema.sql','ranking-schema.sql','account-center-schema.sql'])sql.exec(readFileSync(new URL('../worker/'+file,import.meta.url),'utf8'));
 function prepare(query,args=[]){return {bind(...values){return prepare(query,values);},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}
 let race=false;const env={ACCOUNT_CENTER_READY:'1',RANKING_READY:'1',BILLING_READY:'1',AUTH_DB:{prepare,async batch(statements){if(race){race=false;const p=JSON.parse(sql.prepare("SELECT progress FROM account_users WHERE id='one'").get().progress);p.revision++;sql.prepare("UPDATE account_users SET revision=?,progress=? WHERE id='one'").run(p.revision,JSON.stringify(p));}sql.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}}};
 const now=Date.now(),progress=applyCommand(newProgress(now),{type:'age',value:'accepted'},'adult',now);
 for(const id of ['one','two'])sql.prepare('INSERT INTO account_users VALUES(?,?,?,?,?,?,?,?)').run(id,id+'-google',id+'@private.test',id==='one'?'Private Google Name':'Other private name',JSON.stringify(progress),progress.revision,now,now);
 sql.prepare('INSERT INTO account_sessions VALUES(?,?,?)').run(await hash(token),'one',now+86400000);
 const state=()=>JSON.parse(sql.prepare("SELECT progress FROM account_users WHERE id='one'").get().progress);
 const raw=async(command,id=crypto.randomUUID(),revision=state().revision)=>handleAuth(request('/api/account/command',{command,id,revision}),env);
 const command=async(command,id)=>{const res=await raw(command,id);assert.equal(res.status,200,JSON.stringify(await res.clone().json()));return (await res.json()).progress;};
 const dashboard=async()=>(await (await handleAccountCenter(request('/api/account/dashboard'),env)).json());
 return {sql,env,state,raw,command,dashboard,race(){race=true;}};
}
test('verified account total includes private Classic catches and excludes other users, challenges and unverified history',async()=>{
 const f=await fixture(),now=Date.now();
 for(const [id,user,kind,state,score] of [['own','one','classic','complete',2],['hidden','one','classic','abandoned',3],['old','one','classic','unverified',100],['daily','one','daily','complete',80],['other','two','classic','complete',90]])f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,hard_hits,created,updated) VALUES(?,?,?,?, 'rapier-0.21-v11',?,?,20,?,1,0,?,?)").run(id,user,kind,utcDay(now),state,now,score,now,now);
 const data=await f.dashboard();assert.equal(data.profile,null);assert.equal(data.ranks.total,null);assert.equal(data.verifiedClassicPoints,5);assert.equal(data.progress.scoreBook.totals.classic,0);f.sql.close();
});
test('private dashboard requires a session, is no-store and never selects another account from input',async()=>{
 const f=await fixture();const denied=await handleAccountCenter(request('/api/account/dashboard',undefined,false),f.env);assert.equal(denied.status,401);assert.match(denied.headers.get('Cache-Control'),/private, no-store/);assert.match(denied.headers.get('X-Robots-Tag'),/noindex/);
 const res=await handleAccountCenter(request('/api/account/dashboard?user=two'),f.env),data=await res.json();assert.equal(res.status,200);assert.equal(data.user.id,'one');assert.equal(data.user.emailMasked,'o***@private.test');assert(!JSON.stringify(data).includes('two@private.test'));assert(!JSON.stringify(data).includes('one@private.test'));assert.equal((await handleAccountCenter(request('/api/account/dashboard',{}),f.env)).status,405);f.sql.close();
});
test('empty account uses actual saved resources and has no invented scores, profile or purchases',async()=>{
 const f=await fixture(),data=await f.dashboard();assert.equal(data.progress.coins,100);assert.equal(data.profile,null);assert.deepEqual(data.ranks,{total:null,daily:null,weekly:null});assert.deepEqual(data.activity,[]);assert.deepEqual(data.challenges,[]);assert(data.updatedAt>0);
 const html=AccountContent(data.progress,{data,billing:{enabled:false,membership:{active:false,until:0},orders:[]},loading:false,authenticated:true,message:'',tab:'classic',allScores:false,billingMessage:'',billingChecking:false,billingBusy:false});assert(html.includes('No orders yet'));assert(html.includes('No')||html.includes('Your next game'));assert(html.includes('Purchases not open'));assert(!html.includes('DESIGN PREVIEW'));assert(!html.includes('1,840'));assert(!html.includes('Inventory'));assert(html.includes('100 extra with Plus'));f.sql.close();
});
test('coin ledger records acknowledged changes exactly once and excludes ring-only actions',async()=>{
 const f=await fixture();await f.command({type:'login'},'check-in');await f.command({type:'login'},'check-in');await f.command({type:'exchange',pack:'rings-20'},'exchange');await f.command({type:'start',mode:'classic'},'start');
 const data=await f.dashboard();assert.equal(data.progress.coins,130);assert.equal(data.activity.length,2);assert.equal(data.activity.find(r=>r.kind==='daily-login').delta,50);assert.equal(data.activity.find(r=>r.kind==='ring-exchange').balance,130);assert.equal(data.activity.find(r=>r.kind==='ring-exchange').delta,-20);assert(!data.activity.some(r=>r.id==='start'));f.sql.close();
});
test('coin activity and save roll back together on conflict; original retry cannot duplicate reward',async()=>{
 const f=await fixture();f.race();const res=await f.raw({type:'login'},'conflict');assert.equal(res.status,409);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM coin_activity').get().n,0);assert.equal(f.state().coins,100);await f.command({type:'login'},'conflict');await f.command({type:'login'},'conflict');assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM coin_activity').get().n,1);assert.equal(f.state().coins,150);f.sql.close();
});
test('account rank summaries match public rankings and respect hidden profiles',async()=>{
 const f=await fixture(),now=Date.now();
 await handleLeaderboards(request('/api/leaderboards/profile',{nickname:'Night Panda',country:'HK',avatar:'bamboo-panda',listed:true}),f.env);
 for(const kind of ['classic','daily'])f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,hard_hits,created,updated) VALUES(?,'one',?,?,'rapier-0.21-v11','complete',?,20,42,8,1,?,?)").run('one-'+kind,kind,utcDay(now),now,now,now);
 f.sql.prepare("INSERT INTO ranking_profiles VALUES('two','two-public','Other Panda','other panda','US','fortune-pig',1,?,?)").run(now,now);
 f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,created,updated) VALUES('other','two','classic',?,'rapier-0.21-v11','complete',?,20,100,8,?,?)").run(utcDay(now),now,now,now);
 const data=await f.dashboard();assert.equal(data.ranks.total.rank,2);assert.equal(data.ranks.daily.rank,1);assert.equal(data.ranks.weekly.rank,1);assert.equal(data.challenges.length,1);assert.equal(data.profile.country,'HK');
 for(const period of ['total','daily','weekly']){const board=await(await handleLeaderboards(request('/api/leaderboards?period='+period),f.env)).json();assert.deepEqual(data.ranks[period],board.mine);}
 f.sql.prepare("UPDATE ranking_profiles SET listed=0 WHERE user_id='one'").run();assert.deepEqual((await f.dashboard()).ranks,{total:null,daily:null,weekly:null});f.sql.close();
});
test('coin purchases are owner-scoped credits without inventing historical balances',async()=>{
 const f=await fixture(),now=Date.now();for(const uid of ['one','two']){f.sql.prepare("INSERT INTO billing_orders(id,user_id,product,status,currency,cents,coins,created,updated) VALUES(?,?,'coins-300','paid','usd',199,300,?,?)").run(uid+'-order',uid,now,now);f.sql.prepare('INSERT INTO billing_grants VALUES(?,?,?,?,?)').run(uid+'-order',uid,300,300,now);}
 const data=await f.dashboard();assert.equal(data.activity.length,1);assert.equal(data.activity[0].id,'one-order');assert.equal(data.activity[0].delta,300);assert.equal(data.activity[0].balance,null);assert(CoinActivityContent(data.activity).includes('refund details are in Orders'));f.sql.close();
});
test('legacy score history stays personal; corrupt save is recoverable instead of replaced by zeros',async()=>{
 const f=await fixture();const p=f.state();p.scoreBook={totals:{classic:999,clear:0,magic:0,shower:0},history:[]};f.sql.prepare("UPDATE account_users SET progress=? WHERE id='one'").run(JSON.stringify(p));assert.equal((await f.dashboard()).progress.scoreBook.totals.classic,999);assert.equal((await f.dashboard()).ranks.total,null);
 f.sql.prepare("UPDATE account_users SET progress='{}' WHERE id='one'").run();assert.equal((await handleAccountCenter(request('/api/account/dashboard'),f.env)).status,409);f.sql.close();
});
test('profile editor is opt-in and account is an allowed in-place OAuth return destination',()=>{
 const html=AccountProfileForm(null);assert(html.includes('name="listed"'));assert(!html.includes('name="listed" checked'));assert(html.includes('Not specified'));assert.equal(loginReturnPath('/account/#membership'),'/account/#membership');
});
test('paid test account displays active benefits and enables every avatar frame',async()=>{
 const f=await fixture(),until=Date.now()+30*86400000;f.sql.prepare("INSERT INTO billing_subscriptions VALUES('paid-test','one',?,0,0,?)").run(until,Date.now());
 await f.command({type:'avatar-frame',frame:'jade'},'choose-paid-frame');const data=await f.dashboard();assert.equal(data.progress.avatarFrame,'jade');
 const html=AccountContent(data.progress,{data,billing:{mode:'test',enabled:true,user:true,membership:{active:true,until,cancelAtPeriodEnd:false},orders:[{id:'paid-test-order',product:'vip-monthly',status:'paid',created:Date.now(),cents:499,currency:'usd'}]},loading:false,authenticated:true,message:'',tab:'classic',allScores:false,billingMessage:'',billingChecking:false,billingBusy:false});
 assert.match(html,/Test account/);assert.match(html,/Active/);assert.match(html,/Claim daily coins/);assert.match(html,/Billing &amp; renewal|Billing & renewal/);assert.match(html,/data-action="avatar-frame:jade" aria-pressed="true"/);assert.doesNotMatch(html,/data-action="avatar-frame:[^"]+"[^>]* disabled/);assert.match(html,/paid-test-order|paid/);f.sql.close();
});


test('member refresh quota and avatar choice are server-authoritative, idempotent and transaction guarded',async()=>{
 const f=await fixture();
 assert.equal((await f.raw({type:'avatar-frame',frame:'jade',member:true})).status,400);
 const denied=await f.raw({type:'refresh-booth',expectedCost:0,member:true});assert.equal(denied.status,400);assert.equal(f.state().coins,100);
 const until=Date.now()+86400000;f.sql.prepare("INSERT INTO billing_subscriptions VALUES('perk-sub','one',?,0,0,?)").run(until,Date.now());
 for(let i=0;i<3;i++)await f.command({type:'refresh-booth',expectedCost:0},'free-refresh-'+i);
 assert.equal(f.state().daily.freeRefreshesUsed,3);assert.equal(f.state().coins,100);
 await f.command({type:'refresh-booth',expectedCost:0},'free-refresh-2');assert.equal(f.state().coins,100);
 assert.equal((await f.raw({type:'refresh-booth',expectedCost:0})).status,400);
 const paid=await f.command({type:'refresh-booth',expectedCost:10});assert.equal(paid.coins,90);
 await f.command({type:'avatar-frame',frame:'jade'});assert.equal((await f.dashboard()).progress.avatarFrame,'jade');
 f.race();assert.equal((await f.raw({type:'refresh-booth',expectedCost:10})).status,409);assert.equal(f.state().coins,90);
 f.sql.prepare("UPDATE billing_subscriptions SET revoked=1 WHERE user_id='one'").run();
 assert.equal((await f.raw({type:'avatar-frame',frame:'neon'})).status,400);assert.equal(f.state().avatarFrame,'jade');
 f.sql.close();
});

test('equipped frame is shared by account, total and daily podium, and stops displaying at expiry',async()=>{
 const f=await fixture(),now=Date.now(),p=f.state();p.vipUntil=now+86400000;p.avatarFrame='sakura';
 f.sql.prepare("UPDATE account_users SET progress=? WHERE id='one'").run(JSON.stringify(p));
 await handleLeaderboards(request('/api/leaderboards/profile',{nickname:'Framed Panda',country:'US',avatar:'bamboo-panda',listed:true}),f.env);
 for(const kind of ['classic','daily'])f.sql.prepare("INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,state,first_at,throws,score,hits,created,updated) VALUES(?,'one',?,?,'rapier-0.21-v11','complete',?,20,12,3,?,?)").run('frame-'+kind,kind,utcDay(now),now,now,now);
 assert.equal((await f.dashboard()).profile.frame,'sakura');
 for(const period of ['total','daily']){const data=await (await handleLeaderboards(request('/api/leaderboards?period='+period),f.env)).json();assert.equal(data.entries[0].frame,'sakura');assert.equal(data.leaders[0].frame,'sakura');}
 p.vipUntil=now-1;f.sql.prepare("UPDATE account_users SET progress=? WHERE id='one'").run(JSON.stringify(p));
 const board=await (await handleLeaderboards(request('/api/leaderboards'),f.env)).json();assert.equal(board.entries[0].frame,'none');assert.equal((await f.dashboard()).profile.frame,'none');assert.equal(f.state().avatarFrame,'sakura');f.sql.close();
});


test('live account distinguishes isolated test benefits and links directly to the test membership',async()=>{
 const f=await fixture(),data=await f.dashboard();
 const view={data,billing:{mode:'disabled',enabled:false,user:true,membership:{active:false,until:0,cancelAtPeriodEnd:false},orders:[],testCheckoutUrl:'https://folkplay-payment-sandbox.example.workers.dev/pricing/'},loading:false,authenticated:true,message:'',tab:'classic',allScores:false,billingMessage:'',billingChecking:false,billingBusy:false};
 const html=AccountContent(data.progress,view);assert.match(html,/Live account · Test purchases do not activate membership here/);assert.match(html,/Looking for your test membership/);assert.match(html,/https:\/\/folkplay-payment-sandbox.example.workers.dev\/account\/#membership/);assert.match(html,/Use the same browser and device/);assert.match(html,/disabled title="Active Plus membership required in this account"/);
 view.billing.testCheckoutUrl='javascript:alert(1)';const unsafe=AccountContent(data.progress,view);assert.doesNotMatch(unsafe,/href="javascript:/);assert.doesNotMatch(unsafe,/Open test account/);f.sql.close();
});


test('operator test grant enables the current account and only tops up the remaining daily bonus',async()=>{
 const f=await fixture();await f.command({type:'login'},'free-first');assert.equal(f.state().coins,150);
 const until=Date.now()+86400000;f.sql.prepare("INSERT INTO account_membership_grants VALUES('test-access','one','verified-test-subscription','hashed-test-reference',?,0,?)").run(until,Date.now());
 const plan=await membership(f.env,'one');assert.equal(plan.active,true);assert.equal(plan.source,'test-grant');assert.equal((await membership(f.env,'two')).active,false);
 await f.command({type:'login'},'member-top-up');assert.equal(f.state().coins,250);assert.equal((await f.raw({type:'login'},'retry-top-up')).status,400);assert.equal(f.state().coins,250);assert.equal((await membership(f.env,'one',until+1)).active,false);
 await f.command({type:'avatar-frame',frame:'jade'},'grant-frame');await f.command({type:'refresh-booth',expectedCost:0},'grant-refresh');assert.equal(f.state().coins,250);assert.equal(f.state().avatarFrame,'jade');
 const data=await f.dashboard(),html=AccountContent(data.progress,{data,billing:{mode:'disabled',enabled:false,user:true,membership:plan,orders:[],testCheckoutUrl:'https://test.example.workers.dev/pricing/'},loading:false,authenticated:true,message:'',tab:'classic',allScores:false,billingMessage:'',billingChecking:false,billingBusy:false});
 assert.match(html,/Active · Test membership/);assert.doesNotMatch(html,/Looking for your test membership|View test membership/);assert.doesNotMatch(html,/data-action="avatar-frame:[^"]+"[^>]* disabled/);assert.match(html,/All Plus benefits are active on this account/);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM billing_orders').get().n,0);
 f.sql.prepare("UPDATE account_membership_grants SET revoked=1").run();assert.equal((await membership(f.env,'one')).active,false);assert.equal((await f.raw({type:'avatar-frame',frame:'moon'})).status,400);f.sql.close();
});


test('server keeps login and increasing check-in independent, authenticates the Plus extra and records separate ledger entries',async()=>{
 const f=await fixture();await f.command({type:'login'},'separate-login');assert.equal(f.state().coins,150);assert.equal(f.state().checkin,undefined);
 await f.command({type:'check-in'},'separate-checkin');assert.equal(f.state().coins,155);assert.equal(f.state().checkin.days,1);
 const until=Date.now()+86400000;f.sql.prepare("INSERT INTO account_membership_grants VALUES('sign-in-test','one','verified-test-subscription','sign-in-test-reference',?,0,?)").run(until,Date.now());
 await f.command({type:'check-in'},'plus-checkin-difference');assert.equal(f.state().coins,165);assert.equal(f.state().checkin.bonusGranted,15);assert.equal((await f.raw({type:'check-in'})).status,400);
 await f.command({type:'login'},'plus-login-difference');assert.equal(f.state().coins,265);assert.equal((await f.raw({type:'login'})).status,400);
 const data=await f.dashboard();assert.equal(data.activity.filter(x=>x.kind==='progressive-check-in').reduce((sum,x)=>sum+x.delta,0),15);assert.equal(data.activity.filter(x=>x.kind==='daily-login').reduce((sum,x)=>sum+x.delta,0),150);
 f.sql.prepare("UPDATE account_membership_grants SET revoked=1").run();assert.equal((await f.raw({type:'check-in',member:true})).status,400);f.sql.close();
});
