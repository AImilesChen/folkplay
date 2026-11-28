import {dailyAt} from './model.js';
import type {Progress} from './model.js';
import {RULES} from './rules.js';

export const CLASSIC_COMPLETION='Throw all 20 Classic Toss rings and wait for the final result. Misses count; ending early does not.';
export const DAILY_COIN_MAX=RULES.coins.dailyLoginFree+RULES.coins.missionDailyMax+RULES.coins.dailyShare;
export const GAME_SHARE={title:'TAOQUAN · FolkPlay',text:'Try TAOQUAN, a Chinese night-market ring-toss game on FolkPlay.',url:'https://folkplay.org/'};
export interface DailyTask {id:string;title:string;coins:number;count:number;goal:number;claimed:boolean;ready:boolean;action:string;icon:'checkin'|'ring'|'trophy'|'share'}
export function dailyTasks(s:Progress,time=Date.now()):DailyTask[]{
 const d=dailyAt(s,time);
 const tasks:DailyTask[]=[{id:'checkin',title:'Daily check-in',coins:RULES.coins.dailyLoginFree,count:d.loginClaimed?1:0,goal:1,claimed:d.loginClaimed,ready:!d.loginClaimed,action:'claim-login',icon:'checkin'}];
 for(const mission of RULES.coins.missions){
  const goal=mission.id==='throws-10'?10:mission.id==='rounds-1'?1:2,count=mission.id==='throws-10'?d.throws:d.rounds,claimed=d.missions.includes(mission.id);
  tasks.push({id:mission.id,title:mission.id==='throws-10'?'Throw 10 rings':`Finish ${goal} classic ${goal===1?'round':'rounds'}`,coins:mission.coins,count:Math.min(count,goal),goal,claimed,ready:count>=goal&&!claimed,action:`mission:${mission.id}`,icon:mission.id==='throws-10'?'ring':'trophy'});
 }
 tasks.push({id:'share',title:'Share on social media',coins:RULES.coins.dailyShare,count:d.shareClaimed?1:0,goal:1,claimed:!!d.shareClaimed,ready:!d.shareClaimed&&!!d.shareStarted,action:'share',icon:'share'});
 return tasks;
}
export function taskReadyCount(s:Progress,time=Date.now()):number{return dailyTasks(s,time).filter(t=>t.ready).length;}
