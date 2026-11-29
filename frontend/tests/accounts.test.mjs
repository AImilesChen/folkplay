import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {SignJWT,generateKeyPair,exportJWK,createLocalJWKSet} from 'jose';
import {handleAuth,hash,verifyGoogle,cleanAuth} from '../.compiled/server/auth.js';
import {newProgress,applyCommand} from '../.compiled/model.js';
import {ProgressStore,RemoteProgressError} from '../.compiled/store.js';
const origin='https://folkplay.org';
function env(){const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../worker/auth-schema.sql',import.meta.url),'utf8'));return {sql,GOOGLE_CLIENT_ID:'unit-client',GOOGLE_CLIENT_SECRET:'unit-secret',AUTH_DB:{prepare(query){return {bind(...args){return {async first(){return sql.prepare(query).get(...args)||null;},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}};}}};}
function req(path,{token,body,headers={},method}={}){return new Request(origin+path,{method:method||(body===undefined?'GET':'POST'),headers:{...(token?{Cookie:'__Host-folkplay_session='+token}:{}),...(body===undefined?{}:{Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});}
async function user(e,id='user-a'){const token='a'.repeat(63)+(id==='user-a'?'1':'2'),now=Date.now();e.sql.prepare('INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES(?,?,?,?,?,?)').run(id,'google-'+id,id+'@example.test','Test Player',now,now);e.sql.prepare('INSERT INTO account_sessions VALUES(?,?,?)').run(await hash(token),id,now+86400000);return token;}
async function imported(e,token){let progress=applyCommand(newProgress(),{type:'age',value:'accepted'},'age',Date.now());progress.coins=80;progress.inventory=20;const response=await handleAuth(req('/api/account/import',{token,body:{progress}}),e);assert.equal(response.status,200);return (await response.json()).progress;}
test('OAuth start binds state to the browser, includes PKCE/nonce and uses the exact callback',async()=>{
 const e=env(),response=await handleAuth(req('/api/auth/google/start'),e);assert.equal(response.status,302);
 const target=new URL(response.headers.get('Location'));assert.equal(target.origin,'https://accounts.google.com');assert.equal(target.searchParams.get('redirect_uri'),origin+'/api/auth/google/callback');assert.equal(target.searchParams.get('scope'),'openid email profile');
 const state=target.searchParams.get('state'),attempt=e.sql.prepare('SELECT * FROM oauth_attempts').get();assert.equal(attempt.state_hash,await hash(state));assert.equal(target.searchParams.get('nonce'),attempt.nonce);assert.equal(target.searchParams.get('code_challenge_method'),'S256');assert(target.searchParams.get('code_challenge'));
 assert.match(response.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax; Max-Age=600; Secure/);assert(!target.search.includes('unit-secret'));e.sql.close();
});
test('callback verifies identity, consumes state once and stores only a hashed session token',async()=>{
 const e=env(),start=await handleAuth(req('/api/auth/google/start'),e),state=new URL(start.headers.get('Location')).searchParams.get('state');let verified=0;
 const callback=()=>req('/api/auth/google/callback?state='+state+'&code=unit-code',{headers:{Cookie:'__Host-folkplay_oauth='+state}});
 const deps={fetch:async(_url,options)=>{assert(new URLSearchParams(options.body).get('code_verifier'));return Response.json({id_token:'unit-token'});},verify:async()=>{verified++;return {sub:'google-user',email:'player@example.test',name:'Player'};}};
 const response=await handleAuth(callback(),e,deps);assert.equal(response.headers.get('Location'),origin+'/?auth=signed-in');const cookies=response.headers.getSetCookie();const session=cookies.find(c=>c.startsWith('__Host-folkplay_session=')).split(';')[0].split('=')[1];assert.equal(e.sql.prepare('SELECT token_hash FROM account_sessions').get().token_hash,await hash(session));
 const info=await (await handleAuth(req('/api/auth/session',{token:session}),e)).json();assert.equal(info.user.email,'player@example.test');assert.equal(info.progress,null);assert.equal((await handleAuth(callback(),e,deps)).headers.get('Location'),origin+'/?auth=expired');assert.equal(verified,1);e.sql.close();
});
test('OAuth credentials strip pasted whitespace consistently across redirect, token exchange and audience validation',async()=>{
 const e=env();e.GOOGLE_CLIENT_ID='  unit-client\r\n';e.GOOGLE_CLIENT_SECRET='\tunit-secret\n';
 const start=await handleAuth(req('/api/auth/google/start'),e),target=new URL(start.headers.get('Location')),state=target.searchParams.get('state');assert.equal(target.searchParams.get('client_id'),'unit-client');
 const response=await handleAuth(req('/api/auth/google/callback?state='+state+'&code=unit-code',{headers:{Cookie:'__Host-folkplay_oauth='+state}}),e,{fetch:async(_url,options)=>{const sent=new URLSearchParams(options.body);assert.equal(sent.get('client_id'),'unit-client');assert.equal(sent.get('client_secret'),'unit-secret');return Response.json({id_token:'unit-token'});},verify:async(_token,audience)=>{assert.equal(audience,'unit-client');return {sub:'google-whitespace-user',email:'player@example.test',name:'Player'};}});
 assert.equal(response.headers.get('Location'),origin+'/?auth=signed-in');e.sql.close();
 for(const field of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET']){const missing=env();missing[field]=' \r\n\t';assert.equal((await handleAuth(req('/api/auth/google/start'),missing)).status,503);assert.equal(missing.sql.prepare('SELECT COUNT(*) n FROM oauth_attempts').get().n,0);missing.sql.close();}
});

test('callback diagnostics identify the failing stage without logging credentials, tokens or provider descriptions',async()=>{
 const e=env(),warnings=[],previous=console.warn;console.warn=value=>warnings.push(JSON.parse(value));
 try{
  const attempt=async(deps)=>{const start=await handleAuth(req('/api/auth/google/start'),e),state=new URL(start.headers.get('Location')).searchParams.get('state');return handleAuth(req('/api/auth/google/callback?state='+state+'&code=private-code',{headers:{Cookie:'__Host-folkplay_oauth='+state}}),e,deps);};
  const rejected=await attempt({fetch:async()=>Response.json({error:'invalid_client',error_description:'private-provider-description'},{status:401})});assert.equal(rejected.headers.get('Location'),origin+'/?auth=failed');assert.deepEqual(warnings.pop(),{event:'oauth_callback_failed',stage:'token_exchange',reason:'invalid_client'});
  await attempt({fetch:async()=>Response.json({id_token:'private-token'}),verify:async()=>{throw new Error('private-sensitive-error');}});assert.deepEqual(warnings.pop(),{event:'oauth_callback_failed',stage:'identity_verification',reason:'unexpected'});
  assert.equal(e.sql.prepare('SELECT COUNT(*) n FROM account_users').get().n,0);
 }finally{console.warn=previous;e.sql.close();}
});

test('wrong-browser state, cancellation and expired state never create an account',async()=>{
 const e=env(),start=await handleAuth(req('/api/auth/google/start'),e),state=new URL(start.headers.get('Location')).searchParams.get('state');
 assert.equal((await handleAuth(req('/api/auth/google/callback?state='+state+'&code=unit'),e)).headers.get('Location'),origin+'/?auth=invalid');
 assert.equal((await handleAuth(req('/api/auth/google/callback?state='+state+'&error=access_denied',{headers:{Cookie:'__Host-folkplay_oauth='+state}}),e)).headers.get('Location'),origin+'/?auth=cancelled');
 assert.equal(e.sql.prepare('SELECT COUNT(*) n FROM account_users').get().n,0);e.sql.close();
});
test('Google JWT validation rejects wrong audience, issuer, nonce, expiry and unverified email',async()=>{
 const {privateKey,publicKey}=await generateKeyPair('RS256'),jwk=await exportJWK(publicKey);jwk.kid='unit';const keys=createLocalJWKSet({keys:[jwk]});
 const make=(changes={},aud='unit-client',issuer='https://accounts.google.com',expiry='5m')=>new SignJWT({nonce:'unit-nonce',email:'player@example.test',email_verified:true,...changes}).setProtectedHeader({alg:'RS256',kid:'unit'}).setSubject('google-user').setAudience(aud).setIssuer(issuer).setIssuedAt().setExpirationTime(expiry).sign(privateKey);
 assert.equal((await verifyGoogle(await make(),'unit-client','unit-nonce',keys)).sub,'google-user');
 for(const token of [await make({},'other-client'),await make({},'unit-client','https://other.example'),await make({nonce:'wrong'}),await make({email_verified:false}),await make({},'unit-client','https://accounts.google.com','-1m')])await assert.rejects(()=>verifyGoogle(token,'unit-client','unit-nonce',keys));
});
test('guest import is once only and another device cannot add a second balance',async()=>{
 const e=env(),token=await user(e),progress=await imported(e,token);assert.equal(progress.coins,80);assert.equal(progress.inventory,20);
 const second={...progress,coins:999};const response=await (await handleAuth(req('/api/account/import',{token,body:{progress:second}}),e)).json();assert.equal(response.imported,false);assert.equal(response.progress.coins,80);assert.equal(response.progress.inventory,20);e.sql.close();
});
test('commands use server rules, reject stale revisions and replay a reward only once',async()=>{
 const e=env(),token=await user(e),progress=await imported(e,token),command={type:'login'},input={command,id:'daily-login',revision:progress.revision};
 const a=await handleAuth(req('/api/account/command',{token,body:input}),e);assert.equal(a.status,200);const saved=(await a.json()).progress;assert.equal(saved.coins,130);
 const replay=await (await handleAuth(req('/api/account/command',{token,body:input}),e)).json();assert.equal(replay.progress.coins,130);
 const stale=await handleAuth(req('/api/account/command',{token,body:{command:{type:'exchange',pack:'rings-20'},id:'stale',revision:progress.revision}}),e);assert.equal(stale.status,409);assert.equal((await stale.json()).progress.coins,130);
 const duplicate=await handleAuth(req('/api/account/command',{token,body:{command,id:'another-login',revision:saved.revision}}),e);assert.equal(duplicate.status,400);
 const forged=await handleAuth(req('/api/account/command',{token,body:{command:{type:'preview-credit'},id:'test-credit',revision:saved.revision}}),e);assert.equal(forged.status,400);e.sql.close();
});
test('sessions isolate accounts and reject unauthenticated, expired and cross-site mutations',async()=>{
 const e=env(),a=await user(e),b=await user(e,'user-b');await imported(e,a);assert.equal((await (await handleAuth(req('/api/auth/session',{token:b}),e)).json()).progress,null);
 assert.equal((await handleAuth(req('/api/account/import',{body:{progress:newProgress()}}),e)).status,401);
 assert.equal((await handleAuth(req('/api/auth/logout',{token:a,body:{},headers:{Origin:'https://other.example'}}),e)).status,403);
 assert.equal((await handleAuth(req('/api/auth/logout',{token:a,body:{}}),e)).status,200);assert.equal((await (await handleAuth(req('/api/auth/session',{token:a}),e)).json()).user,null);
 e.sql.exec('UPDATE account_sessions SET expires=0');await cleanAuth(e);assert.equal(e.sql.prepare('SELECT COUNT(*) n FROM account_sessions').get().n,0);e.sql.close();
});
test('real throw checkpoint receipt IDs survive server persistence and resume without another ring',async()=>{
 const e=env(),token=await user(e);let progress=await imported(e,token);
 const act=async(command,id)=>{const response=await handleAuth(req('/api/account/command',{token,body:{command,id,revision:progress.revision}}),e);const result=await response.json();assert.equal(response.status,200,result.error);progress=result.progress;};
 await act({type:'start',mode:'classic'},'round-start');await act({type:'throw',shot:'original-shot',input:{x:0,power:.5}},'throw-start');
 assert.equal(progress.round.ringsLeft,19);
 await act({type:'checkpoint',shot:'original-shot',step:60},'original-shot:checkpoint:60');
 await act({type:'checkpoint',shot:'original-shot',step:120},'original-shot:checkpoint:120');
 const reload=await (await handleAuth(req('/api/auth/session',{token}),e)).json();assert.equal(reload.progress.round.pendingThrow.step,120);assert.equal(reload.progress.round.ringsLeft,19);
 await act({type:'settle',shot:'original-shot',product:null,points:0},'settle-original');assert.equal(progress.round.pendingShot,null);assert.equal(progress.round.ringsLeft,19);e.sql.close();
});
test('cloud write acknowledgement loss is recovered without granting the action twice',async()=>{
 let local=null,cloud=applyCommand(newProgress(),{type:'age',value:'accepted'},'age',Date.now()),writes=0;
 const store=new ProgressStore({read:()=>local,write:v=>{local=v;}});
 store.attachRemote({read:async()=>cloud,commit:async(cmd,id)=>{cloud=applyCommand(cloud,cmd,id,Date.now());writes++;throw new Error('Connection lost after commit');}},cloud);
 await assert.rejects(()=>store.commit({type:'login'},'cloud-login'),/unknown/);assert.equal(store.status,'unknown');assert(store.pending);await store.queryRemote();assert.equal(store.state.coins,150);assert.equal(store.pending,null);assert.equal(writes,1);
 assert.throws(()=>store.replaceFixture(newProgress()),/Cloud/);
});
test('an ambiguous database acknowledgement returns an unknown result rather than inviting a new charge',async()=>{
 const e=env(),token=await user(e),progress=await imported(e,token),original=e.AUTH_DB.prepare;
 e.AUTH_DB.prepare=query=>{const statement=original(query);if(!query.startsWith('UPDATE account_users SET progress=?,revision=?,updated=? WHERE id=? AND revision=?'))return statement;return {bind(...args){const bound=statement.bind(...args);return {async run(){await bound.run();throw new Error('Connection lost after database commit');}};}};};
 const response=await handleAuth(req('/api/account/command',{token,body:{command:{type:'exchange',pack:'rings-20'},id:'ambiguous-exchange',revision:progress.revision}}),e);
 assert.equal(response.status,503);assert.equal((await response.json()).code,'unknown');
 e.AUTH_DB.prepare=original;const saved=await (await handleAuth(req('/api/auth/session',{token}),e)).json();assert.equal(saved.progress.coins,60);assert.equal(saved.progress.inventory,40);assert(saved.progress.receipts.some(r=>r.id==='ambiguous-exchange'));e.sql.close();
});
test('a cloud conflict loads the latest record; local mirror failure cannot undo a cloud acknowledgement',async()=>{
 let cloud=applyCommand(newProgress(),{type:'age',value:'accepted'},'age',Date.now());const store=new ProgressStore({read:()=>null,write:()=>{throw new Error('Storage full');}});
 store.attachRemote({read:async()=>cloud,commit:async()=>{cloud=applyCommand(cloud,{type:'login'},'other-device',Date.now());throw new RemoteProgressError('conflict','Changed',cloud);}},cloud);
 await assert.rejects(()=>store.commit({type:'login'},'stale'),/Changed/);assert.equal(store.state.coins,150);assert.equal(store.pending,null);
 store.attachRemote({read:async()=>cloud,commit:async(cmd,id)=>{cloud=applyCommand(cloud,cmd,id,Date.now());return cloud;}},cloud);
 await store.commit({type:'exchange',pack:'rings-20'},'exchange');assert.equal(store.state.coins,130);assert.equal(store.state.inventory,20);assert.equal(store.pending,null);
});

const loginDeps={fetch:async()=>Response.json({id_token:'private-test-token'}),verify:async()=>({sub:'google-flow-test',email:'private@example.test',name:'Test'})};
const browserCookies=response=>response.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
test('redirect fallback returns to every originating public page and section on success or cancellation',async()=>{
 for(const returnTo of ['/how-to-play/#scoring','/pricing/?order=buy-example#coin-packs','/collection/','/terms'])for(const status of ['signed-in','cancelled']){
  const e=env(),start=await handleAuth(req('/api/auth/google/start?'+new URLSearchParams({returnTo})),e),state=new URL(start.headers.get('Location')).searchParams.get('state');
  const result=await handleAuth(req('/api/auth/google/callback?'+new URLSearchParams({state,...(status==='signed-in'?{code:'test-code'}:{error:'access_denied'})}),{headers:{Cookie:browserCookies(start)}}),e,loginDeps);
  const target=new URL(returnTo,origin);target.searchParams.set('auth',status);assert.equal(result.status,302);assert.equal(result.headers.get('Location'),target.href);assert(result.headers.getSetCookie().some(c=>c.startsWith('__Host-folkplay_oauth_context=')&&c.includes('Max-Age=0')));e.sql.close();
 }
});
test('popup callback sets a private session and returns a minimal receipt, never the homepage or identity tokens',async()=>{
 const e=env(),flow='00000000-0000-4000-8000-000000000001',start=await handleAuth(req('/api/auth/google/start?'+new URLSearchParams({returnTo:'/how-to-play/#scoring',popup:'1',flow})),e),state=new URL(start.headers.get('Location')).searchParams.get('state');
 const result=await handleAuth(req('/api/auth/google/callback?'+new URLSearchParams({state,code:'private-code'}),{headers:{Cookie:browserCookies(start)}}),e,loginDeps);
 assert.equal(result.status,200);assert.equal(result.headers.has('Location'),false);assert.equal(result.headers.get('Cache-Control'),'private, no-store');assert.match(result.headers.get('Content-Security-Policy'),/script-src 'nonce-/);
 const html=await result.text();assert.match(html,/BroadcastChannel/);assert.match(html,/signed-in/);assert.match(html,/how-to-play/);assert(!html.includes('private-code'));assert(!html.includes('private-test-token'));assert(!html.includes('private@example.test'));assert(!html.includes('app.js'));
 const session=result.headers.getSetCookie().find(c=>c.startsWith('__Host-folkplay_session='));assert(session.includes('HttpOnly'));assert(!html.includes(session.split(';')[0].split('=')[1]));e.sql.close();
});
test('OAuth return context rejects external destinations and context from a different state',async()=>{
 for(const returnTo of ['https://evil.test','//evil.test','/api/account/import']){
  const e=env(),start=await handleAuth(req('/api/auth/google/start?'+new URLSearchParams({returnTo})),e),state=new URL(start.headers.get('Location')).searchParams.get('state');
  const result=await handleAuth(req('/api/auth/google/callback?'+new URLSearchParams({state,error:'access_denied'}),{headers:{Cookie:browserCookies(start)}}),e);assert.equal(result.headers.get('Location'),origin+'/?auth=cancelled');e.sql.close();
 }
 const e=env(),first=await handleAuth(req('/api/auth/google/start?returnTo=/pricing/'),e),second=await handleAuth(req('/api/auth/google/start?returnTo=/collection/'),e),state=new URL(second.headers.get('Location')).searchParams.get('state');
 const cookies=browserCookies(first).replace(/__Host-folkplay_oauth=[^;]+/,'__Host-folkplay_oauth='+state);
 const result=await handleAuth(req('/api/auth/google/callback?'+new URLSearchParams({state,error:'access_denied'}),{headers:{Cookie:cookies}}),e);assert.equal(result.headers.get('Location'),origin+'/?auth=cancelled');e.sql.close();
});
test('cancelled popup returns only its flow result without creating a session',async()=>{
 const e=env(),flow='00000000-0000-4000-8000-000000000001',start=await handleAuth(req('/api/auth/google/start?'+new URLSearchParams({returnTo:'/pricing/',popup:'1',flow})),e),state=new URL(start.headers.get('Location')).searchParams.get('state');
 const result=await handleAuth(req('/api/auth/google/callback?'+new URLSearchParams({state,error:'access_denied'}),{headers:{Cookie:browserCookies(start)}}),e);assert.equal(result.status,200);assert.match(await result.text(),/cancelled/);assert(!result.headers.getSetCookie().some(c=>c.startsWith('__Host-folkplay_session=')));e.sql.close();
});

test('a late callback from an older popup cannot erase the current login attempt cookies',async()=>{
 const e=env(),old=await handleAuth(req('/api/auth/google/start'),e),current=await handleAuth(req('/api/auth/google/start?returnTo=/pricing/'),e);
 const oldState=new URL(old.headers.get('Location')).searchParams.get('state'),state=new URL(current.headers.get('Location')).searchParams.get('state');
 const cookies=browserCookies(current),late=await handleAuth(req('/api/auth/google/callback?state='+oldState+'&code=old',{headers:{Cookie:cookies}}),e,loginDeps);
 assert.equal(late.headers.getSetCookie().length,0);
 const done=await handleAuth(req('/api/auth/google/callback?state='+state+'&code=current',{headers:{Cookie:cookies}}),e,loginDeps);assert.equal(done.headers.get('Location'),origin+'/pricing/?auth=signed-in');e.sql.close();
});


test('first import preserves guest streak and layout but never imports Plus entitlement or free refresh quota',async()=>{
 const e=env(),token=await user(e),progress={...newProgress(),age:'accepted',vipUntil:Date.now()+86400000,avatarFrame:'neon',boothSeed:555,checkin:{lastDay:new Date().toISOString().slice(0,10),days:7,bonusGranted:200}};
 progress.daily.freeRefreshesUsed=3;
 const response=await handleAuth(req('/api/account/import',{token,body:{progress}}),e),saved=(await response.json()).progress;
 assert.equal(response.status,200);assert.equal(saved.checkin.days,7);assert.equal(saved.checkin.bonusGranted,150);assert.equal(saved.boothSeed,555);assert.equal(saved.vipUntil,undefined);assert.equal(saved.avatarFrame,undefined);assert.equal(saved.daily.freeRefreshesUsed,undefined);e.sql.close();
});
