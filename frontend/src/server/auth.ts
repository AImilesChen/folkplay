import {coinActivityWrites} from './account-center.js';
import {accountCountry} from './account-country.js';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import type {JWTPayload} from 'jose';
import {applyCommand,DomainError,newProgress,validProgress} from '../model.js';
import type {Command,Progress} from '../model.js';
import {membership} from './membership.js';
import {RULES} from '../rules.js';
import {loginReturnPath,validLoginFlow} from '../auth-navigation.js';
import type {AuthResult} from '../auth-navigation.js';
import {authPopup} from './auth-popup.js';
import {authoritativeCommand,settleDailyBeforeLeaving,rankingChange} from './ranking-store.js';
import type {Replay} from './ranking-store.js';
import type {ReplayAssets} from './ranking-physics.js';

export interface Statement {bind(...values:unknown[]):Statement;first<T=Record<string,unknown>>():Promise<T|null>;all?<T=Record<string,unknown>>():Promise<{results:T[]}>;run():Promise<{meta:{changes:number}}>}
export interface AuthEnv {AUTH_DB?:{prepare(sql:string):Statement;batch?(statements:Statement[]):Promise<unknown[]>};GOOGLE_CLIENT_ID?:string;GOOGLE_CLIENT_SECRET?:string;BILLING_READY?:string;RANKING_READY?:string;ACCOUNT_CENTER_READY?:string;ASSETS?:ReplayAssets}
interface User {id:string;email:string;name:string;progress:string|null;revision:number}
export async function sessionUser(req:Request,env:AuthEnv):Promise<User|null>{
 const raw=cookie(req,cookieName(new URL(req.url),'session'));if(!env.AUTH_DB||!/^[a-f0-9]{64}$/.test(raw))return null;
 return env.AUTH_DB.prepare('SELECT u.id,u.email,u.name,u.progress,u.revision FROM account_sessions s JOIN account_users u ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?').bind(await hash(raw),Date.now()).first<User>();
}
const privateHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:privateHeaders});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export async function hash(value:string):Promise<string>{return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');}
const cookie=(req:Request,key:string)=>req.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(key+'='))?.slice(key.length+1)||'';
const cookieName=(url:URL,kind:string)=>(url.protocol==='https:'?'__Host-':'')+'folkplay_'+kind;
const setCookie=(url:URL,key:string,value:string,age:number)=>`${cookieName(url,key)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol==='https:'?'; Secure':''}`;
const sameSite=(req:Request,url:URL)=>req.headers.get('Origin')===url.origin&&req.headers.get('X-FolkPlay-Request')==='1'&&req.headers.get('Sec-Fetch-Site')!=='cross-site';
const jwks=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export async function verifyGoogle(token:string,clientId:string,nonce:string,key:Parameters<typeof jwtVerify>[1]=jwks):Promise<JWTPayload>{
 const {payload}=await jwtVerify(token,key,{issuer:['https://accounts.google.com','accounts.google.com'],audience:clientId,algorithms:['RS256'],requiredClaims:['sub','iat','exp','nonce'],maxTokenAge:'10m'});
 if(payload.nonce!==nonce||payload.email_verified!==true||typeof payload.email!=='string'||!payload.sub||payload.azp&&payload.azp!==clientId)throw new Error('Invalid identity');
 return payload;
}
export function validImport(value:unknown):value is Progress{
 return validProgress(value)&&value.coins<=1000000&&value.inventory<=1000000&&JSON.stringify(value).length<=400000;
}
async function body(req:Request):Promise<Record<string,unknown>>{
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new DomainError('invalid','Expected JSON.');
 const reader=req.body?.getReader();if(!reader)throw new DomainError('invalid','Missing request.');let size=0;const chunks:Uint8Array[]=[];
 while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>450000){await reader.cancel();throw new DomainError('invalid','The saved record is too large.');}chunks.push(r.value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const parsed=JSON.parse(new TextDecoder().decode(bytes));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new DomainError('invalid','Invalid request.');return parsed;
}
const publicUser=(u:User)=>({id:u.id,email:u.email,name:u.name});
export async function handleAuth(req:Request,env:AuthEnv,deps:{fetch?:typeof fetch;verify?:typeof verifyGoogle;replay?:Replay}={}):Promise<Response|null>{
 const url=new URL(req.url),path=url.pathname,now=Date.now();
 if(!path.startsWith('/api/auth/')&&!path.startsWith('/api/account/'))return null;
 if(url.hostname==='folkplay.org'&&url.protocol!=='https:'){url.protocol='https:';return new Response(null,{status:308,headers:{...privateHeaders,Location:url.href}});}
 if(!env.AUTH_DB)return reply({error:'Account service is temporarily unavailable.'},503);
 const db=env.AUTH_DB,clientId=env.GOOGLE_CLIENT_ID?.trim()||'',clientSecret=env.GOOGLE_CLIENT_SECRET?.trim()||'';
 if(path==='/api/auth/google/start'&&req.method==='GET'){
  if(!clientId||!clientSecret)return reply({error:'Google login is not configured.'},503);
  const state=random(),verifier=random(),nonce=random(),network=await hash(Math.floor(now/3600000)+':'+(req.headers.get('CF-Connecting-IP')||'local'));
  const inserted=await db.prepare('INSERT INTO oauth_attempts(state_hash,verifier,nonce,expires,network) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM oauth_attempts WHERE network=? AND expires>?)<10 AND (SELECT COUNT(*) FROM oauth_attempts WHERE expires>?)<1000').bind(await hash(state),verifier,nonce,now+600000,network,network,now,now).run();
  if(!inserted.meta.changes)return reply({error:'Too many login attempts. Please try again later.'},429);
  const challenge=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const target=new URL('https://accounts.google.com/o/oauth2/v2/auth');for(const [k,v] of Object.entries({client_id:clientId,redirect_uri:url.origin+'/api/auth/google/callback',response_type:'code',scope:'openid email profile',state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}))target.searchParams.set(k,v);
  const returnTo=loginReturnPath(url.searchParams.get('returnTo')),flow=url.searchParams.get('popup')==='1'&&validLoginFlow(url.searchParams.get('flow'))?url.searchParams.get('flow')!:'';
  let context=encodeURIComponent(JSON.stringify({state,returnTo,flow}));
  if(context.length>3500)context=encodeURIComponent(JSON.stringify({state,returnTo:new URL(returnTo,url.origin).pathname,flow}));
  const headers=new Headers({...privateHeaders,Location:target.href});headers.append('Set-Cookie',setCookie(url,'oauth',state,600));headers.append('Set-Cookie',setCookie(url,'oauth_context',context,600));
  return new Response(null,{status:302,headers});
 }
 if(path==='/api/auth/google/callback'&&req.method==='GET'){
  // Diagnostics contain only fixed stage/error codes, never provider tokens or user data.
  let stage='configuration';
  const failed=(reason='unexpected')=>{console.warn(JSON.stringify({event:'oauth_callback_failed',stage,reason}));return finish('failed');};
  let returnTo='/',flow='';
  try{
   const context=JSON.parse(decodeURIComponent(cookie(req,cookieName(url,'oauth_context'))));
   if(/^[a-f0-9]{64}$/.test(context.state)&&context.state===cookie(req,cookieName(url,'oauth'))&&context.state===url.searchParams.get('state')){returnTo=loginReturnPath(context.returnTo);flow=validLoginFlow(context.flow)?context.flow:'';}
  }catch{/* Older login attempts have no return context. */}
  const finish=(status:AuthResult,session?:string)=>{
   const target=new URL(returnTo,url.origin);target.searchParams.set('auth',status);
   const response=flow?authPopup(status,flow,returnTo,random()):new Response(null,{status:302,headers:{...privateHeaders,Location:target.href}});
   // A late callback from a replaced popup must not erase the new attempt's cookies.
   if(!cookie(req,cookieName(url,'oauth'))||url.searchParams.get('state')===cookie(req,cookieName(url,'oauth'))){response.headers.append('Set-Cookie',setCookie(url,'oauth','',0));response.headers.append('Set-Cookie',setCookie(url,'oauth_context','',0));}
   if(session)response.headers.append('Set-Cookie',setCookie(url,'session',session,30*86400));return response;
  };
  try{
   if(!clientId||!clientSecret)return failed('missing_credentials');
   stage='state';
   const state=url.searchParams.get('state')||'',code=url.searchParams.get('code');
   if(!/^[a-f0-9]{64}$/.test(state)||cookie(req,cookieName(url,'oauth'))!==state)return finish('invalid');
   const attempt=await db.prepare('DELETE FROM oauth_attempts WHERE state_hash=? AND expires>? RETURNING verifier,nonce').bind(await hash(state),now).first<{verifier:string;nonce:string}>();
   if(!attempt)return finish('expired');if(url.searchParams.has('error'))return finish('cancelled');if(!code||code.length>4096)return finish('invalid');
   stage='token_exchange';
   const tokenResponse=await (deps.fetch||fetch)('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,code_verifier:attempt.verifier,grant_type:'authorization_code',redirect_uri:url.origin+'/api/auth/google/callback'}),signal:AbortSignal.timeout(15000)});
   if(!tokenResponse.ok){const error=await tokenResponse.json().catch(()=>null) as {error?:string}|null;return failed(['invalid_client','invalid_grant','unauthorized_client','invalid_request'].includes(error?.error||'')?error!.error:'provider_rejected');}
   const token=await tokenResponse.json() as {id_token?:string};if(!token.id_token)return failed('missing_id_token');
   stage='identity_verification';
   const identity=await (deps.verify||verifyGoogle)(token.id_token,clientId,attempt.nonce);
   stage='account_write';
   await db.prepare('INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email,name=excluded.name,updated=excluded.updated').bind(crypto.randomUUID(),identity.sub,String(identity.email).slice(0,320),String(identity.name||'Player').slice(0,120),now,now).run();
   const user=await db.prepare('SELECT id,created FROM account_users WHERE google_sub=?').bind(identity.sub).first<{id:string;created:number}>();if(!user)return failed('missing_user');
   await accountCountry(req,env,user.id,user.created===now?'registration':'first-observed');
   stage='session_write';
   const old=cookie(req,cookieName(url,'session'));if(old)await db.prepare('DELETE FROM account_sessions WHERE token_hash=?').bind(await hash(old)).run();
   const session=random();await db.prepare('INSERT INTO account_sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(await hash(session),user.id,now+30*86400000).run();
   return finish('signed-in',session);
  }catch(error){const code=error&&typeof error==='object'&&'code' in error?String(error.code):'';return failed(['ERR_JWT_EXPIRED','ERR_JWT_CLAIM_VALIDATION_FAILED','ERR_JWS_SIGNATURE_VERIFICATION_FAILED','ERR_JWKS_TIMEOUT','ERR_JWKS_NO_MATCHING_KEY'].includes(code)?code:'unexpected');}
 }
 const raw=cookie(req,cookieName(url,'session')),sessionHash=raw?await hash(raw):'';
 const user=/^[a-f0-9]{64}$/.test(raw)?await db.prepare('SELECT u.id,u.email,u.name,u.progress,u.revision FROM account_sessions s JOIN account_users u ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?').bind(sessionHash,now).first<User>():null;
 if(path==='/api/auth/session'&&req.method==='GET')return reply({user:user?publicUser(user):null,progress:user?.progress?JSON.parse(user.progress):null,membership:user?await membership(env,user.id):null});
 if(!user)return reply({code:'auth',error:'Your login expired. Log in again to continue saving.'},401);
 if(!sameSite(req,url))return reply({code:'forbidden',error:'Open this action from FolkPlay.'},403);
 if(path==='/api/auth/logout'&&req.method==='POST'){
  await db.prepare('DELETE FROM account_sessions WHERE token_hash=?').bind(sessionHash).run();const response=reply({ok:true});response.headers.set('Set-Cookie',setCookie(url,'session','',0));return response;
 }
 try{
  if(path==='/api/account/import'&&req.method==='POST'){
   if(user.progress)return reply({progress:JSON.parse(user.progress),imported:false});
   const input=await body(req),guest=input.progress;if(!validImport(guest))return reply({code:'invalid',error:'The browser record could not be imported. It has not been changed.'},400);
   const progress=structuredClone(guest);delete progress.previewCreditGranted;
   // Imported guest resources are promotional, never purchase records or VIP rights.
   delete progress.daily.loginCoinsGranted;
   delete progress.vipUntil;delete progress.avatarFrame;delete progress.daily.freeRefreshesUsed;
   if(progress.checkin){const c=progress.checkin;c.bonusGranted=Math.min(c.bonusGranted,c.rewardVersion===2?RULES.coins.dailyCheckinFree[c.days-1]!:150);if(c.rewardVersion===2)c.cycleGranted=Math.max(c.bonusGranted,Math.min(c.cycleGranted||0,150));}
   if(progress.round){delete progress.round.challenge;if(progress.round.pendingThrow)delete progress.round.pendingThrow.authoritative;}
   await db.prepare('UPDATE account_users SET progress=?,revision=?,updated=? WHERE id=? AND progress IS NULL').bind(JSON.stringify(progress),progress.revision,now,user.id).run();
   const stored=await db.prepare('SELECT progress FROM account_users WHERE id=?').bind(user.id).first<{progress:string}>();return reply({progress:JSON.parse(stored!.progress),imported:true});
  }
  if(path==='/api/account/command'&&req.method==='POST'){
   const input=await body(req),cmd=input.command as Command,id=input.id;
   if(!cmd||typeof cmd!=='object'||typeof id!=='string'||!/^[\w:-]{1,120}$/.test(id)||!Number.isSafeInteger(input.revision))return reply({code:'invalid',error:'Invalid game action.'},400);
   const allowed=['age','exchange','login','check-in','refresh-booth','avatar-frame','share-start','share-claim','mission','start','challenge-start','leave','settings','throw','checkpoint','settle','expire'];
   if(!allowed.includes(cmd.type))return reply({code:'invalid',error:'Unknown game action.'},400);
   const current=user.progress?JSON.parse(user.progress) as Progress:newProgress(now);
   if(!validProgress(current))return reply({code:'corrupt',error:'The cloud record needs recovery. No changes were made.'},409);
   if(current.receipts.some(r=>r.id===id)){applyCommand(current,cmd,id,now);return reply({progress:current});}
   if(input.revision!==current.revision)return reply({code:'conflict',error:'Progress changed on another device. The latest cloud record has been loaded.',progress:current},409);
   const vip=['login','check-in','refresh-booth','avatar-frame'].includes(cmd.type)?(await membership(env,user.id,now)).active:false;
   const base=await settleDailyBeforeLeaving(env,user.id,current,cmd,now),trusted=await authoritativeCommand(env,user.id,base,cmd);
   const next=applyCommand(base,trusted,id,now,false,vip?RULES.coins.dailyLoginVipTotal:RULES.coins.dailyLoginFree,{member:vip,...(cmd.type==='refresh-booth'?{boothSeed:crypto.getRandomValues(new Uint32Array(1))[0]||1}:{})});
   if(['login','check-in','refresh-booth','avatar-frame'].includes(cmd.type)&&vip)next.vipUntil=(await membership(env,user.id,now)).until;
   const receipt=next.receipts.find(r=>r.id===id);if(receipt)receipt.fingerprint=JSON.stringify(cmd);
   const ranking=await rankingChange(env,user.id,current,next,cmd,now,deps.replay);
   if(!validProgress(next)||JSON.stringify(next).length>400000)return reply({code:'invalid',error:'The game action could not be saved.'},400);
   const save=db.prepare('UPDATE account_users SET progress=?,revision=?,updated=? WHERE id=? AND revision=?').bind(JSON.stringify(next),next.revision,now,user.id,current.revision);
   let saved:{meta:{changes:number}};
   const writes=[...ranking,...coinActivityWrites(env,user.id,current,next,cmd,id,now)];
   if(env.BILLING_READY==='1'&&db.batch&&next.coins<current.coins){
    const paid=(await db.prepare('SELECT COALESCE(SUM(remaining),0) coins FROM billing_grants WHERE user_id=?').bind(user.id).first<{coins:number}>())?.coins||0;
    const spend=Math.max(0,current.coins-next.coins-Math.max(0,current.coins-paid));
    writes.push(db.prepare('WITH allocation AS MATERIALIZED (SELECT order_id,remaining,COALESCE(SUM(remaining) OVER (ORDER BY created,order_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0) prior FROM billing_grants WHERE user_id=?) UPDATE billing_grants SET remaining=(SELECT MAX(0,a.remaining-MAX(0,?-a.prior)) FROM allocation a WHERE a.order_id=billing_grants.order_id) WHERE user_id=? AND EXISTS(SELECT 1 FROM account_users WHERE id=? AND revision=?)').bind(user.id,spend,user.id,user.id,current.revision));
   }
   if(writes.length&&db.batch){const result=await db.batch([...writes,save]);saved=result[result.length-1] as {meta:{changes:number}};}else saved=await save.run();
   if(!saved.meta.changes){const latest=await db.prepare('SELECT progress FROM account_users WHERE id=?').bind(user.id).first<{progress:string}>();return reply({code:'conflict',error:'Progress changed on another device. Please retry after reviewing it.',progress:JSON.parse(latest!.progress)},409);}
   return reply({progress:next});
  }
  return reply({error:'Not found.'},404);
 }catch(error){return error instanceof DomainError?reply({code:error.code,error:error.message},400):reply({code:'unknown',error:'The save result could not be confirmed. Check the original action before retrying.'},503);}
}
export async function cleanAuth(env:AuthEnv):Promise<void>{if(!env.AUTH_DB)return;await env.AUTH_DB.prepare('DELETE FROM oauth_attempts WHERE expires<=?').bind(Date.now()).run();await env.AUTH_DB.prepare('DELETE FROM account_sessions WHERE expires<=?').bind(Date.now()).run();}
