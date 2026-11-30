import {accountCountry} from './account-country.js';
import {activeFrame} from '../member-perks.js';
import {sessionUser} from './auth.js';
import type {AuthEnv,Statement} from './auth.js';
import {utcDay,validProgress} from '../model.js';
import type {Progress,Command} from '../model.js';
import {maskedEmail} from '../account-center.js';
import type {AccountDashboard,CoinActivity,ChallengeHistory} from '../account-center.js';
import {rankingQuery} from './ranking-query.js';
import type {RankingPeriod,RankingProfile,RankingEntry} from '../ranking.js';
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
export function coinActivityWrites(env:AuthEnv,userId:string,current:Progress,next:Progress,cmd:Command,id:string,now:number):Statement[]{
 if(env.ACCOUNT_CENTER_READY!=='1'||!env.AUTH_DB?.batch||current.coins===next.coins)return [];
 const kind=cmd.type==='exchange'?'ring-exchange':cmd.type==='login'?'daily-login':cmd.type==='check-in'?'progressive-check-in':cmd.type==='mission'?'daily-task':cmd.type==='share-claim'?'social-share':cmd.type==='start'?'round-entry':cmd.type;
 return [env.AUTH_DB.prepare('INSERT INTO coin_activity(user_id,operation,kind,delta_coins,coins_after,created) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM account_users WHERE id=? AND revision=?) ON CONFLICT(user_id,operation) DO NOTHING').bind(userId,id,kind,next.coins-current.coins,next.coins,now,userId,current.revision)];
}
export async function handleAccountCenter(req:Request,env:AuthEnv):Promise<Response|null>{
 if(new URL(req.url).pathname!=='/api/account/dashboard')return null;
 if(req.method!=='GET')return json({error:'Method not allowed.'},405);
 if(env.ACCOUNT_CENTER_READY!=='1'||!env.AUTH_DB)return json({error:'Account overview is temporarily unavailable. Please retry.'},503);
 const user=await sessionUser(req,env);if(!user)return json({error:'Log in to view your account.'},401);
 let progress:Progress;try{progress=JSON.parse(user.progress||'null');if(!validProgress(progress))throw Error();}catch{return json({error:'Your cloud save is not ready. Reconnect your account to retry.'},409);}
 const db=env.AUTH_DB;
 const saved=await db.prepare('SELECT updated FROM account_users WHERE id=? AND revision=?').bind(user.id,progress.revision).first<{updated:number}>();
 if(!saved)return json({error:'Your save changed while loading. Please check sync again.'},409);
 const detectedCountry=await accountCountry(req,env,user.id);
 let profile:RankingProfile|null=null;const ranks:AccountDashboard['ranks']={total:null,daily:null,weekly:null};let challenges:ChallengeHistory[]=[];
 if(env.RANKING_READY==='1'){
  const stored=await db.prepare('SELECT public_id,nickname,country,avatar,listed FROM ranking_profiles WHERE user_id=?').bind(user.id).first<RankingProfile&{public_id:string}>();
  if(stored){profile={nickname:stored.nickname,country:stored.country,avatar:stored.avatar,listed:!!stored.listed,frame:activeFrame(progress)};
   if(profile.listed)await Promise.all((['total','daily','weekly'] as RankingPeriod[]).map(async period=>{const {query,params}=rankingQuery(period,utcDay(Date.now()),'',Date.now());ranks[period]=await db.prepare(query+' SELECT * FROM ranked WHERE player=?').bind(...params,stored.public_id).first<RankingEntry>();}));
  }
  challenges=(await db.prepare("SELECT id,day,score,hits,throws,state,deadline FROM ranking_rounds WHERE user_id=? AND kind='daily' AND first_at IS NOT NULL ORDER BY day DESC LIMIT 20").bind(user.id).all!<ChallengeHistory>()).results;
 }
 let activity=(await db.prepare('SELECT operation id,kind,delta_coins delta,coins_after balance,created at FROM coin_activity WHERE user_id=? ORDER BY created DESC,operation DESC LIMIT 30').bind(user.id).all!<CoinActivity>()).results;
 if(env.BILLING_READY==='1'){
  const purchases=(await db.prepare("SELECT order_id id,'coin-pack' kind,coins delta,NULL balance,created at FROM billing_grants WHERE user_id=? ORDER BY created DESC LIMIT 30").bind(user.id).all!<CoinActivity>()).results;
  activity=[...activity,...purchases].sort((a,b)=>b.at-a.at).slice(0,30);
 }
 const verifiedClassicPoints=env.RANKING_READY==='1'?(await db.prepare("SELECT COALESCE(SUM(score),0) score FROM ranking_rounds WHERE user_id=? AND kind='classic' AND first_at IS NOT NULL AND state<>'unverified'").bind(user.id).first<{score:number}>())?.score??0:null;
 const data:AccountDashboard={user:{id:user.id,name:user.name,emailMasked:maskedEmail(user.email)},progress,updatedAt:saved?.updated||0,detectedCountry,verifiedClassicPoints,profile,ranks,challenges,activity};
 return json(data);
}
