import {DomainError,applyCommand,utcDay} from '../model.js';
import type {Progress,Command,Round} from '../model.js';
import {RULES} from '../rules.js';
import type {AuthEnv,Statement} from './auth.js';
import type {PhysicalResult} from '../game/types.js';
import {replayRankingThrow} from './ranking-physics.js';
export interface RankedRound {id:string;kind:'classic'|'daily';day:string;first_at:number|null;deadline:number|null;throws:number;score:number;hits:number;hard_hits:number;streak:number;vendor_hits:number;state:string}
export type Replay=typeof replayRankingThrow;
export async function rankedRound(env:AuthEnv,user:string,id:string):Promise<RankedRound|null>{
 if(env.RANKING_READY!=='1'||!env.AUTH_DB)return null;
 return env.AUTH_DB.prepare('SELECT * FROM ranking_rounds WHERE id=? AND user_id=?').bind(id,user).first<RankedRound>();
}
async function storedResult(env:AuthEnv,user:string,round:Round,shot:string):Promise<PhysicalResult|null>{
 if(!await rankedRound(env,user,round.id))return null;
 const value=await env.AUTH_DB!.prepare('SELECT result FROM ranking_shots WHERE round_id=? AND shot=?').bind(round.id,shot).first<{result:string}>();
 return value?JSON.parse(value.result):null;
}
export async function authoritativeCommand(env:AuthEnv,user:string,current:Progress,cmd:Command):Promise<Command>{
 if(cmd.type==='throw'&&current.round?.physicsVersion==='rapier-0.21-v11'&&cmd.input?.experience===2&&cmd.input.catchRule!==4)throw new DomainError('rules-changed','Refresh the game to use the updated prize-only catch rule. No ring was used.');
 if(cmd.type==='throw'&&current.round?.boothSeed&&cmd.input?.boothSeed!==current.round.boothSeed)throw new DomainError('layout-changed','The booth layout changed. Reload the game before throwing. No ring was used.');
 if(cmd.type==='throw'&&current.round)return {...cmd,input:{...(cmd.input||{x:0,power:.5}),boothSeed:current.round.challenge?undefined:current.round.boothSeed}};
 if(cmd.type==='expire'&&current.round?.challenge&&current.round.status==='complete')return {type:'leave',discardPending:true};
 if(cmd.type!=='settle'||!current.round||env.RANKING_READY!=='1')return cmd;
 const result=await storedResult(env,user,current.round,cmd.shot);
 return result?{type:'settle',shot:cmd.shot,...result,landings:[{position:result.position,rotation:result.rotation}]}:cmd;
}
export async function settleDailyBeforeLeaving(env:AuthEnv,user:string,current:Progress,cmd:Command,time:number):Promise<Progress>{
 const r=current.round;if(!r?.challenge||!r.pendingShot||!['leave','expire'].includes(cmd.type))return current;
 const result=await storedResult(env,user,r,r.pendingShot);if(!result)throw new DomainError('pending-shot','Resume the original accepted ring before ending this challenge.');
 return applyCommand(current,{type:'settle',shot:r.pendingShot,...result,landings:[{position:result.position,rotation:result.rotation}]},'rank-auto-settle:'+r.pendingShot,Math.min(time,r.challenge.deadline-1));
}
export async function rankingChange(env:AuthEnv,user:string,current:Progress,next:Progress,cmd:Command,time:number,replay:Replay=replayRankingThrow):Promise<Statement[]>{
 if(env.RANKING_READY!=='1'||!env.AUTH_DB?.batch){if(cmd.type==='challenge-start')throw new DomainError('ranking-unavailable','Ranked challenges are temporarily unavailable.');return [];}
 const db=env.AUTH_DB,rows:Statement[]=[],before=current.round,after=next.round;
 const guard='EXISTS(SELECT 1 FROM account_users WHERE id=? AND revision=?)';
 const gated=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args,user,current.revision);
 if((cmd.type==='start'||cmd.type==='challenge-start')&&after?.mode==='classic'){
  const profile=await db.prepare('SELECT user_id FROM ranking_profiles WHERE user_id=?').bind(user).first();
  if(cmd.type==='challenge-start'&&!profile)throw new DomainError('ranking-profile','Choose a public nickname and country on the leaderboard first.');
  if(after.challenge){
   if(await db.prepare("SELECT id FROM ranking_rounds WHERE user_id=? AND kind='daily' AND day=? AND first_at IS NOT NULL").bind(user,utcDay(time)).first())throw new DomainError('daily-used','Your formal challenge for this UTC day has already started. Resume it or return tomorrow.');
  }
  {
   const rate=await db.prepare('SELECT COUNT(*) n FROM ranking_rounds WHERE user_id=? AND created>?').bind(user,time-3600000).first<{n:number}>();
   if((rate?.n||0)>=120)throw new DomainError('rate','Too many new rounds. Resume your current game or try later.');
   rows.push(gated(`INSERT INTO ranking_rounds(id,user_id,kind,day,physics_version,created,updated) SELECT ?,?,?,?,?,?,? WHERE ${guard}`,after.id,user,after.challenge?'daily':'classic',utcDay(time),after.physicsVersion,time,time));
  }
 }
 if(before&&after?.id!==before.id||before&&['leave','expire'].includes(cmd.type)){
  rows.push(gated(`UPDATE ranking_rounds SET state=?,updated=? WHERE id=? AND user_id=? AND ${guard}`,after?.id===before!.id&&after.status==='complete'?'complete':cmd.type==='expire'?'expired':'abandoned',time,before!.id,user));
  if(before!.pendingShot)rows.push(gated(`UPDATE ranking_shots SET settled=? WHERE round_id=? AND shot=? AND settled IS NULL AND ${guard}`,time,before!.id,before!.pendingShot));
 }
 if(!before||!after||before.id!==after.id||!['throw','settle'].includes(cmd.type))return rows;
 let round=await rankedRound(env,user,before.id);
 if(!round&&cmd.type==='throw'&&after.mode==='classic'&&!after.challenge){
  // Attach an already-running account round from before this release. Earlier
  // unverified personal points are not copied into the public score.
  rows.push(gated(`INSERT OR IGNORE INTO ranking_rounds(id,user_id,kind,day,physics_version,created,updated) SELECT ?,?,'classic',?,?,?,? WHERE ${guard}`,after.id,user,utcDay(time),after.physicsVersion,time,time));
  round={id:after.id,kind:'classic',day:utcDay(time),first_at:null,deadline:null,throws:0,score:0,hits:0,hard_hits:0,streak:0,vendor_hits:0,state:'prepared'};
 }
 if(!round)return rows;
 if(cmd.type==='throw'){
  if(round.state==='unverified')return rows;
  const input=after.pendingThrow!;
  if(input.physicsVersion!=='rapier-0.21-v11'||input.experience!==2||![3,4].includes(input.catchRule??0)){
   if(before.challenge)throw new DomainError('result','This challenge requires the current fixed physics version.');
   rows.push(gated(`UPDATE ranking_rounds SET state='unverified',updated=? WHERE id=? AND ${guard}`,time,round.id));return rows;
  }
  if(before.challenge){
   if((round.first_at===null&&round.day!==utcDay(time))||(round.deadline!==null&&time>=round.deadline))throw new DomainError('expired','This daily challenge has ended.');
   const used=await db.prepare("SELECT id FROM ranking_rounds WHERE user_id=? AND day=? AND kind='daily' AND first_at IS NOT NULL AND id<>?").bind(user,round.day,round.id).first();
   if(used)throw new DomainError('daily-used','Today’s formal challenge has already been used.');
  }
  if(!env.ASSETS)throw new DomainError('ranking-unavailable','The score verifier is temporarily unavailable. Your ring has not been accepted.');
  const result=await replay(env.ASSETS,input);input.authoritative=result;
  const hit=result.product!==null||result.target==='vendor-head',head=result.target==='vendor-head';
  const base=head&&round.vendor_hits>=5?0:result.points,hard=!head&&result.points>=5?1:0;
  rows.push(gated(`INSERT INTO ranking_shots(round_id,shot,seq,input,result,accepted,points,hit,hard_hit) SELECT ?,?,?,?,?,?,?,?,? WHERE ${guard}`,round.id,cmd.shot,after.throws,JSON.stringify({...input,authoritative:undefined}),JSON.stringify(result),time,round.kind==='daily'?base:0,round.kind==='daily'&&hit?1:0,round.kind==='daily'?hard:0));
  rows.push(gated(`UPDATE ranking_rounds SET first_at=COALESCE(first_at,?),deadline=CASE WHEN kind='daily' THEN COALESCE(deadline,?+900000) ELSE NULL END,throws=throws+1,score=score+?,hits=hits+?,hard_hits=hard_hits+?,vendor_hits=vendor_hits+?,state='active',updated=? WHERE id=? AND ${guard}`,time,time,round.kind==='daily'?base:0,round.kind==='daily'&&hit?1:0,round.kind==='daily'?hard:0,round.kind==='daily'&&head?1:0,time,round.id));
 }else if(cmd.type==='settle'){
  const shot=await db.prepare('SELECT result,settled FROM ranking_shots WHERE round_id=? AND shot=?').bind(round.id,cmd.shot).first<{result:string;settled:number|null}>();
  if(!shot||shot.settled!==null)return rows;
  const result=JSON.parse(shot.result) as PhysicalResult,head=result.target==='vendor-head',hit=result.product!==null||head,capped=head&&round.vendor_hits>=5;
  const streak=hit?round.streak+1:0,bonus=hit&&!capped?(RULES.scoreProvisional.classicStreakBonuses[Math.min(4,streak-1)]??0):0;
  const points=(capped?0:result.points)+bonus,hard=!head&&result.points>=5?1:0;
  if(round.kind==='classic')rows.push(gated(`UPDATE ranking_rounds SET score=score+?,hits=hits+?,hard_hits=hard_hits+?,streak=?,vendor_hits=vendor_hits+?,state=?,updated=? WHERE id=? AND ${guard}`,points,hit?1:0,hard,streak,head?1:0,after.status,time,round.id));
  else rows.push(gated(`UPDATE ranking_rounds SET state=?,updated=? WHERE id=? AND ${guard}`,after.status,time,round.id));
  rows.push(gated(`UPDATE ranking_shots SET settled=?,points=CASE WHEN ?='classic' THEN ? ELSE points END,hit=?,hard_hit=? WHERE round_id=? AND shot=? AND settled IS NULL AND ${guard}`,time,round.kind,points,hit?1:0,hard,round.id,cmd.shot));
 }
 return rows;
}
