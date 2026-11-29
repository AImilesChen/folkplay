import {sessionUser} from './auth.js';
import type {AuthEnv} from './auth.js';
import {validCountry,publicNickname,RANK_AVATARS,weekStart} from '../ranking.js';
import type {RankingProfile,RankingEntry,RankingPeriod} from '../ranking.js';
import {isExpired,utcDay} from '../model.js';
import type {Progress} from '../model.js';
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
export async function handleLeaderboards(req:Request,env:AuthEnv):Promise<Response|null>{
 const url=new URL(req.url);if(!url.pathname.startsWith('/api/leaderboards'))return null;
 if(env.RANKING_READY!=='1'||!env.AUTH_DB)return json({enabled:false,error:'Leaderboards are temporarily unavailable.'},503);
 const db=env.AUTH_DB,user=await sessionUser(req,env),now=Date.now(),today=utcDay(now);
 if(url.pathname==='/api/leaderboards/profile'&&req.method==='POST'){
  if(!user)return json({code:'auth',error:'Log in to set up your ranking profile.'},401);
  if(req.headers.get('Origin')!==url.origin||req.headers.get('X-FolkPlay-Request')!=='1'||req.headers.get('Sec-Fetch-Site')==='cross-site')return json({error:'Open this action from FolkPlay.'},403);
  let input:Record<string,unknown>;try{const reader=req.body?.getReader();if(!reader)throw Error();let size=0;const chunks:Uint8Array[]=[];while(true){const value=await reader.read();if(value.done)break;size+=value.value.byteLength;if(size>2000){await reader.cancel();throw Error();}chunks.push(value.value);}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}input=JSON.parse(new TextDecoder().decode(bytes));if(!input||Array.isArray(input))throw Error();}catch{return json({error:'Invalid ranking profile.'},400);}
  const nickname=publicNickname(input.nickname),country=input.country,avatar=input.avatar;
  if(!nickname||!validCountry(country)||!RANK_AVATARS.includes(avatar as typeof RANK_AVATARS[number])||typeof input.listed!=='boolean')return json({error:'Use a 2–20 character nickname, a country / region and one of the game avatars.'},400);
  try{
   await db.prepare('INSERT INTO ranking_profiles(user_id,public_id,nickname,nickname_key,country,avatar,listed,created,updated) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname,nickname_key=excluded.nickname_key,country=excluded.country,avatar=excluded.avatar,listed=excluded.listed,updated=excluded.updated').bind(user.id,crypto.randomUUID(),nickname,nickname.toLocaleLowerCase('en-US'),country,avatar,input.listed?1:0,now,now).run();
  }catch{return json({error:'That public nickname is unavailable. Please choose another.'},409);}
  return json({profile:{nickname,country,avatar,listed:input.listed}});
 }
 if(url.pathname!=='/api/leaderboards'||req.method!=='GET')return json({error:'Not found.'},404);
 const period=(url.searchParams.get('period')||'total') as RankingPeriod,country=url.searchParams.get('country')||'',day=url.searchParams.get('day')||today;
 const date=Date.parse(day+'T00:00:00Z'),offset=Number(url.searchParams.get('offset')||0);
 if(!['total','daily','weekly'].includes(period)||country&&!validCountry(country)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(date)||utcDay(date)!==day||day>today||now-date>91*86400000||!Number.isInteger(offset)||offset<0||offset>80||offset%20!==0)return json({error:'Invalid leaderboard filters.'},400);
 const week=weekStart(date),end=utcDay(Date.parse(week+'T00:00:00Z')+7*86400000),kind=period==='total'?'classic':'daily';
 const params:unknown[]=[kind];let filter='';
 if(period==='daily'){filter+=' AND r.day=?';params.push(day);}
 if(period==='weekly'){filter+=' AND r.day>=? AND r.day<?';params.push(week,end);}
 if(country){filter+=' AND p.country=?';params.push(country);}
 const attempts=period==='total'?'SUM(r.throws)':period==='daily'?'20':'140';
 const query=`WITH scores AS (SELECT p.public_id player,p.nickname,p.country,p.avatar,SUM(r.score) score,SUM(r.hits) hits,${attempts} throws,SUM(r.hard_hits) hardHits,CASE WHEN SUM(CASE WHEN r.state='active' AND (r.deadline IS NULL OR r.deadline>${now}) THEN 1 ELSE 0 END)>0 THEN 'active' ELSE 'complete' END state FROM ranking_profiles p JOIN ranking_rounds r ON r.user_id=p.user_id WHERE p.listed=1 AND r.kind=? AND r.first_at IS NOT NULL AND r.state<>'unverified'${filter} GROUP BY p.user_id${period==='total'?' HAVING SUM(r.score)>0':''}), ranked AS (SELECT *,RANK() OVER (ORDER BY score DESC,CAST(hits AS REAL)/NULLIF(throws,0) DESC,hardHits DESC) rank FROM scores)`;
 const entries=(await db.prepare(query+' SELECT * FROM ranked ORDER BY rank,player LIMIT 21 OFFSET ?').bind(...params,offset).all!<RankingEntry>()).results;
 const leaders=offset===0?entries.slice(0,3):(await db.prepare(query+' SELECT * FROM ranked ORDER BY rank,player LIMIT 3').bind(...params).all!<RankingEntry>()).results;
 const count=await db.prepare(query+' SELECT COUNT(*) n FROM ranked').bind(...params).first<{n:number}>();
 const stored=user?await db.prepare('SELECT public_id,nickname,country,avatar,listed FROM ranking_profiles WHERE user_id=?').bind(user.id).first<RankingProfile&{public_id:string;listed:boolean}>():null;
 const profile=stored?{nickname:stored.nickname,country:stored.country,avatar:stored.avatar,listed:!!stored.listed}:null;
 const mine=stored?await db.prepare(query+' SELECT * FROM ranked WHERE player=?').bind(...params,stored.public_id).first<RankingEntry>():null;
 const previous=mine&&mine.rank>1?await db.prepare(query+' SELECT score FROM ranked WHERE rank<? ORDER BY rank DESC,player LIMIT 1').bind(...params,mine.rank).first<{score:number}>():null;
 const attempted=user?await db.prepare("SELECT * FROM ranking_rounds WHERE user_id=? AND kind='daily' AND day=? AND first_at IS NOT NULL LIMIT 1").bind(user.id,today).first<{score:number;throws:number}>():null;
 const progress=user?.progress?JSON.parse(user.progress) as Progress:null;
 const active=!!progress?.round?.challenge&&progress.round.status==='active'&&!isExpired(progress.round,now);
 const cutoff=period==='total'?0:Date.parse((period==='daily'?day:end)+'T00:00:00Z')+(period==='daily'?86400000:0)+900000;
 return json({enabled:true,authenticated:!!user,period,day,week,country,entries:entries.slice(0,20),leaders,more:entries.length>20&&offset<80,offset,players:count?.n||0,profile,mine,gap:mine?previous?Math.max(0,previous.score-mine.score):0:null,cutoff,challenge:user?{available:!attempted,active,started:!!attempted,score:attempted?.score||0,throws:attempted?.throws||0}:null});
}
