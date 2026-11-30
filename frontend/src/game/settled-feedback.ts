import type {Round} from '../model.js';
/** A prediction never proves a score change. Both receipt and score delta must
 * belong to this settled shot before any +points or catch voice is displayed. */
export function settledFeedback(before:Round,after:Round|null,shot:string):{points:number;score:number}|null{
 if(!after||before.pendingShot!==shot||before.id!==after.id||after.lastShot!==shot||after.pendingShot||!after.lastAward)return null;
 const points=after.score-before.score;
 if(points<=0||points!==after.lastAward.total||after.lastAward.kind==='miss')return null;
 return {points,score:after.score};
}
