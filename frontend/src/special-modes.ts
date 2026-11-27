import {RULES} from './rules.js';
export {SPECIAL_TARGETS} from './special-targets.js';
export const MODE_LABELS={classic:'Classic Toss',clear:'Clear the Booth',shower:'Ring Shower',magic:'Magic Ring'} as const;
export type SpecialMode='clear'|'shower'|'magic';
export function isSpecial(mode:string):mode is SpecialMode{return mode==='clear'||mode==='shower'||mode==='magic';}
export function isClearing(mode:string):boolean{return mode==='clear'||mode==='magic';}
export const SPECIAL_RULES=RULES.specialModes;
