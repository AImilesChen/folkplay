import {loyaltyStatus,validFrame} from './member-perks.js';
import type {AvatarFrame} from './member-perks.js';
import {validBoothSeed} from './game/booth-layout.js';
import {shotSeed} from './game/shower-pattern.js';
import {validExperience} from './game/play-space.js';
import { RULES } from './rules.js';
import { productById } from './catalog.js';
import type {PendingThrow,LaunchInput} from './game/types.js';
import {PHYSICS_VERSION} from './game/types.js';
import type {PhysicsVersion} from './game/types.js';
import type {RingOutcome,RingLanding} from './game/types.js';
import {isSpecial,isClearing,SPECIAL_RULES,SPECIAL_TARGETS} from './special-modes.js';
import {archiveRound,emptyScoreBook,scoreBookFor,settledCount,validScoreBook} from './score-book.js';
import type {ScoreBook} from './score-book.js';
export type Mode='classic'|'clear'|'shower'|'magic';
export type Age='unknown'|'accepted'|'denied';
export interface Settings { sound:boolean; volume:number; subtitles:boolean; quality:'auto'|'low'|'high'; reduceMotion:boolean }
export interface Award {base:number;bonus:number;total:number;kind:'product'|'vendor'|'miss';streak:number;headCapped:boolean}
export interface ChallengeMeta {day:string;firstAt:number;deadline:number}
export interface Round { boothSeed?:number; challenge?:ChallengeMeta; id:string; mode:Mode; createdAt:number; ringsLeft:number; throws:number; settledThrows?:number; hits:number; score:number; lastShot:string|null; pendingShot:string|null; pendingThrow?:PendingThrow|null; catches:string[]; status:'active'|'complete'|'expired'|'abandoned';physicsVersion?:PhysicsVersion;streak?:number;bestStreak?:number;vendorHits?:number;vendorScoredHits?:number;lastAward?:Award;cleared?:string[];finishedAt?:number;ringScale?:number;landedRings?:RingLanding[] }
export interface Daily { day:string; loginClaimed:boolean; throws:number; rounds:number; missions:string[];shareStarted?:boolean;shareClaimed?:boolean;loginCoinsGranted?:number;freeRefreshesUsed?:number }
export interface Receipt { id:string; fingerprint:string; kind:string; at:number }
export interface SpecialBest {score:number;rings:number;elapsedMs:number}
export interface Progress { checkin?:{lastDay:string;days:number;bonusGranted:number;rewardVersion?:2;cycleGranted?:number};boothSeed?:number;avatarFrame?:AvatarFrame; version:1; revision:number; age:Age; coins:number; inventory:number; round:Round|null; collection:Record<string,number>; daily:Daily; settings:Settings; receipts:Receipt[];scoreBook?:ScoreBook;previewCreditGranted?:boolean;vipUntil?:number;specialBests?:Partial<Record<'clear'|'shower'|'magic',SpecialBest>> }
export type Command =
 | {type:'preview-credit';initial?:boolean}
 | {type:'age'; value:'accepted'|'denied'}
 | {type:'exchange'; pack:'rings-20'|'rings-100'}
 | {type:'login'}
 | {type:'check-in'}
 | {type:'refresh-booth';expectedCost?:number}
 | {type:'avatar-frame';frame:AvatarFrame}
 | {type:'share-start'}
 | {type:'share-claim';confirmed:true}
 | {type:'mission'; mission:string}
 | {type:'start'; mode:Mode;pack?:'rings-20'|'rings-100';replaceRound?:boolean}
 | {type:'challenge-start';replaceRound?:boolean}
 | {type:'leave';discardPending?:boolean}
 | {type:'settings'; value:Settings}
 | {type:'throw'; shot:string; input?:LaunchInput}
 | {type:'checkpoint';shot:string;step:number}
 | {type:'settle'; shot:string; product:string|null; points:number;target?:'vendor-head';outcomes?:RingOutcome[];landings?:RingLanding[]}
 | {type:'expire'};
