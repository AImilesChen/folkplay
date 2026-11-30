import type {Progress} from './model.js';
import {RULES} from './rules.js';
export const FRAME_IDS=['none','lantern','jade','blossom','ink','sakura','starlight','cat','neon','moon','laurel'] as const;
export type AvatarFrame=typeof FRAME_IDS[number];
export const validFrame=(v:unknown):v is AvatarFrame=>typeof v==='string'&&(FRAME_IDS as readonly string[]).includes(v);
export const FRAME_NAMES:Record<AvatarFrame,string>={none:'No frame',lantern:'Lantern gold',jade:'Jade circle',blossom:'Plum blossom',ink:'Ink & bamboo',sakura:'Sakura dream',starlight:'Star guardian',cat:'Mooncat',neon:'Neon arcade',moon:'Lunar silver',laurel:'Golden laurel'};
export const memberActive=(s:Progress,time=Date.now())=>(s.vipUntil||0)>time;
export function loyaltyStatus(s:Progress,time=Date.now(),member=memberActive(s,time)){
 const day=new Date(time).toISOString().slice(0,10),yesterday=new Date(time-86400000).toISOString().slice(0,10),saved=s.checkin;
 const schedule=RULES.coins.dailyCheckinFree.map(value=>value+(member?RULES.coins.dailyCheckinVipExtra:0));
 const same=!!saved&&saved.lastDay===day,continued=!!saved&&saved.lastDay===yesterday&&saved.days<7;
 const days=same?saved.days:continued?saved.days:0,nextDays=same?days:days+1;
 const amount=schedule[nextDays-1]!,granted=same?saved.bonusGranted:0;
 // Legacy day-seven lump rewards stay credited; never pay them again or remove coins.
 const cycleGranted=(same||continued)?saved?.rewardVersion===2?saved.cycleGranted||0:same&&saved?.days===7?saved.bonusGranted:0:0;
 return {days,nextDays,amount,schedule,bonus:schedule.reduce((a,b)=>a+b,0),ready:Math.max(0,amount-granted),same,cycleGranted,claimed:same&&granted>=amount};
}

export function refreshAllowance(s:Progress,time=Date.now()){
 const used=s.daily.day===new Date(time).toISOString().slice(0,10)?s.daily.freeRefreshesUsed||0:0;
 const free=memberActive(s,time)?Math.max(0,RULES.refresh.vipFreePerUtcDay-used):0;
 return {free,cost:free?0:RULES.refresh.coins};
}
export const activeFrame=(s:Progress,time=Date.now()):AvatarFrame=>memberActive(s,time)&&validFrame(s.avatarFrame)?s.avatarFrame:'none';
