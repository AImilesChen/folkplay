import type {Progress} from './model.js';

/** One player-facing balance. Starting a Classic round only allocates rings; it does not spend them. */
export function availableRings(s:Progress):number{
 const r=s.round;
 return s.inventory+(r?.status==='active'&&r.mode==='classic'&&!r.challenge?r.ringsLeft:0);
}
