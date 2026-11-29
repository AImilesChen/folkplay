import type {Progress} from './model.js';
import {RULES} from './rules.js';
export const FRAME_IDS=['none','lantern','jade','blossom','ink','sakura','starlight','cat','neon','moon','laurel'] as const;
export type AvatarFrame=typeof FRAME_IDS[number];
export const validFrame=(v:unknown):v is AvatarFrame=>typeof v==='string'&&(FRAME_IDS as readonly string[]).includes(v);
export const FRAME_NAMES:Record<AvatarFrame,string>={none:'No frame',lantern:'Lantern gold',jade:'Jade circle',blossom:'Plum blossom',ink:'Ink & bamboo',sakura:'Sakura dream',starlight:'Star guardian',cat:'Mooncat',neon:'Neon arcade',moon:'Lunar silver',laurel:'Golden laurel'};
export const memberActive=(s:Progress,time=Date.now())=>(s.vipUntil||0)>time;
export function loyaltyStatus(s:Progress,time=Date.now(),member=memberActive(s,time)){
 const day=new Date(time).toISOString().slice(0,10),yesterday=new Date(time-86400000).toISOString().slice(0,10),saved=s.checkin;
 const same=!!saved&&saved.lastDay===day,continued=!!saved&&saved.lastDay===yesterday;
 const days=same?saved.days:continued&&saved.days<7?saved.days:0;
 const bonus=member?RULES.coins.weeklyExtraVipProvisional:RULES.coins.weeklyExtraFree;
 const ready=same&&days===7?Math.max(0,bonus-saved.bonusGranted):0;
 return {days,bonus,ready,same,nextDays:same?days:days+1};
}
export function refreshAllowance(s:Progress,time=Date.now()){
 const used=s.daily.day===new Date(time).toISOString().slice(0,10)?s.daily.freeRefreshesUsed||0:0;
 const free=memberActive(s,time)?Math.max(0,RULES.refresh.vipFreePerUtcDay-used):0;
 return {free,cost:free?0:RULES.refresh.coins};
}
export const activeFrame=(s:Progress,time=Date.now()):AvatarFrame=>memberActive(s,time)&&validFrame(s.avatarFrame)?s.avatarFrame:'none';
