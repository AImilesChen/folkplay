import type {Mode,Progress,Round} from './model.js';

export const SCORE_MODES:readonly Mode[]=['classic','clear','shower','magic'];
export interface RoundSummary {id:string;mode:Mode;score:number;throws:number;hits:number;items:number;status:'complete'|'abandoned'|'expired';finishedAt:number}
export interface ScoreBook {totals:Record<Mode,number>;history:RoundSummary[]}
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export const emptyScoreBook=():ScoreBook=>({totals:{classic:0,clear:0,shower:0,magic:0},history:[]});
export function settledCount(r:Round):number{return r.settledThrows??Math.max(0,r.throws-(r.pendingShot?(r.mode==='shower'?10:1):0));}
export function validScoreBook(b:ScoreBook):boolean {
 return !!b&&!!b.totals&&SCORE_MODES.every(mode=>integer(b.totals[mode]))&&Array.isArray(b.history)&&b.history.length<=50&&new Set(b.history.map(r=>r?.id)).size===b.history.length&&b.history.every(r=>r&&typeof r.id==='string'&&SCORE_MODES.includes(r.mode)&&integer(r.score)&&integer(r.throws)&&integer(r.hits)&&r.hits<=r.throws&&integer(r.items)&&['complete','abandoned','expired'].includes(r.status)&&integer(r.finishedAt));
}
export function archiveRound(book:ScoreBook,r:Round,status:RoundSummary['status'],time:number):void {
 if(r.challenge||book.history.some(row=>row.id===r.id))return;
 book.history=[{id:r.id,mode:r.mode,score:r.score,throws:settledCount(r),hits:r.hits,items:r.catches.length,status,finishedAt:r.finishedAt??time},...book.history].slice(0,50);
}
// Existing saves can recover the confirmed score of their surviving round only.
// Older overwritten rounds are unavailable and must never be invented.
export function scoreBookFor(s:Progress):ScoreBook {
 if(s.scoreBook)return s.scoreBook;
 const book=emptyScoreBook(),r=s.round;
 if(r&&!r.challenge&&SCORE_MODES.includes(r.mode)){
  book.totals[r.mode]=r.score;
  if(r.status!=='active')archiveRound(book,r,r.status,r.finishedAt??r.createdAt);
 }
 return book;
}
