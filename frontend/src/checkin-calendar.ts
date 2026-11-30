import {loyaltyStatus} from './member-perks.js';
import type {Progress} from './model.js';
/** The schedule is separate from fixed login coins and from the actual wallet ledger. */
export function CheckinCalendar(s:Progress,time=Date.now()):string{
 const c=loyaltyStatus(s,time);
 return `<div class="checkin-calendar"><div class="checkin-calendar-head"><strong>7-day check-in</strong><span>${c.bonus} coins in total</span></div><ol aria-label="Daily increasing check-in rewards">${c.schedule.map((coins,i)=>`<li${i+1===c.nextDays?' class="is-current"':''}${i+1===c.nextDays?' aria-current="step"':''}><span>Day ${i+1}</span><strong>+${coins}</strong>${i+1===c.nextDays&&c.claimed?'<small>✓</small>':''}</li>`).join('')}</ol><p>This cycle: ${c.cycleGranted} coins received. Login coins are separate.</p></div>`;
}
