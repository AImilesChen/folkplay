// Separate deployment and D1 database. Never mount this handler in the production Worker.
import {hash,sessionUser} from './auth.js';
import {newProgress} from '../model.js';
import type {BillingEnv} from './billing.js';

type SandboxEnv=BillingEnv&{SANDBOX_ONLY?:string};
const privateHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
export async function handlePaymentSandbox(req:Request,env:SandboxEnv,serve:(req:Request,env:BillingEnv)=>Promise<Response>):Promise<Response>{
 const url=new URL(req.url);
 if(env.SANDBOX_ONLY!=='1'||env.STRIPE_MODE!=='test'||!env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||url.hostname==='folkplay.org')return new Response('Sandbox unavailable',{status:503,headers:privateHeaders});
 if(url.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n',{headers:{...privateHeaders,'Content-Type':'text/plain'}});
 if(url.pathname==='/sitemap.xml')return new Response('Not found',{status:404,headers:privateHeaders});
 // An anonymous sandbox identity is unrelated to Google or production accounts.
 if(url.pathname==='/pricing/'&&req.method==='GET'&&!await sessionUser(req,env)){
  const now=Date.now(),network=await hash((req.headers.get('CF-Connecting-IP')||'local')+':'+Math.floor(now/3600000));
  const allowed=await env.AUTH_DB!.prepare('INSERT INTO sandbox_visits(network,count) VALUES(?,1) ON CONFLICT(network) DO UPDATE SET count=count+1 WHERE count<10 RETURNING count').bind(network).first();
  if(!allowed)return new Response('Too many test sessions. Please try again later.',{status:429,headers:privateHeaders});
  const identity='sandbox-'+crypto.randomUUID(),token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),progress=newProgress(now);
  await env.AUTH_DB!.batch!([
   env.AUTH_DB!.prepare('INSERT INTO account_users VALUES(?,?,?,?,?,?,?,?)').bind(identity,identity,'sandbox@example.test','Sandbox test player',JSON.stringify(progress),progress.revision,now,now),
   env.AUTH_DB!.prepare('INSERT INTO account_sessions VALUES(?,?,?)').bind(await hash(token),identity,now+7*86400000)
  ]);
  return new Response(null,{status:302,headers:{...privateHeaders,Location:url.pathname+url.search,'Set-Cookie':'__Host-folkplay_session='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800'}});
 }
 if(url.pathname.startsWith('/api/auth/google/')||url.pathname==='/api/auth/logout')return Response.json({error:'This sandbox uses a separate test identity. Return to folkplay.org for your Google account.'},{status:403,headers:privateHeaders});
 if(url.pathname==='/'||!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/assets/')&&!url.pathname.startsWith('/styles/')&&!url.pathname.startsWith('/js/')&&url.pathname!=='/pricing/'&&url.pathname!=='/favicon.ico')return Response.redirect('https://folkplay.org'+url.pathname,302);
 const response=await serve(req,env),headers=new Headers(response.headers);
 headers.set('X-Robots-Tag','noindex, nofollow');headers.set('Cache-Control','private, no-store');
 if(url.pathname==='/pricing/'&&response.ok){
  let html=await response.text();
  html=html.replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="noindex,nofollow">');
  html=html.replace(/<body\b[^>]*>/,'$&<aside class="pricing-notice" role="note"><strong>STRIPE TEST SANDBOX | No real charges | Separate test balance</strong><br>Use card 4242 4242 4242 4242 | Expiry 12/34 | CVC 123. Do not enter a real card. <a href="https://folkplay.org/pricing/">Back to FolkPlay</a></aside>');
  return new Response(html,{status:response.status,headers});
 }
 return new Response(response.body,{status:response.status,headers});
}