export class DomainError extends Error { constructor(public code:string,message:string){super(message);this.name='DomainError';} }
export const utcDay=(time:number)=>new Date(time).toISOString().slice(0,10);
export const newDaily=(time:number):Daily=>({day:utcDay(time),loginClaimed:false,throws:0,rounds:0,missions:[],shareStarted:false,shareClaimed:false});
export function newProgress(time=Date.now(),reduceMotion=false):Progress {
 return {version:1,revision:0,age:'unknown',coins:RULES.coins.newPlayer,inventory:0,round:null,collection:{},scoreBook:emptyScoreBook(),daily:newDaily(time),settings:{sound:true,volume:70,subtitles:true,quality:'auto',reduceMotion},receipts:[]};
}
export function dailyAt(state:Progress,time:number):Daily {return state.daily.day===utcDay(time)?state.daily:newDaily(time);}
export function isExpired(round:Round|null,time:number):boolean {return !!round&&round.status==='active'&&(round.challenge?(round.challenge.firstAt>0?time>=round.challenge.deadline:round.challenge.day!==utcDay(time)):time-round.createdAt>=RULES.round.restoreHours*3600000);}
function integer(n:unknown):n is number {return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;}
function validLanding(v:RingLanding):boolean{
 if(!v||!v.position||!v.rotation)return false;
 const values=[...Object.values(v.position),...Object.values(v.rotation)];
 return (v.scale===undefined||(Number.isFinite(v.scale)&&v.scale>=.75&&v.scale<=3))&&values.length===7&&values.every(n=>Number.isFinite(n)&&Math.abs(n)<100)&&Math.abs(Math.hypot(v.rotation.x,v.rotation.y,v.rotation.z,v.rotation.w)-1)<.01;
}
export function validSettings(v:unknown):v is Settings {
 if(!v||typeof v!=='object')return false;const s=v as Settings;
 return typeof s.sound==='boolean'&&integer(s.volume)&&s.volume<=100&&typeof s.subtitles==='boolean'&&['auto','low','high'].includes(s.quality)&&typeof s.reduceMotion==='boolean';
}
export function validProgress(v:unknown):v is Progress {
 if(!v||typeof v!=='object')return false;const s=v as Progress;
 if(s.version!==1||!integer(s.revision)||!['unknown','accepted','denied'].includes(s.age)||!integer(s.coins)||!integer(s.inventory)||!validSettings(s.settings))return false;
 if(!s.daily||!/^\d{4}-\d{2}-\d{2}$/.test(s.daily.day)||!integer(s.daily.throws)||!integer(s.daily.rounds)||typeof s.daily.loginClaimed!=='boolean'||!Array.isArray(s.daily.missions)||!s.daily.missions.every(x=>RULES.coins.missions.some(m=>m.id===x)))return false;
 if((s.daily.shareStarted!==undefined&&typeof s.daily.shareStarted!=='boolean')||(s.daily.shareClaimed!==undefined&&typeof s.daily.shareClaimed!=='boolean')||(s.daily.shareClaimed&&!s.daily.shareStarted))return false;
 // Preserve the former 100-coin grants when loading historical progress.
 if(s.daily.loginCoinsGranted!==undefined&&(![RULES.coins.dailyLoginFree,100,RULES.coins.dailyLoginVipTotal].includes(s.daily.loginCoinsGranted)||!s.daily.loginClaimed))return false;
 if(!s.collection||typeof s.collection!=='object'||Array.isArray(s.collection)||!Object.entries(s.collection).every(([id,n])=>!!productById(id)&&integer(n)))return false;
 if(!Array.isArray(s.receipts)||s.receipts.length>100||!s.receipts.every(r=>r&&typeof r.id==='string'&&r.id.length<=120&&typeof r.fingerprint==='string'&&typeof r.kind==='string'&&integer(r.at)))return false;
 if(s.previewCreditGranted!==undefined&&typeof s.previewCreditGranted!=='boolean')return false;
 if(s.vipUntil!==undefined&&!integer(s.vipUntil))return false;
 if(s.boothSeed!==undefined&&!validBoothSeed(s.boothSeed))return false;
 if(s.avatarFrame!==undefined&&!validFrame(s.avatarFrame))return false;
 if(s.daily.freeRefreshesUsed!==undefined&&(!integer(s.daily.freeRefreshesUsed)||s.daily.freeRefreshesUsed>RULES.refresh.vipFreePerUtcDay))return false;
 if(s.checkin){const c=s.checkin;if(!/^\d{4}-\d{2}-\d{2}$/.test(c.lastDay)||!integer(c.days)||c.days<1||c.days>7||!integer(c.bonusGranted))return false;
  if(c.rewardVersion===undefined){if(![0,150,200].includes(c.bonusGranted)||(c.days<7&&c.bonusGranted!==0))return false;}
  else if(c.rewardVersion!==2||!integer(c.cycleGranted)||c.cycleGranted<c.bonusGranted||c.cycleGranted>220)return false;
 }

 if(s.scoreBook!==undefined&&!validScoreBook(s.scoreBook))return false;
 if(s.specialBests&&(!Object.entries(s.specialBests).every(([mode,b])=>isSpecial(mode)&&b&&integer(b.score)&&integer(b.rings)&&integer(b.elapsedMs))))return false;
 const r=s.round;if(r===null)return true;
 if(!r||typeof r!=='object')return false;
 if(r.boothSeed!==undefined&&(!validBoothSeed(r.boothSeed)||r.mode!=='classic'||!!r.challenge))return false;
 if(r.challenge&&(r.mode!=='classic'||!/^\d{4}-\d{2}-\d{2}$/.test(r.challenge.day)||!integer(r.challenge.firstAt)||!integer(r.challenge.deadline)||(r.challenge.firstAt===0?r.challenge.deadline!==0:r.challenge.deadline!==r.challenge.firstAt+900000)))return false;
 if(r.settledThrows!==undefined&&(!integer(r.settledThrows)||r.settledThrows>r.throws||r.hits>r.settledThrows))return false;
 if(r.physicsVersion!==undefined&&!['rapier-0.21-v1','rapier-0.21-v3','rapier-0.21-v4','rapier-0.21-v5','rapier-0.21-v6','rapier-0.21-v7','rapier-0.21-v8','rapier-0.21-v9','rapier-0.21-v10','rapier-0.21-v11'].includes(r.physicsVersion))return false;
 for(const key of ['streak','bestStreak','vendorHits','vendorScoredHits'] as const)if(r[key]!==undefined&&!integer(r[key]))return false;
 if((r.vendorScoredHits??0)>5||(r.vendorScoredHits??0)>(r.vendorHits??0))return false;
 if(r.lastAward&&(!integer(r.lastAward.base)||r.lastAward.base>(isSpecial(r.mode)?1000:8)||!integer(r.lastAward.bonus)||r.lastAward.bonus>3||r.lastAward.total!==r.lastAward.base+r.lastAward.bonus||!integer(r.lastAward.streak)||!['product','vendor','miss'].includes(r.lastAward.kind)||typeof r.lastAward.headCapped!=='boolean'))return false;
 if(r.landedRings!==undefined&&(!Array.isArray(r.landedRings)||r.landedRings.length>r.throws||(r.mode==='shower'&&r.landedRings.length%10!==0)||!r.landedRings.every(validLanding)))return false;
 if(r.finishedAt!==undefined&&(!integer(r.finishedAt)||r.finishedAt<r.createdAt))return false;
 if(isSpecial(r.mode)&&(!Array.isArray(r.cleared)||new Set(r.cleared).size!==r.cleared.length||!r.cleared.every(id=>SPECIAL_TARGETS.some(t=>t.id===id))))return false;
 if(r.ringScale!==undefined&&(r.mode!=='magic'||!Number.isFinite(r.ringScale)||r.ringScale<SPECIAL_RULES.magic.minScale||r.ringScale>SPECIAL_RULES.magic.maxScale))return false;
 if(r.pendingThrow&&!validExperience(r.pendingThrow))return false;
 if(r.pendingThrow?.showerPattern!==undefined&&(r.mode!=='shower'||![1,2,3].includes(r.pendingThrow.showerPattern)))return false;
 if(r.pendingThrow?.showerPattern===3&&r.pendingThrow.scatterSeed===undefined)return false;
 if(r.pendingThrow?.ringScale!==undefined&&(r.mode!=='magic'||!Number.isFinite(r.pendingThrow.ringScale)||r.pendingThrow.ringScale<SPECIAL_RULES.magic.minScale||r.pendingThrow.ringScale>SPECIAL_RULES.magic.maxScale))return false;
 if(r.pendingThrow&&(!Number.isFinite(r.pendingThrow.x)||Math.abs(r.pendingThrow.x)>1||!Number.isFinite(r.pendingThrow.power)||r.pendingThrow.power<0||r.pendingThrow.power>1||!integer(r.pendingThrow.step)||r.pendingThrow.step>2160||r.pendingThrow.shot!==r.pendingShot||!['rapier-0.21-v1','rapier-0.21-v3','rapier-0.21-v4','rapier-0.21-v5','rapier-0.21-v6','rapier-0.21-v7','rapier-0.21-v8','rapier-0.21-v9','rapier-0.21-v10','rapier-0.21-v11'].includes(r.pendingThrow.physicsVersion)))return false;
 return !!r&&typeof r.id==='string'&&['classic','clear','shower','magic'].includes(r.mode)&&integer(r.createdAt)&&integer(r.ringsLeft)&&integer(r.throws)&&integer(r.hits)&&r.hits<=r.throws&&integer(r.score)&&Array.isArray(r.catches)&&r.catches.every(id=>!!productById(id))&&(r.pendingShot===null||typeof r.pendingShot==='string')&&(r.lastShot===null||typeof r.lastShot==='string')&&['active','complete','expired','abandoned'].includes(r.status)&&(isClearing(r.mode)?r.ringsLeft===0:r.ringsLeft+r.throws===(r.mode==='shower'?SPECIAL_RULES.shower.rings:RULES.rings.classicPerRound));
}
export function applyCommand(previous:Progress,cmd:Command,id:string,time:number,allowPreviewCredit=false,dailyLoginCoins:number=RULES.coins.dailyLoginFree,perks:{member?:boolean;boothSeed?:number}={}):Progress {
 if(!id||id.length>120||!Number.isSafeInteger(time)||time<0)throw new DomainError('invalid','Invalid operation.');
 const fingerprint=JSON.stringify(cmd);const prior=previous.receipts.find(r=>r.id===id);
 if(prior){if(prior.fingerprint!==fingerprint)throw new DomainError('id-conflict','This request ID belongs to a different action.');return previous;}
 const s=structuredClone(previous);s.daily=dailyAt(s,time);s.scoreBook=scoreBookFor(s);
 if(cmd.type==='preview-credit'&&!allowPreviewCredit)throw new DomainError('preview-only','Test coins are only available in a local playtest.');
 if(cmd.type!=='age'&&cmd.type!=='settings'&&cmd.type!=='preview-credit'&&s.age!=='accepted')throw new DomainError('age','Confirm that you are 18 or older first.');
 if(isExpired(s.round,time)&&!['expire','settings','avatar-frame','age','leave','preview-credit'].includes(cmd.type)&&!(s.round?.challenge&&cmd.type==='settle'))throw new DomainError('expired','This round has expired. Check its saved record first.');
 switch(cmd.type){
 case 'preview-credit':if(cmd.initial&&s.previewCreditGranted)return previous;s.coins+=5000;s.previewCreditGranted=true;break;
 case 'age':s.age=cmd.value;break;
 case 'exchange':{
  const pack=RULES.rings.packages.find(p=>p.id===cmd.pack);if(!pack)throw new DomainError('invalid','Choose a ring pack.');
  if(s.coins<pack.coins)throw new DomainError('coins-low','Not enough coins for this pack.');
  s.coins-=pack.coins;s.inventory+=pack.rings;break;
 }
 case 'login':{
  if(dailyLoginCoins!==RULES.coins.dailyLoginFree&&dailyLoginCoins!==RULES.coins.dailyLoginVipTotal)throw new DomainError('invalid','Invalid login entitlement.');
  const granted=s.daily.loginCoinsGranted??(s.daily.loginClaimed?50:0),difference=Math.max(0,dailyLoginCoins-granted);
  if(!difference)throw new DomainError('claimed','Your login coins have already been claimed for this UTC day.');
  s.daily.loginClaimed=true;s.daily.loginCoinsGranted=Math.max(granted,dailyLoginCoins);s.coins+=difference;break;
 }
 case 'check-in':{
  const loyalty=loyaltyStatus(s,time,perks.member===true);
  if(!loyalty.ready)throw new DomainError('claimed','Your check-in coins have already been claimed for this UTC day.');
  s.checkin={lastDay:utcDay(time),days:loyalty.nextDays,bonusGranted:(loyalty.same?s.checkin!.bonusGranted:0)+loyalty.ready,rewardVersion:2,cycleGranted:loyalty.cycleGranted+loyalty.ready};
  s.coins+=loyalty.ready;break;
 }
 case 'avatar-frame':{
  if(!validFrame(cmd.frame))throw new DomainError('invalid','Choose an available avatar frame.');
  if(cmd.frame!=='none'&&!perks.member)throw new DomainError('plus-required','An active Plus membership is required for this frame.');
  s.avatarFrame=cmd.frame;break;
 }
 case 'refresh-booth':{
  if(s.round?.status==='active')throw new DomainError('round-active','Finish or end this round before refreshing. Daily challenges cannot be refreshed.');
  const free=perks.member&&(s.daily.freeRefreshesUsed||0)<RULES.refresh.vipFreePerUtcDay;
  if(cmd.expectedCost!==undefined&&cmd.expectedCost!==(free?0:RULES.refresh.coins))throw new DomainError('refresh-quote','Refresh availability changed. Check your membership and try again.');
  if(!free&&s.coins<RULES.refresh.coins)throw new DomainError('coins-low','A booth refresh needs 10 coins.');
  if(free)s.daily.freeRefreshesUsed=(s.daily.freeRefreshesUsed||0)+1;else s.coins-=RULES.refresh.coins;
  let seed=perks.boothSeed;if(!validBoothSeed(seed)||seed===0){seed=2166136261;for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;seed=seed||1;}
  if(seed===s.boothSeed)seed=(seed%4294967295)+1;
  s.boothSeed=seed;break;
 }
 case 'share-start':s.daily.shareStarted=true;break;
 case 'share-claim':
  if(s.daily.shareClaimed)throw new DomainError('claimed','Your sharing reward has already been claimed for this UTC day.');
  if(!s.daily.shareStarted||cmd.confirmed!==true)throw new DomainError('task-locked','Share the game, then confirm that you posted it.');
  s.daily.shareClaimed=true;s.coins+=RULES.coins.dailyShare;break;
 case 'mission':{
  const m=RULES.coins.missions.find(m=>m.id===cmd.mission);if(!m)throw new DomainError('invalid','Unknown task.');
  if(s.daily.missions.includes(m.id))throw new DomainError('claimed','This task reward has already been claimed.');
  const ready=m.id==='throws-10'?s.daily.throws>=10:s.daily.rounds>=(m.id==='rounds-1'?1:2);
  if(!ready)throw new DomainError('task-locked','Complete the Classic Toss task first.');s.daily.missions.push(m.id);s.coins+=m.coins;break;
 }
 case 'start':{
  if(cmd.mode!=='classic'&&!isSpecial(cmd.mode))throw new DomainError('mode','This game mode is unavailable.');
  if(s.round?.status==='active'&&!cmd.replaceRound)throw new DomainError('round-active','Resume or leave the current round first.');
  if(s.round)archiveRound(s.scoreBook,s.round,s.round.status==='active'?'abandoned':s.round.status,time);
  if(cmd.pack!==undefined){
   if(cmd.mode!=='classic')throw new DomainError('invalid','Ring packs are for Classic Toss.');
   const pack=RULES.rings.packages.find(p=>p.id===cmd.pack);if(!pack)throw new DomainError('invalid','Choose a ring pack.');
   if(s.coins<pack.coins)throw new DomainError('coins-low','Not enough coins for this pack.');
   s.coins-=pack.coins;s.inventory+=pack.rings;
  }
  const n=cmd.mode==='classic'?RULES.rings.classicPerRound:cmd.mode==='shower'?SPECIAL_RULES.shower.rings:0;
  if(isSpecial(cmd.mode)){const price=SPECIAL_RULES[cmd.mode].coins;if(s.coins<price)throw new DomainError('coins-low',`This mode needs ${price} coins.`);s.coins-=price;}
  if(cmd.mode==='classic'){if(s.inventory<n)throw new DomainError('rings-low','Classic Toss needs 20 inventory rings.');s.inventory-=n;}
  s.round={id,mode:cmd.mode,createdAt:time,ringsLeft:n,throws:0,hits:0,score:0,lastShot:null,pendingShot:null,catches:[],status:'active',physicsVersion:PHYSICS_VERSION,...(cmd.mode==='classic'&&s.boothSeed?{boothSeed:s.boothSeed}:{}),streak:0,bestStreak:0,vendorHits:0,vendorScoredHits:0,...(isSpecial(cmd.mode)?{cleared:[]}: {})};break;
 }
 case 'challenge-start':{
  if(s.round?.status==='active'&&!cmd.replaceRound)throw new DomainError('active-round','Finish or end your current round first.');
  if(s.round?.pendingShot)throw new DomainError('pending-shot','Let the current ring settle first.');
  if(s.round)archiveRound(s.scoreBook,s.round,s.round.status==='active'?'abandoned':s.round.status,time);
  s.round={id,mode:'classic',createdAt:time,ringsLeft:20,throws:0,hits:0,score:0,lastShot:null,pendingShot:null,catches:[],status:'active',physicsVersion:PHYSICS_VERSION,streak:0,bestStreak:0,vendorHits:0,vendorScoredHits:0,challenge:{day:utcDay(time),firstAt:0,deadline:0}};break;
 }
 case 'leave':if(s.round?.status==='active'){if(s.round.pendingShot&&!cmd.discardPending)throw new DomainError('pending-shot','Wait for the current throw to be confirmed.');s.round.settledThrows=settledCount(s.round);s.round.pendingShot=null;s.round.pendingThrow=null;s.round.status='abandoned';s.round.finishedAt=time;archiveRound(s.scoreBook,s.round,'abandoned',time);}break;
 case 'expire':if(!isExpired(s.round,time))throw new DomainError('not-expired','This round can still be resumed.');s.round!.settledThrows=settledCount(s.round!);s.round!.pendingShot=null;s.round!.pendingThrow=null;s.round!.status='expired';s.round!.finishedAt=time;archiveRound(s.scoreBook,s.round!,'expired',time);break;
 case 'settings':if(!validSettings(cmd.value))throw new DomainError('invalid','Invalid settings.');s.settings=structuredClone(cmd.value);break;
 case 'throw':{
  const r=s.round;if(!r||r.status!=='active')throw new DomainError('round','Start a round first.');
  if(!cmd.shot||r.pendingShot||r.lastShot===cmd.shot)throw new DomainError('pending-shot','Only one unsettled ring is allowed.');
  const count=r.mode==='shower'?SPECIAL_RULES.shower.perThrow:1;
  if(!isClearing(r.mode)){if(r.ringsLeft<count)throw new DomainError('no-rings','No rings left in this round.');r.ringsLeft-=count;}
  const input=r.challenge?{x:cmd.input?.x??0,power:cmd.input?.power??.5,experience:2 as const,catchRule:4 as const,vendorMotion:{from:0,to:0}}:{...(cmd.input??{x:0,power:.5})};if(!Number.isFinite(input.x)||Math.abs(input.x)>1||!Number.isFinite(input.power)||input.power<0||input.power>1)throw new DomainError('input','Invalid throw input.');
  if(r.boothSeed)input.boothSeed=r.boothSeed;else delete input.boothSeed;
  if(!validExperience(input))throw new DomainError('input','Invalid saved motion.');
  if(input.showerPattern!==undefined&&(r.mode!=='shower'||![2,3].includes(input.showerPattern)))throw new DomainError('input','Invalid shower pattern.');
  if(input.ringScale!==undefined&&(r.mode!=='magic'||!Number.isFinite(input.ringScale)||input.ringScale<SPECIAL_RULES.magic.minScale||input.ringScale>SPECIAL_RULES.magic.maxScale))throw new DomainError('input','Invalid ring size.');
  if(r.mode==='magic')r.ringScale=input.ringScale??1;
  if(r.challenge&&r.challenge.firstAt===0){r.challenge.firstAt=time;r.challenge.deadline=time+900000;}
  r.throws+=count;r.pendingShot=cmd.shot;r.pendingThrow={...input,...(r.mode==='shower'?{showerPattern:3 as const,scatterSeed:shotSeed(cmd.shot),catchRule:(r.physicsVersion===PHYSICS_VERSION?4:3) as 3|4}:{}),shot:cmd.shot,step:0,physicsVersion:r.physicsVersion??'rapier-0.21-v1'};if(r.mode==='classic'&&!r.challenge)s.daily.throws++;break;
 }
 case 'checkpoint':{const r=s.round;if(!r||!r.pendingThrow||r.pendingShot!==cmd.shot||!integer(cmd.step)||cmd.step<r.pendingThrow.step||cmd.step>2160)throw new DomainError('checkpoint','Invalid original-throw checkpoint.');r.pendingThrow.step=cmd.step;break;}
 case 'settle':{
  const r=s.round;if(!r||r.status!=='active'||r.pendingShot!==cmd.shot)throw new DomainError('shot','This result does not match an unsettled throw.');
  if(cmd.landings){const count=r.mode==='shower'?10:1;if(cmd.landings.length!==count||!cmd.landings.every(validLanding))throw new DomainError('result','Invalid landed rings.');r.landedRings=[...(r.landedRings??[]),...structuredClone(cmd.landings)];}
  if(isSpecial(r.mode)){
   const outcomes=cmd.outcomes;
   if(!Array.isArray(outcomes)||outcomes.length!==(r.mode==='shower'?10:1))throw new DomainError('result','Invalid ring batch.');
   let points=0,hitRings=0;
   for(const outcome of outcomes){
    if(!outcome||!Array.isArray(outcome.catches)||outcome.catches.length>(r.mode==='magic'?41:1))throw new DomainError('result','Invalid ring catches.');
    const seen=new Set<string>();let hit=false;
    for(const c of outcome.catches){
     const head=c.target==='vendor-head',slot=SPECIAL_TARGETS.find(t=>t.id===c.instance);
     const key=head?'vendor-head':c.instance;
     if(!key||seen.has(key)||(head?(c.product!==null||c.points!==3):(!slot||slot.product!==c.product||slot.points!==c.points)))throw new DomainError('result','Invalid target catch.');
     seen.add(key);
     if(head){
      if(isClearing(r.mode)&&(r.vendorHits??0)>=5)continue;
      r.vendorHits=(r.vendorHits??0)+1;
      if((r.vendorScoredHits??0)<5){points+=3;r.vendorScoredHits=(r.vendorScoredHits??0)+1;}
     }else{
      if(isClearing(r.mode)&&r.cleared!.includes(key))continue;
      if(isClearing(r.mode))r.cleared!.push(key);
      points+=c.points;
      if(!r.catches.includes(c.product!))r.catches.push(c.product!);
      s.collection[c.product!]??=time;
     }
     hit=true;
    }
    if(hit)hitRings++;
   }
   r.settledThrows=settledCount(r)+(r.mode==='shower'?10:1);r.hits+=hitRings;r.score+=points;s.scoreBook.totals[r.mode]+=points;r.lastAward={base:points,bonus:0,total:points,kind:points?'product':'miss',streak:0,headCapped:false};
   r.pendingShot=null;r.pendingThrow=null;r.lastShot=cmd.shot;
   if(r.mode==='shower'?r.ringsLeft===0:r.cleared!.length===SPECIAL_TARGETS.length&&(r.vendorHits??0)>=5){
    r.status='complete';r.finishedAt=time;s.specialBests??={};
    const best={score:r.score,rings:r.throws,elapsedMs:time-r.createdAt},old=s.specialBests[r.mode];
    if(!old||(r.mode==='shower'?best.score>old.score:best.rings<old.rings||(best.rings===old.rings&&best.elapsedMs<old.elapsedMs)))s.specialBests[r.mode]=best;
   }
   if(r.status==='complete')archiveRound(s.scoreBook,r,'complete',time);
   break;
  }
  if(cmd.outcomes)throw new DomainError('result','A single ring cannot submit a batch result.');
  const head=cmd.target==='vendor-head';
  if(!integer(cmd.points)||cmd.points>8||(!cmd.product&&!head&&cmd.points!==0)||(head&&(cmd.product!==null||cmd.points!==3))||(cmd.product&&!productById(cmd.product)))throw new DomainError('result','Invalid game result.');
  const modern=!!r.physicsVersion&&r.physicsVersion!=='rapier-0.21-v1';
  if(modern&&cmd.product&&cmd.points!==productById(cmd.product)!.points)throw new DomainError('result','The target score does not match the stall rules.');
  const hit=!!cmd.product||head;const capped=head&&(r.vendorScoredHits??0)>=RULES.scoreProvisional.vendorScoredHitsPerRoundMax;
  let base=capped?0:cmd.points;
  r.streak=hit?(r.streak??0)+1:0;r.bestStreak=Math.max(r.bestStreak??0,r.streak);
  const bonus=modern&&r.mode==='classic'&&!r.challenge&&hit&&!capped?RULES.scoreProvisional.classicStreakBonuses[Math.min(4,r.streak-1)]??0:0;
  r.lastAward={base,bonus,total:base+bonus,kind:head?'vendor':cmd.product?'product':'miss',streak:r.streak,headCapped:capped};
  r.settledThrows=settledCount(r)+1;r.pendingShot=null;r.pendingThrow=null;r.lastShot=cmd.shot;r.score+=r.lastAward.total;if(!r.challenge)s.scoreBook.totals[r.mode]+=r.lastAward.total;
  if(hit)r.hits++;
  if(head){r.vendorHits=(r.vendorHits??0)+1;if(!capped)r.vendorScoredHits=(r.vendorScoredHits??0)+1;}
  if(cmd.product){if(!r.catches.includes(cmd.product))r.catches.push(cmd.product);if(r.mode==='classic')s.collection[cmd.product]??=time;}
  if(r.challenge&&time>=r.challenge.deadline&&r.ringsLeft>0){r.status='expired';r.finishedAt=time;}
  if(r.ringsLeft===0){r.status='complete';r.finishedAt=time;if(r.mode==='classic'&&!r.challenge)s.daily.rounds++;archiveRound(s.scoreBook,r,'complete',time);}
  break;
 }
 }
 s.revision++;s.receipts=[...s.receipts,{id,fingerprint,kind:cmd.type,at:time}].slice(-100);
 if(!validProgress(s))throw new DomainError('invalid-state','The proposed progress record is invalid.');
 return s;
}
