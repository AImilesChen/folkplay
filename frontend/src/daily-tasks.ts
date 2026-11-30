import {loyaltyStatus} from './member-perks.js';
import {dailyAt} from './model.js';
import type {Progress} from './model.js';
import {RULES} from './rules.js';

export const CLASSIC_COMPLETION='Throw all 20 Classic Toss rings and wait for the final result. Misses count; ending early does not.';
export const DAILY_COIN_MAX=RULES.coins.dailyLoginFree+RULES.coins.missionDailyMax+RULES.coins.dailyShare;
export const dailyLoginEntitlement=(s:Progress,time=Date.now())=>(s.vipUntil||0)>time?RULES.coins.dailyLoginVipTotal:RULES.coins.dailyLoginFree;
export const dailyCoinMax=(s:Progress,time=Date.now())=>{const loyalty=loyaltyStatus(s,time);return dailyLoginEntitlement(s,time)+RULES.coins.missionDailyMax+RULES.coins.dailyShare+Math.max(loyalty.amount,loyalty.same?s.checkin?.bonusGranted||0:0);};
export const GAME_SHARE={title:'TAOQUAN · FolkPlay',text:'Try TAOQUAN, a Chinese night-market ring-toss game on FolkPlay.',url:'https://folkplay.org/'};
export const DAILY_TASK_TITLES:Record<string,string>={login:'Daily login reward',checkin:'Daily check-in','throws-10':'10 classic throws','rounds-1':'1 classic round','rounds-2':'2 classic rounds',share:'Share game'};
export interface DailyTask {id:string;title:string;coins:number;count:number;goal:number;claimed:boolean;ready:boolean;action:string;icon:'checkin'|'ring'|'trophy'|'share'}
export function dailyTasks(s:Progress,time=Date.now()):DailyTask[]{
 const d=dailyAt(s,time);
 const loyalty=loyaltyStatus(s,time),entitlement=dailyLoginEntitlement(s,time),granted=d.loginCoinsGranted??(d.loginClaimed?50:0),claimed=granted>=entitlement;
 const tasks:DailyTask[]=[{id:'login',title:DAILY_TASK_TITLES.login!,coins:claimed?entitlement:entitlement-granted,count:claimed?1:0,goal:1,claimed,ready:!claimed,action:'claim-login',icon:'checkin'},
 {id:'checkin',title:DAILY_TASK_TITLES.checkin!,coins:loyalty.claimed?loyalty.amount:loyalty.ready,count:loyalty.claimed?1:0,goal:1,claimed:loyalty.claimed,ready:!loyalty.claimed,action:'claim-checkin',icon:'checkin'}];
 for(const mission of RULES.coins.missions){
  const goal=mission.id==='throws-10'?10:mission.id==='rounds-1'?1:2,count=mission.id==='throws-10'?d.throws:d.rounds,claimed=d.missions.includes(mission.id);
  tasks.push({id:mission.id,title:mission.id==='throws-10'?'Throw 10 rings':`Finish ${goal} classic ${goal===1?'round':'rounds'}`,coins:mission.coins,count:Math.min(count,goal),goal,claimed,ready:count>=goal&&!claimed,action:`mission:${mission.id}`,icon:mission.id==='throws-10'?'ring':'trophy'});
 }
 tasks.push({id:'share',title:'Share on social media',coins:RULES.coins.dailyShare,count:d.shareClaimed?1:0,goal:1,claimed:!!d.shareClaimed,ready:!d.shareClaimed&&!!d.shareStarted,action:'share',icon:'share'});
 return tasks;
}
export function taskReadyCount(s:Progress,time=Date.now()):number{return dailyTasks(s,time).filter(t=>t.ready).length;}
