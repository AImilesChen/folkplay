import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handlePaymentSandbox} from '../.compiled/server/payment-sandbox.js';
import {sessionUser} from '../.compiled/server/auth.js';
function fixture(){
 const sql=new DatabaseSync(':memory:');for(const file of ['auth-schema.sql','payment-sandbox-schema.sql'])sql.exec(readFileSync(new URL('../worker/'+file,import.meta.url),'utf8'));
 function statement(query,args=[]){return {bind(...params){return statement(query,params);},async first(){return sql.prepare(query).get(...args)||null;},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}
 const env={SANDBOX_ONLY:'1',STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture',AUTH_DB:{prepare:statement,async batch(statements){sql.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}}};
 return {sql,env};
}
const origin='https://folkplay-payment-sandbox.example.workers.dev';
const serve=async()=>new Response('<html><head><title>Pricing</title><meta name="robots" content="index,follow"></head><body data-route="/pricing/">Pricing</body></html>',{headers:{'Content-Type':'text/html'}});
test('payment sandbox refuses live keys, missing guard and the real production hostname',async()=>{
 const {sql,env}=fixture();for(const [url,change] of [[origin,{STRIPE_SECRET_KEY:'sk_live_fake'}],[origin,{SANDBOX_ONLY:'0'}],['https://folkplay.org',{}]])assert.equal((await handlePaymentSandbox(new Request(url+'/pricing/'),{...env,...change},serve)).status,503);assert.equal(sql.prepare('SELECT COUNT(*) n FROM account_users').get().n,0);sql.close();
});
test('sandbox creates a separate private session, keeps existing sessions and noindexes its HTML',async()=>{
 const {sql,env}=fixture(),start=new Request(origin+'/pricing/?product=coins-300'),first=await handlePaymentSandbox(start,env,serve);
 assert.equal(first.status,302);assert.equal(first.headers.get('Location'),'/pricing/?product=coins-300');
 const cookie=first.headers.get('Set-Cookie');assert.match(cookie,/__Host-folkplay_session=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax/);
 const req=new Request(start.url,{headers:{Cookie:cookie.split(';')[0]}}),user=await sessionUser(req,env);assert.match(user.id,/^sandbox-/);assert.equal(JSON.parse(user.progress).coins,100);assert.notEqual(JSON.parse(user.progress).age,'accepted');
 const page=await handlePaymentSandbox(req,env,serve);assert.equal(page.status,200);assert.equal(page.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.equal(page.headers.get('Set-Cookie'),null);const html=await page.text();assert.match(html,/<title>FolkPlay sandbox \| Pricing/);assert.doesNotMatch(html,/<aside/);assert.match(html,/content="noindex,nofollow"/);assert.equal(sql.prepare('SELECT COUNT(*) n FROM account_users').get().n,1);sql.close();
});
test('sandbox rate limits new anonymous sessions and refuses Google login',async()=>{
 const {sql,env}=fixture();for(let i=0;i<10;i++)assert.equal((await handlePaymentSandbox(new Request(origin+'/pricing/'),env,serve)).status,302);
 assert.equal((await handlePaymentSandbox(new Request(origin+'/pricing/'),env,serve)).status,429);assert.equal((await handlePaymentSandbox(new Request(origin+'/api/auth/google/start'),env,serve)).status,403);
 const robots=await handlePaymentSandbox(new Request(origin+'/robots.txt'),env,serve);assert.match(await robots.text(),/Disallow: \//);sql.close();
});
test('sandbox account, game and frames stay on the sandbox instead of redirecting to the live site',async()=>{
 const {sql,env}=fixture();const first=await handlePaymentSandbox(new Request(origin+'/account/'),env,serve);assert.equal(first.status,302);assert.equal(first.headers.get('Location'),'/account/');const cookie=first.headers.get('Set-Cookie').split(';')[0];for(const path of ['/account/','/','/leaderboard/','/collection/']){
  const response=await handlePaymentSandbox(new Request(origin+path,{headers:{Cookie:cookie}}),env,serve);assert.equal(response.status,200,path);assert.equal(response.headers.get('Location'),null);assert.match(await response.text(),/FolkPlay sandbox/);
 }assert.equal(sql.prepare('SELECT COUNT(*) n FROM account_users').get().n,1);sql.close();
});
