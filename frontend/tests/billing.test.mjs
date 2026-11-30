import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleBilling,billingMode,validStripeSignature} from '../.compiled/server/billing.js';
import {handleAuth,hash} from '../.compiled/server/auth.js';
import {newProgress,applyCommand} from '../.compiled/model.js';
import {dailyTasks} from '../.compiled/daily-tasks.js';
import {BILLING_CATALOG} from '../.compiled/billing-catalog.js';
import {PricingContent} from '../.compiled/pricing-page.js';
import {requestedTestCheckout,checkoutWithRecovery,BillingError} from '../.compiled/billing-client.js';
const origin='https://preview.folkplay.test',token='b'.repeat(64);
test('stale expired and failed order IDs recover in the same purchase click',async()=>{
 for(const status of ['expired','failed']){
  const f=await fixture(),old=await f.checkout('vip-monthly');f.sql.prepare('UPDATE billing_orders SET status=? WHERE id=?').run(status,old.id);f.sessions.get('cs_test_1').status='expired';
  const values=new Map([['folkplay.checkout.vip-monthly',old.id]]),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const request=async(path,body)=>{const r=await f.act(path,body),x=await r.json();if(!r.ok)throw new BillingError(x.error,x.code,x.order);return x;};
  const result=await checkoutWithRecovery('vip-monthly',storage,request);assert.match(result.url,/checkout.stripe.com/);assert.notEqual(result.order,old.id);assert.equal(values.get('folkplay.checkout.vip-monthly'),result.order);assert.equal(f.calls(),2);assert.equal(f.balance().coins,100);f.sql.close();
 }
});
test('paid orders refresh their existing result and never start a second payment',async()=>{
 const f=await fixture();await vip(f);const old=f.sql.prepare('SELECT id FROM billing_orders').get().id,values=new Map([['folkplay.checkout.vip-monthly',old]]),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const result=await checkoutWithRecovery('vip-monthly',storage,async(path,body)=>{const r=await f.act(path,body),x=await r.json();if(!r.ok)throw new BillingError(x.error,x.code,x.order);return x;});
 assert.equal(result.processedOrder,old);assert.equal(values.size,0);assert.equal(f.calls(),1);assert.equal((await (await f.act('status')).json()).membership.active,true);f.sql.close();
});
test('uncertain provider failures keep the original ID and never automatically create another charge',async()=>{
 const id='buy-'+crypto.randomUUID(),values=new Map([['folkplay.checkout.coins-300',id]]),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};let calls=0;
 await assert.rejects(()=>checkoutWithRecovery('coins-300',storage,async()=>{calls++;throw new BillingError('Provider timed out');}));assert.equal(calls,1);assert.equal(values.get('folkplay.checkout.coins-300'),id);
});
test('selected products continue only in an enabled test environment',()=>{
 const base={mode:'test',enabled:true};
 for(const product of BILLING_CATALOG)assert.equal(requestedTestCheckout(origin+'/pricing/?product='+product.id,base)?.id,product.id);
 for(const status of [null,{...base,enabled:false},{...base,mode:'live'},{...base,mode:'disabled'}])assert.equal(requestedTestCheckout(origin+'/pricing/?product=vip-monthly',status),undefined);
 assert.equal(requestedTestCheckout(origin+'/pricing/?product=invalid',base),undefined);
});
test('purchase feedback appears beside the selected button, without a remote age checkbox',()=>{
 const p=newProgress(),status={mode:'test',enabled:true,user:true,membership:{active:false,until:0,cancelAtPeriodEnd:false},orders:[]};
 const html=PricingContent(p,status,'Provider temporarily unavailable.',false,false,'buy:coins-300');
 assert.doesNotMatch(html,/id="pricing-age"/);assert.match(html,/Test card details/);
 assert.match(html,/data-action="buy:coins-300"[^>]*>Get 300 coins[\s\S]*?<\/button><p class="pricing-error" role="alert">Provider temporarily unavailable\.<\/p>/);
 assert.equal((html.match(/class="pricing-error"/g)||[]).length,1);
 const busy=PricingContent(p,status,'',true,false,'buy:vip-monthly');assert.equal((busy.match(/Opening Stripe/g)||[]).length,1);
});
test('pricing distinguishes failed availability from closed sales and keeps retry actionable',()=>{
 const p=newProgress(),failed=PricingContent(p,null,'Could not check purchase availability.',false,false);
 assert.match(failed,/data-billing-mode="unavailable"/);
 assert.match(failed,/data-action="billing-refresh">Retry purchase availability/);
 assert.doesNotMatch(failed,/data-action="billing-refresh" disabled>Retry purchase/);
 const disabled={mode:'disabled',enabled:false,user:false,membership:{active:false,until:0,cancelAtPeriodEnd:false},orders:[]};
 const closed=PricingContent(p,disabled,'',false,false);assert.match(closed,/data-action="buy:vip-monthly" disabled>Purchases opening soon/);
 const ready=PricingContent(p,{...disabled,mode:'test',enabled:true,user:true},'',false,false);
 assert.match(ready,/data-billing-mode="test"/);assert.match(ready,/data-action="buy:vip-monthly">Get Plus/);assert.match(ready,/Test checkout/);
});
test('pricing lists implemented member benefits and excludes removed skin and ad promises',()=>{
 const html=PricingContent(newProgress());
 for(const text of ['15 / 20 / 25 / 30 / 35 / 40 / 55 · 220 total','3 free full-booth refreshes / day','10 original designs','5 / 10 / 15 / 20 / 25 / 30 / 45 · 150 total','10 exclusive avatar frames'])assert(html.includes(text),text);
 assert(!html.includes('Planned'));assert(!html.includes('Skins, avatar'));assert(!html.includes('Ad removal when'));

});
test('active membership enters account benefits while billing is a separately named action',()=>{
 const html=PricingContent(newProgress(),{mode:'test',enabled:true,user:true,membership:{active:true,until:Date.now()+86400000,cancelAtPeriodEnd:false},orders:[]},'',false,false);
 assert.match(html,/href="\/account\/#membership">My membership &amp; benefits/);assert.match(html,/Billing &amp; cancellation/);assert.doesNotMatch(html,/data-action="billing-portal"[^>]*>Manage membership/);
});
test('test access does not hide live subscription checkout, while paid members keep their benefits entry',()=>{
 const status={mode:'live',enabled:true,user:true,membership:{active:true,until:Date.now()+86400000,cancelAtPeriodEnd:true,source:'test-grant'},orders:[]};
 const testAccess=PricingContent(newProgress(),status,'',false,false);assert.match(testAccess,/data-action="buy:vip-monthly">Get Plus/);assert.match(testAccess,/starts a real monthly subscription/);
 const paid=PricingContent(newProgress(),{...status,membership:{...status.membership,source:undefined}},'',false,false);assert.match(paid,/href="\/account\/#membership">My membership &amp; benefits/);assert.doesNotMatch(paid,/data-action="buy:vip-monthly"/);
});
test('closed production sales expose working isolated sandbox links only when configured',()=>{
 const p=newProgress(),base={mode:'disabled',enabled:false,user:false,membership:{active:false,until:0,cancelAtPeriodEnd:false},orders:[]};
 const ready=PricingContent(p,{...base,testCheckoutUrl:'https://folkplay-payment-sandbox.example.workers.dev/pricing/'},'',false,false);
 assert.match(ready,/href="https:\/\/folkplay-payment-sandbox\.example\.workers\.dev\/pricing\/\?product=vip-monthly">Test Plus checkout/);
 assert.match(ready,/Test 300 coins/);assert.doesNotMatch(ready,/Purchases opening soon/);
 assert.match(ready,/test coins and membership do not change your game account/);
 for(const url of ['javascript:alert(1)','https://other.example/pricing/','http://example.workers.dev/pricing/']){
  const invalid=PricingContent(p,{...base,testCheckoutUrl:url},'',false,false);assert.match(invalid,/Purchases opening soon/);assert.doesNotMatch(invalid,/Test Plus checkout/);
 }
});
const request=(path,data,auth=true,headers={})=>new Request(origin+'/api/billing/'+path,{method:data===undefined?'GET':'POST',headers:{...(auth?{Cookie:'__Host-folkplay_session='+token}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json','X-FolkPlay-Request':'1'}),...headers},...(data===undefined?{}:{body:JSON.stringify(data)})});
async function fixture(){
 const sql=new DatabaseSync(':memory:');for(const file of ['auth-schema.sql','billing-schema.sql'])sql.exec(readFileSync(new URL('../worker/'+file,import.meta.url),'utf8'));
 function statement(query,args=[]){return {bind(...params){return statement(query,params);},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}
 const e={BILLING_READY:'1',STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',AUTH_DB:{prepare:statement,async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}}};
 for(const p of BILLING_CATALOG)e[p.priceKey]='price_'+p.id.replaceAll('-','_');
 let progress=applyCommand(newProgress(),{type:'age',value:'accepted'},'adult',Date.now());
 sql.prepare('INSERT INTO account_users VALUES(?,?,?,?,?,?,?,?)').run('u1','g1','fixture@example.test','Fixture',JSON.stringify(progress),progress.revision,Date.now(),Date.now());sql.prepare('INSERT INTO account_sessions VALUES(?,?,?)').run(await hash(token),'u1',Date.now()+86400000);
 const sessions=new Map(),intents=new Map(),subs=new Map(),charges=new Map();let checkoutCalls=0;
 const price=p=>({id:e[p.priceKey],unit_amount:p.cents,currency:'usd',livemode:false,active:true,recurring:p.kind==='subscription'?{interval:'month',interval_count:1}:null});
 const fetch=async(raw,options={})=>{const url=new URL(raw),path=url.pathname.slice(4),data=new URLSearchParams(options.body);
  if(path.startsWith('prices/')){const p=BILLING_CATALOG.find(p=>e[p.priceKey]===path.slice(7));return Response.json(price(p));}
  if(path==='customers')return Response.json({id:'cus_fixture'});
  if(path==='subscriptions')return Response.json({data:[...subs.values()]});
  if(path.startsWith('subscriptions/'))return Response.json(subs.get(path.split('/')[1]));
  if(path==='checkout/sessions'){
   checkoutCalls++;const p=BILLING_CATALOG.find(p=>e[p.priceKey]===data.get('line_items[0][price]')),id='cs_test_'+checkoutCalls;
   const session={billing_address_collection:data.get('billing_address_collection'),automatic_tax:{enabled:data.get('automatic_tax[enabled]')==='true'},id,url:'https://checkout.stripe.com/c/pay/'+id,client_reference_id:data.get('client_reference_id'),customer:'cus_fixture',livemode:false,metadata:{folkplay_user:data.get('metadata[folkplay_user]'),folkplay_product:p.id},mode:p.kind,currency:'usd',amount_subtotal:p.cents,amount_total:p.cents,status:'open',payment_status:'unpaid',line_items:{data:[{quantity:1,price:price(p)}]},payment_intent:'pi_'+id};sessions.set(id,session);return Response.json(session);
  }
  if(path.startsWith('checkout/sessions/')&&path.endsWith('/expire')){const session=sessions.get(path.split('/')[2]);if(session.status!=='open')return Response.json({error:{code:'checkout_session_not_open'}},{status:400});session.status='expired';return Response.json(session);}
  if(path.startsWith('checkout/sessions/'))return Response.json(sessions.get(path.split('/')[2]));
  if(path.startsWith('payment_intents/'))return Response.json(intents.get(path.split('/')[1]));
  if(path.startsWith('charges/'))return Response.json(charges.get(path.split('/')[1]));
  if(path==='invoice_payments')return Response.json({data:[...subs.values()].flatMap(s=>s.latest_invoice?.status==='paid'?[{invoice:s.latest_invoice.id,status:'paid',amount_paid:499,payment:{type:'payment_intent',payment_intent:'pi_vip'}}]:[]),has_more:false});
  if(path==='billing_portal/sessions')return Response.json({url:'https://billing.stripe.com/p/session/fixture'});
  throw new Error('Unhandled Stripe fixture path: '+path);
 };
 const act=async(path,data,auth=true,headers={})=>handleBilling(request(path,data,auth,headers),e,{fetch});
 const checkout=async(product='coins-300')=>{const id='buy-'+crypto.randomUUID(),res=await act('checkout',{product,id});assert.equal(res.status,200,JSON.stringify(await res.clone().json()));return {id,...await res.json()};};
 const pay=id=>{const s=[...sessions.values()].find(s=>s.client_reference_id===id);s.status='complete';s.payment_status='paid';const charge={id:'ch_'+s.id,amount:s.amount_total,amount_refunded:0,payment_intent:s.payment_intent,livemode:false};charges.set(charge.id,charge);intents.set(s.payment_intent,{id:s.payment_intent,customer:s.customer,status:'succeeded',amount_received:s.amount_total,currency:'usd',livemode:false,latest_charge:charge});return s;};
 const balance=()=>JSON.parse(sql.prepare('SELECT progress FROM account_users WHERE id=?').get('u1').progress);
 const webhook=async(type,object,eventId='evt_'+crypto.randomUUID(),change={})=>{const event={id:eventId,type,livemode:false,data:{object},...change},raw=JSON.stringify(event),signature=await sign(raw,e.STRIPE_WEBHOOK_SECRET);return handleBilling(new Request(origin+'/api/billing/webhook',{method:'POST',body:raw,headers:{'Stripe-Signature':signature}}),e,{fetch});};
 return {sql,e,act,checkout,pay,balance,webhook,sessions,intents,subs,charges,price,calls:()=>checkoutCalls};
}
async function sign(raw,secret,stamp=Math.floor(Date.now()/1000)){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(stamp+'.'+raw));return 't='+stamp+',v1='+Buffer.from(signature).toString('hex');}
test('one-time and recurring checkouts keep the displayed price without Stripe automatic tax',async()=>{
 const f=await fixture();for(const product of ['coins-300','vip-monthly']){const order=await f.checkout(product),session=[...f.sessions.values()].find(s=>s.client_reference_id===order.id);assert.equal(session.billing_address_collection,'auto');assert.equal(session.automatic_tax.enabled,false);assert.equal(session.amount_total,BILLING_CATALOG.find(p=>p.id===product).cents);}f.sql.close();
});
test('a pending checkout with automatic tax is expired and replaced without charging or awarding coins',async()=>{
 const f=await fixture(),order=await f.checkout(),session=[...f.sessions.values()][0];session.automatic_tax.enabled=true;
 const response=await f.act('checkout',{product:'coins-300',id:order.id});assert.equal(response.status,409);assert.equal((await response.json()).code,'replace-order');assert.equal(session.status,'expired');assert.equal(f.balance().coins,100);
 const replacement=await f.checkout();assert.equal([...f.sessions.values()].find(s=>s.client_reference_id===replacement.id).automatic_tax.enabled,false);f.sql.close();
});
test('an old full-address unpaid session is expired before replacement',async()=>{
 const f=await fixture(),order=await f.checkout('vip-monthly'),session=[...f.sessions.values()][0];session.billing_address_collection='required';
 const response=await f.act('checkout',{product:'vip-monthly',id:order.id});assert.equal(response.status,409);assert.equal((await response.json()).code,'replace-order');assert.equal(session.status,'expired');assert.equal(f.balance().coins,100);
 const next=await f.checkout('vip-monthly');assert.notEqual(next.order,order.order);assert.equal([...f.sessions.values()][1].billing_address_collection,'auto');f.sql.close();
});
test('buying Plus from a new tab resumes the same unpaid Checkout instead of blocking the button',async()=>{
 const f=await fixture(),original=await f.checkout('vip-monthly'),retry=await f.act('checkout',{product:'vip-monthly',id:'buy-'+crypto.randomUUID()});
 assert.equal(retry.status,200);const result=await retry.json();assert.equal(result.order,original.order);assert.equal(result.url,original.url);assert.equal(f.calls(),1);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM billing_orders').get().n,1);assert.equal(f.balance().coins,100);f.sql.close();
});
test('payment environment is fail-closed, and test payment keys cannot run on the production domain',async()=>{const f=await fixture();assert.equal(billingMode(f.e,'folkplay.org'),'disabled');assert.equal(billingMode(f.e,'preview.folkplay.test'),'test');assert.equal(billingMode({...f.e,STRIPE_PRICE_COINS_300:''},'preview.folkplay.test'),'disabled');const status=await (await f.act('status',undefined,false)).json();assert.equal(status.user,false);assert.equal(status.coins,null);assert.deepEqual(status.orders,[]);f.sql.close();});
test('webhook signature validates the raw body, secret, timestamp and supports rotated signatures',async()=>{const raw='{"unit":1}',sig=await sign(raw,'whsec_unit');assert(await validStripeSignature(raw,sig,'whsec_unit'));assert(!await validStripeSignature(raw+' ',sig,'whsec_unit'));assert(!await validStripeSignature(raw,sig,'whsec_wrong'));assert(!await validStripeSignature(raw,await sign(raw,'whsec_unit',1),'whsec_unit'));assert(await validStripeSignature(raw,'v1='+'0'.repeat(64)+','+sig,'whsec_unit'));});
test('checkout rejects anonymous, cross-site, unknown products and underage/unconfirmed accounts',async()=>{const f=await fixture(),id='buy-'+crypto.randomUUID();assert.equal((await f.act('checkout',{product:'coins-300',id},false)).status,401);assert.equal((await f.act('checkout',{product:'coins-300',id},true,{Origin:'https://other.test'})).status,403);assert.equal((await f.act('checkout',{product:'coins-million',id})).status,400);f.sql.exec("UPDATE account_users SET progress=json_set(progress,'$.age','unknown')");assert.equal((await f.act('checkout',{product:'coins-300',id})).status,403);assert.equal(f.calls(),0);f.sql.close();});
test('creating, retrying or cancelling checkout does not award coins, and uses server catalog amounts',async()=>{const f=await fixture(),order=await f.checkout();assert.equal(f.balance().coins,100);const repeat=await f.act('checkout',{product:'coins-300',id:order.id,cents:1,coins:100000});assert.equal(repeat.status,200);assert.equal(f.calls(),1);assert.equal((await f.act('check-order',{order:order.id})).status,200);assert.equal(f.balance().coins,100);f.sql.close();});
test('paid checkout grants coins once across repeated reconciliation and different webhook event IDs',async()=>{const f=await fixture(),order=await f.checkout(),session=f.pay(order.id);assert.equal((await f.webhook('checkout.session.completed',session)).status,200);assert.equal(f.balance().coins,400);assert.equal((await f.webhook('checkout.session.completed',session)).status,200);await f.act('check-order',{order:order.id});assert.equal(f.balance().coins,400);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM billing_grants').get().n,1);assert.equal(f.balance().revision,2);f.sql.close();});
test('tampered amount, owner, price and payment environment never award a purchase',async()=>{for(const mutate of [s=>s.amount_subtotal=1,s=>s.metadata.folkplay_user='another',s=>s.line_items.data[0].price.unit_amount=1,s=>s.livemode=true]){const f=await fixture(),order=await f.checkout(),session=f.pay(order.id);mutate(session);assert.equal((await f.webhook('checkout.session.completed',session)).status,503);assert.equal(f.balance().coins,100);f.sql.close();}});
test('orders are private to their owner and successful-page parameters cannot award coins',async()=>{const f=await fixture(),order=await f.checkout();f.sql.exec("INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES('other-user','g2','other@example.test','Other',0,0); UPDATE billing_orders SET user_id='other-user'");assert.equal((await f.act('check-order',{order:order.id})).status,404);assert.equal(f.balance().coins,100);f.sql.close();});
test('a transaction failure rolls back the wallet and retries the original purchase once',async()=>{const f=await fixture(),order=await f.checkout(),session=f.pay(order.id),real=f.e.AUTH_DB.batch;f.e.AUTH_DB.batch=async statements=>real([...statements,f.e.AUTH_DB.prepare('INSERT INTO missing_table VALUES(1)')]);assert.equal((await f.webhook('checkout.session.completed',session)).status,503);assert.equal(f.balance().coins,100);f.e.AUTH_DB.batch=real;assert.equal((await f.webhook('checkout.session.completed',session)).status,200);assert.equal(f.balance().coins,400);f.sql.close();});
test('partial and full refunds are cumulative, idempotent, preserve scores and never make a negative balance',async()=>{const f=await fixture(),order=await f.checkout(),session=f.pay(order.id);await f.webhook('checkout.session.completed',session);const charge=f.charges.get('ch_'+session.id);charge.amount_refunded=100;await f.webhook('charge.refunded',charge);assert.equal(f.balance().coins,250);await f.webhook('charge.refunded',charge);assert.equal(f.balance().coins,250);f.sql.exec("UPDATE account_users SET progress=json_set(progress,'$.coins',10)");charge.amount_refunded=199;await f.webhook('charge.refunded',charge);assert.equal(f.balance().coins,0);assert.equal(f.sql.prepare('SELECT status FROM billing_orders').get().status,'refunded');await f.webhook('checkout.session.completed',session);assert.equal(f.balance().coins,0);assert.equal(f.sql.prepare('SELECT status FROM billing_orders').get().status,'refunded');f.sql.close();});
test('refund before purchase confirmation does not create spendable refunded coins',async()=>{const f=await fixture(),order=await f.checkout(),session=f.pay(order.id),charge=f.charges.get('ch_'+session.id);charge.amount_refunded=199;await f.webhook('charge.refunded',charge);await f.webhook('checkout.session.completed',session);assert.equal(f.balance().coins,100);assert.equal(f.sql.prepare('SELECT status FROM billing_orders').get().status,'refunded');f.sql.close();});
test('spending tracks paid grants separately; refunding spent coins preserves newly earned free rewards',async()=>{
 const f=await fixture(),order=await f.checkout(),session=f.pay(order.id);await f.webhook('checkout.session.completed',session);
 const command=async(value)=>{const res=await handleAuth(new Request(origin+'/api/account/command',{method:'POST',headers:{Cookie:'__Host-folkplay_session='+token,Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({command:value,id:crypto.randomUUID(),revision:f.balance().revision})}),f.e);assert.equal(res.status,200,JSON.stringify(await res.clone().json()));};
 for(let i=0;i<6;i++)await command({type:'exchange',pack:'rings-100'});assert.equal(f.balance().coins,40);assert.equal(f.sql.prepare('SELECT remaining FROM billing_grants').get().remaining,40);
 await command({type:'login'});assert.equal(f.balance().coins,90);const charge=f.charges.get('ch_'+session.id);charge.amount_refunded=199;await f.webhook('charge.refunded',charge);assert.equal(f.balance().coins,50);assert.equal(f.balance().inventory,600);assert.equal(f.sql.prepare('SELECT remaining FROM billing_grants').get().remaining,0);f.sql.close();
});
test('pausing new sales keeps existing paid orders and refunds reconcilable',async()=>{const f=await fixture(),order=await f.checkout(),session=f.pay(order.id);f.e.STRIPE_MODE='disabled';assert.equal((await f.act('checkout',{product:'coins-300',id:'buy-'+crypto.randomUUID()})).status,503);assert.equal((await f.act('check-order',{order:order.id})).status,200);assert.equal(f.balance().coins,400);const charge=f.charges.get('ch_'+session.id);charge.amount_refunded=199;assert.equal((await f.webhook('charge.refunded',charge)).status,200);assert.equal(f.balance().coins,100);f.sql.close();});
test('an expired checkout permits a fresh order without reusing an expired Stripe session',async()=>{const f=await fixture(),order=await f.checkout();[...f.sessions.values()][0].status='expired';const res=await f.act('checkout',{product:'coins-300',id:order.id});assert.equal(res.status,409);assert.equal((await res.json()).code,'new-order');assert.equal(f.balance().coins,100);assert.equal((await f.checkout()).url.startsWith('https://checkout.stripe.com/'),true);f.sql.close();});
async function vip(f){const order=await f.checkout('vip-monthly'),session=f.pay(order.id),end=Math.floor(Date.now()/1000)+30*86400;session.subscription='sub_fixture';f.subs.set('sub_fixture',{id:'sub_fixture',customer:'cus_fixture',livemode:false,status:'active',metadata:{folkplay_user:'u1'},cancel_at_period_end:false,items:{data:[{quantity:1,price:f.price(BILLING_CATALOG[0])}]},latest_invoice:{id:'in_fixture',customer:'cus_fixture',status:'paid',currency:'usd',amount_paid:499,lines:{data:[{pricing:{price_details:{price:f.e.STRIPE_PRICE_VIP_MONTHLY}},period:{end}}]}}});f.intents.set('pi_vip',{customer:'cus_fixture',livemode:false,currency:'usd',latest_charge:{amount_refunded:0}});assert.equal((await f.webhook('checkout.session.completed',session)).status,200);return {session,end};}
test('VIP is activated by a paid invoice; free check-in gets the extra 100 coins, exactly once',async()=>{const f=await fixture();const req=command=>new Request(origin+'/api/account/command',{method:'POST',headers:{Cookie:'__Host-folkplay_session='+token,Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({command,id:crypto.randomUUID(),revision:f.balance().revision})});await handleAuth(req({type:'login'}),f.e);assert.equal(f.balance().coins,150);const {end}=await vip(f);assert.equal(f.balance().vipUntil,end*1000);assert.equal(dailyTasks(f.balance())[0].coins,100);assert.equal((await handleAuth(req({type:'login'}),f.e)).status,200);assert.equal(f.balance().coins,250);assert.equal(f.balance().daily.loginCoinsGranted,150);assert.equal((await handleAuth(req({type:'login'}),f.e)).status,400);f.sql.close();});
test('VIP cancellation retains paid access; failed renewal does not extend it; fresh provider state defeats stale events',async()=>{const f=await fixture(),{end}=await vip(f),sub=f.subs.get('sub_fixture');sub.cancel_at_period_end=true;await f.webhook('customer.subscription.updated',{id:sub.id,status:'old-data'});let status=await (await f.act('status')).json();assert.equal(status.membership.active,true);assert.equal(status.membership.cancelAtPeriodEnd,true);sub.status='past_due';sub.latest_invoice.status='open';await f.webhook('invoice.payment_failed',{parent:{subscription_details:{subscription:sub.id}}});status=await (await f.act('status')).json();assert.equal(status.membership.until,end*1000);sub.status='canceled';await f.webhook('customer.subscription.updated',{id:sub.id,status:'active'});status=await (await f.act('status')).json();assert.equal(status.membership.active,false);f.sql.close();});
test('a portal cancellation using cancel_at is recovered by reconciling the existing paid VIP order',async()=>{const f=await fixture(),{session,end}=await vip(f),sub=f.subs.get('sub_fixture');sub.cancel_at_period_end=false;sub.cancel_at=end;const res=await f.act('check-order',{order:session.client_reference_id});assert.equal(res.status,200);const status=await (await f.act('status')).json();assert.equal(status.membership.active,true);assert.equal(status.membership.cancelAtPeriodEnd,true);assert.equal(status.membership.until,end*1000);f.sql.close();});
test('refunded VIP invoice loses the refunded period and a duplicate old payment notification cannot restore it',async()=>{const f=await fixture();await vip(f);const charge={id:'ch_vip',amount:499,amount_refunded:499,payment_intent:'pi_vip',livemode:false};f.charges.set(charge.id,charge);f.intents.get('pi_vip').latest_charge.amount_refunded=499;await f.webhook('charge.refunded',charge);assert.equal((await (await f.act('status')).json()).membership.active,false);await f.webhook('invoice.paid',{parent:{subscription_details:{subscription:'sub_fixture'}}});assert.equal((await (await f.act('status')).json()).membership.active,false);assert.equal(f.balance().vipUntil,0);f.sql.close();});
test('pricing renders separate monthly and one-time prices, all pack quantities, free play and unavailable state',()=>{const html=PricingContent(newProgress(),null,'',false,false);for(const text of ['$4.99','300','900','2,000','No subscription, no auto-renewal','Retry purchase availability','Keep playing free'])assert(html.includes(text),text);assert(!html.includes('Most popular'));assert(!html.includes('daily refresh'));});

test('Plus awards 150 on first check-in; retries and revoked membership cannot grant it again',async()=>{
 const f=await fixture();await vip(f);const id=crypto.randomUUID();
 const req=()=>new Request(origin+'/api/account/command',{method:'POST',headers:{Cookie:'__Host-folkplay_session='+token,Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({command:{type:'login'},id,revision:f.balance().revision})});
 assert.equal((await handleAuth(req(),f.e)).status,200);assert.equal(f.balance().coins,250);
 assert.equal((await handleAuth(req(),f.e)).status,200);assert.equal(f.balance().coins,250);
 f.sql.exec("UPDATE billing_subscriptions SET revoked=1");
 const fresh=new Request(origin+'/api/account/command',{method:'POST',headers:{Cookie:'__Host-folkplay_session='+token,Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({command:{type:'login'},id:crypto.randomUUID(),revision:f.balance().revision})});
 assert.equal((await handleAuth(fresh,f.e)).status,400);assert.equal(f.balance().coins,250);f.sql.close();
});
test('a client membership flag cannot elevate the server check-in reward',async()=>{
 const f=await fixture();f.sql.exec("UPDATE account_users SET progress=json_set(progress,'$.vipUntil',9999999999999)");
 const req=new Request(origin+'/api/account/command',{method:'POST',headers:{Cookie:'__Host-folkplay_session='+token,Origin:origin,'X-FolkPlay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({command:{type:'login',dailyLoginCoins:150},id:crypto.randomUUID(),revision:f.balance().revision})});
 assert.equal((await handleAuth(req,f.e)).status,200);assert.equal(f.balance().coins,150);assert.equal(f.balance().daily.loginCoinsGranted,50);f.sql.close();
});
