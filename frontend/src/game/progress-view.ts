import {GameHud,DailyTaskDock,SpecialRoundControls} from '../components.js';
import type {Progress} from '../model.js';

/** A throw only changes the counters, task rows and control availability.
 * Keep the canvas, pointer surface, navigation, reading sections and scroll intact. */
export function patchGameProgress(root:HTMLElement,state:Progress):boolean{
 if(!root.querySelector('.market-hud')||!root.querySelector('.special-controls'))return false;
 const template=document.createElement('template');
 template.innerHTML=GameHud(state,true)+DailyTaskDock(state)+SpecialRoundControls(state);
 for(const selector of ['.market-stats','.daily-task-list','.loyalty-status','.control-status']){
  const current=root.querySelector(selector),next=template.content.querySelector(selector);
  if(current&&next&&current.innerHTML!==next.innerHTML)current.innerHTML=next.innerHTML;
 }
 for(const selector of ['#throw-power','#ring-size','[data-action="ring-smaller"]','[data-action="ring-larger"]']){
  const current=root.querySelector<HTMLInputElement|HTMLButtonElement>(selector),next=template.content.querySelector<HTMLInputElement|HTMLButtonElement>(selector);
  if(current&&next)current.disabled=next.disabled;
 }
 const viewport=root.querySelector<HTMLElement>('#game-viewport');
 if(viewport){viewport.dataset.shotState=state.round?.pendingShot?'in-flight':'ready';viewport.setAttribute('aria-busy',String(!!state.round?.pendingShot));}
 root.dataset.progressUpdates=String(Number(root.dataset.progressUpdates??0)+1);
 return true;
}
