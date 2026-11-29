import type {TargetSpec} from './types.js';
export const validBoothSeed=(seed:unknown):seed is number=>typeof seed==='number'&&Number.isInteger(seed)&&seed>=0&&seed<=4294967295;
/** Version 1: permute current prizes within equal-value tiers; keep every original slot and collider mesh. */
export function boothTargets(source:TargetSpec[],seed=0):TargetSpec[]{
 const targets=source.map(t=>({...t}));if(!seed)return targets;
 let state=seed>>>0;const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 const groups=new Map<string,TargetSpec[]>();
 for(const t of targets){if(t.kind==='vendor')continue;const key=String(t.points);groups.set(key,[...(groups.get(key)||[]),t]);}
 for(const group of groups.values()){
  const slots=group.map(t=>({x:t.x,z:t.z,top:t.top}));
  for(let i=slots.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[slots[i],slots[j]]=[slots[j]!,slots[i]!];}
  // Every group with multiple prizes changes, even if the shuffle drew the identity.
  if(slots.length>1&&slots.every((s,i)=>s.x===group[i]!.x))slots.push(slots.shift()!);
  group.forEach((t,i)=>{const slot=slots[i]!,dx=slot.x-t.x,dz=slot.z-t.z,dy=slot.top-t.top;t.x=slot.x;t.z=slot.z;t.top=slot.top;if(t.catchX!==undefined)t.catchX+=dx;if(t.catchZ!==undefined)t.catchZ+=dz;if(t.catchMinY!==undefined)t.catchMinY+=dy;if(t.catchMaxY!==undefined)t.catchMaxY+=dy;});
 }
 return targets;
}
