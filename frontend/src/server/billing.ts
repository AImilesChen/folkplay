import {BILLING_CATALOG,billingProduct} from '../billing-catalog.js';
import type {BillingProduct} from '../billing-catalog.js';
import {sessionUser} from './auth.js';
import type {AuthEnv,Statement} from './auth.js';
import {membership} from './membership.js';

export interface BillingEnv extends AuthEnv {STRIPE_MODE?:string;STRIPE_SECRET_KEY?:string;STRIPE_WEBHOOK_SECRET?:string;STRIPE_PRICE_VIP_MONTHLY?:string;STRIPE_PRICE_COINS_300?:string;STRIPE_PRICE_COINS_900?:string;STRIPE_PRICE_COINS_2000?:string;STRIPE_PORTAL_CONFIG?:string;BILLING_TEST_CHECKOUT_URL?:string}
// Stripe objects are verified at their use sites; arbitrary provider fields never enter saved progress.
type StripeObject=Record<string,any>;
type Order={id:string;user_id:string;product:string;cents:number;coins:number;currency:string;status:string;stripe_session:string|null;stripe_payment:string|null;created:number};
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const response=(data:unknown,status=200)=>Response.json(data,{status,headers});
const objectId=(value:unknown):string=>typeof value==='string'?value:value&&typeof value==='object'&&'id' in value?String(value.id):'';
const validId=(id:string)=>/^[a-zA-Z0-9_-]{1,160}$/.test(id);
export function billingMode(env:BillingEnv,hostname:string):'disabled'|'test'|'live'{
 const mode=env.STRIPE_MODE;
 if(!['test','live'].includes(mode||'')||env.BILLING_READY!=='1'||!env.AUTH_DB?.batch)return 'disabled';
 if(mode==='test'&&hostname==='folkplay.org')return 'disabled';
 if(!env.STRIPE_SECRET_KEY?.trim().startsWith(mode==='live'?'sk_live_':'sk_test_')||!env.STRIPE_WEBHOOK_SECRET?.trim().startsWith('whsec_')||BILLING_CATALOG.some(p=>!env[p.priceKey]?.trim().startsWith('price_')))return 'disabled';
 return mode as 'test'|'live';
}
export async function validStripeSignature(raw:string,signature:string,secret:string,now=Date.now()):Promise<boolean>{
 const fields=signature.split(',').map(p=>p.split('=')),stamp=fields.find(p=>p[0]==='t')?.[1];
 if(!stamp||!/^\d+$/.test(stamp)||Math.abs(now/1000-Number(stamp))>300)return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 for(const [,hex] of fields.filter(p=>p[0]==='v1')){if(!hex||!/^[a-f0-9]{64}$/.test(hex))continue;const bytes=Uint8Array.from(hex.match(/../g)!,v=>parseInt(v,16));if(await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(stamp+'.'+raw)))return true;}
 return false;
}
async function jsonBody(req:Request):Promise<StripeObject>{
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new Error('Expected JSON');
 const text=await limitedText(req,8192);return JSON.parse(text);
}
async function limitedText(req:Request,limit:number):Promise<string>{const reader=req.body?.getReader();if(!reader)throw new Error('Missing body');let bytes=0,text='';const decoder=new TextDecoder();while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>limit){await reader.cancel();throw new Error('Request too large');}text+=decoder.decode(part.value,{stream:true});}return text+decoder.decode();}
export async function handleBilling(req:Request,env:BillingEnv,deps:{fetch?:typeof fetch}={}):Promise<Response|null>{
 const url=new URL(req.url),path=url.pathname,now=Date.now();if(!path.startsWith('/api/billing/'))return null;
 if(url.hostname==='folkplay.org'&&url.protocol!=='https:'){url.protocol='https:';return new Response(null,{status:308,headers:{...headers,Location:url.href}});}
 const checkoutMode=billingMode(env,url.hostname),db=env.AUTH_DB;
 // Pausing new sales must not stop existing-order reconciliation, refunds or cancellation.
 const processExisting=env.STRIPE_MODE==='disabled'&&!['/api/billing/status','/api/billing/checkout'].includes(path);
 const mode=processExisting?billingMode({...env,STRIPE_MODE:env.STRIPE_SECRET_KEY?.trim().startsWith('sk_live_')?'live':'test'},url.hostname):checkoutMode;
 const stripe=async(path:string,data?:URLSearchParams,idempotency?:string):Promise<StripeObject>=>{
  const res=await (deps.fetch||fetch)('https://api.stripe.com/v1/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+env.STRIPE_SECRET_KEY!.trim(),'Stripe-Version':'2026-11-18.endive',...(data?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idempotency?{'Idempotency-Key':idempotency}:{})},...(data?{body:data}:{}),signal:AbortSignal.timeout(18000)});
  if(!res.ok){const body=await res.json().catch(()=>null) as StripeObject|null;const code=String(body?.error?.code||'');console.warn(JSON.stringify({event:'stripe_request_failed',operation:path.split('/')[0],status:res.status,code:['tax_settings_not_configured','resource_missing','parameter_invalid_empty','parameter_missing','idempotency_key_in_use','account_invalid'].includes(code)?code:'provider_rejected'}));throw new Error('Payment provider unavailable');}return res.json();
 };
 const batch=async(statements:Statement[])=>{if(!db?.batch)throw new Error('Billing database unavailable');return db.batch(statements);};
 const markEvent=(event:StripeObject)=>db!.prepare('INSERT OR IGNORE INTO billing_events(id,type,created) VALUES(?,?,?)').bind(event.id,event.type,now);
 const checkPrice=(price:StripeObject,product:BillingProduct)=>price.id===env[product.priceKey]?.trim()&&price.unit_amount===product.cents&&price.currency==='usd'&&price.livemode===(mode==='live')&&(product.kind==='subscription'?price.recurring?.interval==='month'&&(price.recurring.interval_count??1)===1:!price.recurring);
 const syncVipMirror=async(userId:string)=>{
  const expiry="(SELECT MAX(until) FROM (SELECT COALESCE(MAX(paid_until),0) AS until FROM billing_subscriptions WHERE user_id=? AND revoked=0 UNION ALL SELECT COALESCE(MAX(expires),0) AS until FROM account_membership_grants WHERE user_id=? AND revoked=0))";
  await db!.prepare(`UPDATE account_users SET progress=json_set(progress,'$.vipUntil',${expiry},'$.revision',revision+1),revision=revision+1,updated=? WHERE id=? AND progress IS NOT NULL AND COALESCE(json_extract(progress,'$.vipUntil'),0)<>${expiry}`).bind(userId,userId,now,userId,userId,userId).run();
 };
 const syncSubscription=async(id:string):Promise<void>=>{
  if(!validId(id))throw new Error('Invalid subscription');
  // Always fetch current Stripe state so delayed webhook deliveries cannot restore old rights.
  const sub=await stripe('subscriptions/'+id+'?expand[]=latest_invoice&expand[]=items.data.price');
  const customer=objectId(sub.customer),owner=await db!.prepare('SELECT user_id FROM billing_customers WHERE stripe_customer=?').bind(customer).first<{user_id:string}>();
  if(!owner||sub.metadata?.folkplay_user!==owner.user_id)return;
  if(sub.livemode!==(mode==='live')||sub.items?.data?.length!==1||sub.items.data[0].quantity!==1||!checkPrice(sub.items.data[0].price,BILLING_CATALOG[0]))throw new Error('Subscription mismatch');
  const invoice=sub.latest_invoice;
  if(invoice&&typeof invoice==='object'&&invoice.status==='paid'&&invoice.currency==='usd'&&invoice.amount_paid>=499&&objectId(invoice.customer)===customer){
   const refunded=await db!.prepare('SELECT refunded FROM billing_invoices WHERE id=?').bind(invoice.id).first<{refunded:number}>();
   const line=invoice.lines?.data?.find((l:StripeObject)=>objectId(l.pricing?.price_details?.price||l.price)===env.STRIPE_PRICE_VIP_MONTHLY?.trim());
   if(!refunded?.refunded&&line?.period?.end){
    const payments=await stripe('invoice_payments?invoice='+encodeURIComponent(invoice.id)+'&limit=100');let received=0,returned=0;
    if(payments.has_more)throw new Error('Invoice needs reconciliation');
    for(const payment of payments.data||[]){if(payment.status!=='paid'||payment.payment?.type!=='payment_intent')continue;const intent=await stripe('payment_intents/'+objectId(payment.payment.payment_intent)+'?expand[]=latest_charge');if(intent.livemode!==(mode==='live')||objectId(intent.customer)!==customer||intent.currency!=='usd')throw new Error('Invoice payment mismatch');received+=Number(payment.amount_paid||0);returned+=Math.min(Number(payment.amount_paid||0),Number(intent.latest_charge?.amount_refunded||0));}
    if(received<invoice.amount_paid)throw new Error('Invoice payment not confirmed');
    const fullyRefunded=returned>=received;
    await db!.prepare('INSERT INTO billing_invoices(id,subscription_id,user_id,paid_until,refunded) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET refunded=MAX(refunded,excluded.refunded)').bind(invoice.id,id,owner.user_id,Number(line.period.end)*1000,fullyRefunded?1:0).run();
   }
  }
  const revoked=['canceled','unpaid','incomplete_expired','paused'].includes(sub.status)?1:0;
  // Normal end-of-period cancellation retains access until the paid period ends.
  await db!.prepare('INSERT INTO billing_subscriptions(id,user_id,paid_until,cancel_at_period_end,revoked,updated) VALUES(?,?,(SELECT COALESCE(MAX(paid_until),0) FROM billing_invoices WHERE subscription_id=? AND refunded=0),?,?,?) ON CONFLICT(id) DO UPDATE SET paid_until=excluded.paid_until,cancel_at_period_end=excluded.cancel_at_period_end,revoked=excluded.revoked,updated=excluded.updated').bind(id,owner.user_id,id,sub.cancel_at_period_end||Number(sub.cancel_at)>0?1:0,revoked,now).run();
  await syncVipMirror(owner.user_id);
 };
 const fulfill=async(id:string):Promise<void>=>{
  if(!validId(id))throw new Error('Invalid checkout');
  const session=await stripe('checkout/sessions/'+id+'?expand[]=line_items.data.price');
  const order=await db!.prepare('SELECT * FROM billing_orders WHERE stripe_session=?').bind(id).first<Order>();if(!order)return;
  const product=billingProduct(order.product),customer=await db!.prepare('SELECT stripe_customer FROM billing_customers WHERE user_id=?').bind(order.user_id).first<{stripe_customer:string}>();
  if(!product||session.livemode!==(mode==='live')||session.client_reference_id!==order.id||session.metadata?.folkplay_user!==order.user_id||session.metadata?.folkplay_product!==product.id||objectId(session.customer)!==customer?.stripe_customer||session.mode!==product.kind||session.currency!=='usd'||session.amount_subtotal!==product.cents||session.line_items?.data?.length!==1||session.line_items.data[0].quantity!==1||!checkPrice(session.line_items.data[0].price,product))throw new Error('Checkout mismatch');
  if(session.payment_status!=='paid'||session.status!=='complete')return;
  if(product.kind==='subscription'){await syncSubscription(objectId(session.subscription));await db!.prepare("UPDATE billing_orders SET status='paid',updated=? WHERE id=? AND status='pending'").bind(now,order.id).run();return;}
  if(order.status!=='pending')return;
  const paymentId=objectId(session.payment_intent);if(!validId(paymentId))throw new Error('Missing payment');
  await db!.prepare('UPDATE billing_orders SET stripe_payment=? WHERE id=?').bind(paymentId,order.id).run();
  const intent=await stripe('payment_intents/'+paymentId+'?expand[]=latest_charge');
  if(intent.livemode!==(mode==='live')||intent.status!=='succeeded'||intent.amount_received!==session.amount_total||intent.currency!=='usd'||objectId(intent.customer)!==customer?.stripe_customer)throw new Error('Payment mismatch');
  const charge=intent.latest_charge;if(!charge||typeof charge!=='object'||charge.amount<=0)throw new Error('Missing charge');
  const refundedCoins=Math.min(product.coins,Math.floor(product.coins*Number(charge.amount_refunded||0)/charge.amount)),grantCoins=product.coins-refundedCoins;
  // D1 batches are transactions. JSON updates use the latest balance and revision inside that transaction.
  await batch([
   db!.prepare("UPDATE account_users SET progress=json_set(progress,'$.coins',json_extract(progress,'$.coins')+?,'$.revision',revision+1),revision=revision+1,updated=? WHERE id=? AND progress IS NOT NULL AND EXISTS(SELECT 1 FROM billing_orders WHERE id=? AND status='pending') AND NOT EXISTS(SELECT 1 FROM billing_grants WHERE order_id=?)").bind(grantCoins,now,order.user_id,order.id,order.id),
   db!.prepare("INSERT OR IGNORE INTO billing_grants(order_id,user_id,coins,remaining,created) SELECT id,user_id,?,?,? FROM billing_orders WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM account_users WHERE id=? AND progress IS NOT NULL)").bind(grantCoins,grantCoins,now,order.id,order.user_id),
   db!.prepare("INSERT OR IGNORE INTO billing_refunds(id,order_id,coins,created) SELECT ?,?,?,? WHERE ?>0 AND EXISTS(SELECT 1 FROM billing_orders WHERE id=? AND status='pending')").bind(charge.id+':'+charge.amount_refunded,order.id,refundedCoins,now,refundedCoins,order.id),
   db!.prepare("UPDATE billing_orders SET status=?,stripe_payment=?,updated=? WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM billing_grants WHERE order_id=?)").bind(refundedCoins===product.coins?'refunded':refundedCoins?'partially_refunded':'paid',paymentId,now,order.id,order.id)
  ]);
 };
 if(path==='/api/billing/webhook'&&req.method==='POST'){
  if(mode==='disabled')return response({error:'Billing is not enabled.'},503);
  let raw:string,event:StripeObject;try{raw=await limitedText(req,262144);if(!await validStripeSignature(raw,req.headers.get('Stripe-Signature')||'',env.STRIPE_WEBHOOK_SECRET!.trim()))return response({error:'Invalid signature.'},400);event=JSON.parse(raw);}catch{return response({error:'Invalid webhook.'},400);}
  if(typeof event.id!=='string'||event.livemode!==(mode==='live'))return response({error:'Wrong payment environment.'},400);
  try{
   if(await db!.prepare('SELECT id FROM billing_events WHERE id=?').bind(event.id).first())return response({received:true});
   const object=event.data?.object;
   if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))await fulfill(objectId(object));
   else if(['checkout.session.expired','checkout.session.async_payment_failed'].includes(event.type))await db!.prepare("UPDATE billing_orders SET status=?,updated=? WHERE stripe_session=? AND status='pending'").bind(event.type==='checkout.session.expired'?'expired':'failed',now,objectId(object)).run();
   else if(['customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed'].includes(event.type)){
    const sub=event.type.startsWith('customer.subscription.')?objectId(object):objectId(object?.parent?.subscription_details?.subscription||object?.subscription);if(sub)await syncSubscription(sub);
   }else if(event.type==='charge.refunded'){
    const charge=await stripe('charges/'+objectId(object));
    if(charge.livemode!==(mode==='live'))throw new Error('Wrong charge environment');
    const order=await db!.prepare('SELECT * FROM billing_orders WHERE stripe_payment=?').bind(objectId(charge.payment_intent)).first<Order>();
    if(order){
     if(order.status==='pending'&&order.stripe_session)await fulfill(order.stripe_session);
     const total=Math.min(order.coins,Math.floor(order.coins*Number(charge.amount_refunded)/Number(charge.amount))),refundId=charge.id+':'+charge.amount_refunded;
     if(total>0)await batch([
      db!.prepare("UPDATE account_users SET progress=json_set(progress,'$.coins',MAX(0,json_extract(progress,'$.coins')-MIN(COALESCE((SELECT remaining FROM billing_grants WHERE order_id=?),0),MAX(0,?-(SELECT COALESCE(SUM(coins),0) FROM billing_refunds WHERE order_id=?)))),'$.revision',revision+1),revision=revision+1,updated=? WHERE id=? AND NOT EXISTS(SELECT 1 FROM billing_refunds WHERE id=?)").bind(order.id,total,order.id,now,order.user_id,refundId),
      db!.prepare('UPDATE billing_grants SET remaining=MAX(0,remaining-MAX(0,?-(SELECT COALESCE(SUM(coins),0) FROM billing_refunds WHERE order_id=?))) WHERE order_id=? AND NOT EXISTS(SELECT 1 FROM billing_refunds WHERE id=?)').bind(total,order.id,order.id,refundId),
      db!.prepare('INSERT OR IGNORE INTO billing_refunds(id,order_id,coins,created) SELECT ?,?,MAX(0,?-(SELECT COALESCE(SUM(coins),0) FROM billing_refunds WHERE order_id=?)),?').bind(refundId,order.id,total,order.id,now),
      db!.prepare("UPDATE billing_orders SET status=CASE WHEN (SELECT COALESCE(SUM(coins),0) FROM billing_refunds WHERE order_id=?)>=coins THEN 'refunded' ELSE 'partially_refunded' END,updated=? WHERE id=?").bind(order.id,now,order.id)
     ]);
    }else{
     const payments=await stripe('invoice_payments?payment[type]=payment_intent&payment[payment_intent]='+encodeURIComponent(objectId(charge.payment_intent))+'&limit=10');
     for(const payment of payments.data||[]){const invoiceId=objectId(payment.invoice),invoice=await db!.prepare('SELECT subscription_id,user_id FROM billing_invoices WHERE id=?').bind(invoiceId).first<{subscription_id:string;user_id:string}>();if(invoice&&charge.amount_refunded===charge.amount){await batch([db!.prepare('UPDATE billing_invoices SET refunded=1 WHERE id=?').bind(invoiceId),db!.prepare('UPDATE billing_subscriptions SET paid_until=COALESCE((SELECT MAX(paid_until) FROM billing_invoices WHERE subscription_id=? AND refunded=0),0),updated=? WHERE id=?').bind(invoice.subscription_id,now,invoice.subscription_id)]);await syncVipMirror(invoice.user_id);}}
    }
   }
   await markEvent(event).run();return response({received:true});
  }catch{return response({error:'Payment processing is pending. Retry this event.'},503);}
 }
 const user=await sessionUser(req,env);
 if(path==='/api/billing/status'&&req.method==='GET'){
  const rows=user&&env.BILLING_READY==='1'?await db!.prepare('SELECT id,product,status,created,cents,currency FROM billing_orders WHERE user_id=? ORDER BY created DESC LIMIT 12').bind(user.id).all!():{results:[]};
  const testUrl=env.BILLING_TEST_CHECKOUT_URL;let testCheckoutUrl:string|undefined;
  if(mode==='disabled'&&testUrl){try{const target=new URL(testUrl);if(target.protocol==='https:'&&target.hostname.endsWith('.workers.dev')&&target.pathname==='/pricing/')testCheckoutUrl=target.href;}catch{/* Invalid configuration stays closed. */}}
  return response({mode,enabled:mode!=='disabled',user:!!user,coins:user?.progress?JSON.parse(user.progress).coins:null,membership:user?await membership(env,user.id):{active:false,until:0,cancelAtPeriodEnd:false},orders:rows.results,...(testCheckoutUrl?{testCheckoutUrl}:{})});
 }
 if(!user)return response({code:'auth',error:'Log in to keep purchases with your account.'},401);
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('X-FolkPlay-Request')!=='1'||req.headers.get('Sec-Fetch-Site')==='cross-site')return response({error:'Open this action from FolkPlay.'},403);
 if(mode==='disabled')return response({code:'not-ready',error:'Purchases are not open yet. Your balance has not changed.'},503);
 try{
  if(path==='/api/billing/portal'){
   const customer=await db!.prepare('SELECT stripe_customer FROM billing_customers WHERE user_id=?').bind(user.id).first<{stripe_customer:string}>();if(!customer)return response({error:'No billing account yet.'},404);
   const latest=await db!.prepare("SELECT id FROM billing_orders WHERE user_id=? AND product='vip-monthly' AND status='paid' ORDER BY created DESC LIMIT 1").bind(user.id).first<{id:string}>();
   const data=new URLSearchParams({customer:customer.stripe_customer,return_url:url.origin+'/account/'+(latest?'?order='+latest.id:'')+'#membership'});if(env.STRIPE_PORTAL_CONFIG?.trim())data.set('configuration',env.STRIPE_PORTAL_CONFIG.trim());
   const portal=await stripe('billing_portal/sessions',data);if(new URL(portal.url).origin!=='https://billing.stripe.com')throw new Error('Invalid portal');return response({url:portal.url});
  }
  if(path==='/api/billing/check-order'){
   const input=await jsonBody(req);if(typeof input.order!=='string'||!validId(input.order))return response({error:'Invalid order.'},400);
   const order=await db!.prepare('SELECT * FROM billing_orders WHERE id=? AND user_id=?').bind(input.order,user.id).first<Order>();if(!order)return response({error:'Order not found.'},404);
   if(order.stripe_session&&(order.status==='pending'||order.product==='vip-monthly'&&order.status==='paid'))await fulfill(order.stripe_session);
   const saved=await db!.prepare('SELECT id,product,status FROM billing_orders WHERE id=? AND user_id=?').bind(order.id,user.id).first();return response({order:saved});
  }
  if(path==='/api/billing/checkout'){
   const input=await jsonBody(req),product=billingProduct(input.product);if(!product||typeof input.id!=='string'||!/^buy-[a-f0-9-]{36}$/.test(input.id))return response({error:'Choose a valid product.'},400);
   if(!user.progress||JSON.parse(user.progress).age!=='accepted')return response({code:'age',error:'Confirm you are 18 or older in the game before purchasing.'},403);
   let previous=await db!.prepare('SELECT * FROM billing_orders WHERE id=?').bind(input.id).first<Order>();if(previous&&(previous.user_id!==user.id||previous.product!==product.id))return response({error:'Order ID conflict.'},409);
   // Another tab has different sessionStorage. Resume this owner's original Plus order.
   if(!previous&&product.kind==='subscription'){
    previous=await db!.prepare("SELECT * FROM billing_orders WHERE user_id=? AND product='vip-monthly' AND status='pending' AND created>? ORDER BY created DESC LIMIT 1").bind(user.id,now-1800000).first<Order>();
    if(previous)input.id=previous.id;
   }
   if(previous?.status&&previous.status!=='pending')return response(['expired','failed'].includes(previous.status)?{code:'new-order',error:'Opening a new checkout.'}:{code:'order-complete',order:previous.id,error:'Checking your completed purchase.'},409);
   if(previous?.stripe_session){const session=await stripe('checkout/sessions/'+previous.stripe_session);if(session.status==='open'&&new URL(session.url).origin==='https://checkout.stripe.com'){
    if(session.billing_address_collection==='required'||session.automatic_tax?.enabled===true){
     // Stripe must expire the unpaid session first; a completed/concurrent payment must never be replaced.
     const expired=await stripe('checkout/sessions/'+previous.stripe_session+'/expire',new URLSearchParams());
     if(expired.status!=='expired')throw new Error('Checkout could not be replaced');
     await db!.prepare("UPDATE billing_orders SET status='expired',updated=? WHERE id=? AND status='pending'").bind(now,previous.id).run();
     return response({code:'replace-order',error:'Opening checkout at the displayed price.'},409);
    }
    return response({url:session.url,order:previous.id});
   }if(session.status==='complete'){await fulfill(previous.stripe_session);return response({code:'order-complete',order:previous.id,error:'Checking your completed purchase.'},409);}await db!.prepare("UPDATE billing_orders SET status='expired',updated=? WHERE id=?").bind(now,previous.id).run();return response({code:'new-order',error:'Opening a new checkout.'},409);}
   const count=await db!.prepare('SELECT COUNT(*) n FROM billing_orders WHERE user_id=? AND created>?').bind(user.id,now-3600000).first<{n:number}>();if(!previous&&(count?.n||0)>=5)return response({error:'Too many checkout attempts. Try again later.'},429);
   const priceId=env[product.priceKey]!.trim(),price=await stripe('prices/'+priceId);if(!price.active||!checkPrice(price,product))return response({error:'This product is temporarily unavailable.'},503);
   let customer=await db!.prepare('SELECT stripe_customer FROM billing_customers WHERE user_id=?').bind(user.id).first<{stripe_customer:string}>();
   if(!customer){const created=await stripe('customers',new URLSearchParams({'metadata[folkplay_user]':user.id}),'folkplay-customer-'+mode+'-'+user.id);await db!.prepare('INSERT OR IGNORE INTO billing_customers(user_id,stripe_customer) VALUES(?,?)').bind(user.id,created.id).run();customer=await db!.prepare('SELECT stripe_customer FROM billing_customers WHERE user_id=?').bind(user.id).first<{stripe_customer:string}>();}
   if(product.kind==='subscription'&&!previous){const subscriptions=await stripe('subscriptions?customer='+customer!.stripe_customer+'&status=all&limit=100');if(subscriptions.data?.some((s:StripeObject)=>!['canceled','incomplete_expired'].includes(s.status)))return response({error:'You already have a subscription. Use Manage subscription.'},409);await db!.prepare("UPDATE billing_orders SET status='expired',updated=? WHERE user_id=? AND product='vip-monthly' AND status='pending' AND created<?").bind(now,user.id,now-1800000).run();if(await db!.prepare("SELECT id FROM billing_orders WHERE user_id=? AND product='vip-monthly' AND status='pending'").bind(user.id).first())return response({error:'A Plus checkout is already pending. Check that order below.'},409);}
   await db!.prepare('INSERT OR IGNORE INTO billing_orders(id,user_id,product,cents,coins,created,updated) VALUES(?,?,?,?,?,?,?)').bind(input.id,user.id,product.id,product.cents,product.coins,now,now).run();
   // Displayed USD prices are the checkout totals; do not enable Stripe Tax or request a tax address.
   const data=new URLSearchParams({mode:product.kind,customer:customer!.stripe_customer,client_reference_id:input.id,'metadata[folkplay_user]':user.id,'metadata[folkplay_product]':product.id,'line_items[0][price]':priceId,'line_items[0][quantity]':'1',success_url:url.origin+'/pricing/?order='+input.id,cancel_url:url.origin+'/pricing/?checkout=cancelled','automatic_tax[enabled]':'false',billing_address_collection:'auto',expires_at:String(Math.floor((previous?.created||now)/1000)+1800)});
   if(product.kind==='subscription')data.set('subscription_data[metadata][folkplay_user]',user.id);
   const session=await stripe('checkout/sessions',data,'folkplay-checkout-'+input.id);if(new URL(session.url).origin!=='https://checkout.stripe.com')throw new Error('Invalid checkout');
   await db!.prepare('UPDATE billing_orders SET stripe_session=?,updated=? WHERE id=? AND user_id=?').bind(session.id,now,input.id,user.id).run();return response({url:session.url,order:input.id});
  }
  return response({error:'Not found.'},404);
 }catch{return response({error:'Payment service is temporarily unavailable. Retry the original order; no coins were deducted.'},503);}
}
