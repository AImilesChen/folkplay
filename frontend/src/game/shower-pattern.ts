import {launchPosition,launchVelocity} from './launch.js';
import type {LaunchInput} from './types.js';
export function shotSeed(shot:string):number{let value=2166136261;for(const c of shot)value=Math.imul(value^c.charCodeAt(0),16777619);return value>>>0;}
export function showerLaunches(input:LaunchInput){
 let seed=input.scatterSeed??1;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},rotation=random()*Math.PI*2;
 return Array.from({length:10},(_,i)=>{const angle=rotation+i*2.399963+random()*.3,r=i===0?0:.28+.39*Math.sqrt(i/9),spread={...input,x:Math.max(-1,Math.min(1,input.x+(i===0?0:(random()-.5)*.11))),power:Math.max(0,Math.min(1,input.power+(i===0?0:(random()-.5)*.20)))};
  return {position:{x:launchPosition.x+Math.cos(angle)*r,y:launchPosition.y+(random()-.5)*.12,z:launchPosition.z+Math.sin(angle)*r*.65},velocity:launchVelocity(spread),tilt:(random()-.5)*.18,spin:{x:(random()-.5)*.24,y:(random()-.5)*1.4,z:(random()-.5)*.24}};
 });
}
