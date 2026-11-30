import {saveFeedback} from './save-feedback.js';
import {scoreVisibility} from './score-visibility.js';
import {COLLECTION_SERIES} from './collection-progress.js';
import {CheckinCalendar} from './checkin-calendar.js';
import {refreshAllowance} from './member-perks.js';
import {AccountContent,AccountProfileForm,CoinActivityContent} from './account-page.js';
import type {AccountTab} from './account-page.js';
import {loadAccountDashboard} from './account-center.js';
import type {AccountDashboard} from './account-center.js';
import {LeaderboardContent} from './leaderboard-page.js';
import type {RankingData,RankingPeriod} from './ranking.js';
import {GoogleLoginFlow,rememberLoginPosition,takeLoginPosition} from './auth-navigation.js';
import {PricingContent} from './pricing-page.js';
import {loadBilling,billingRequest,BillingError,requestedTestCheckout,checkoutWithRecovery} from './billing-client.js';
import type {BillingStatus} from './billing-catalog.js';
import {billingProduct} from './billing-catalog.js';
import {accountSession,importAccount,accountRemote,logoutAccount} from './account.js';
import type {AccountUser} from './account.js';
import {availableRings} from './ring-balance.js';
import {dragAim} from './game/launch.js';
import {patchGameProgress} from './game/progress-view.js';
import {ThrowAcceptance} from './game/throw-acceptance.js';
import {settledFeedback} from './game/settled-feedback.js';
import {createGameShareImage,imageShareData,canShareImage,publishShareCard,platformShareUrl} from './share-image.js';
import {gameLayout,blocksGameInput,mobileTouchDevice} from './game/device-layout.js';
import type {GameLayout} from './game/device-layout.js';
import {renderPage,button,escapeHTML,href,SPECIAL_MODES,MobileOrientationPrompt,ScoreResult,ScoreHistory} from './components.js';
import {productById} from './catalog.js';
import {RULES} from './rules.js';
import {CLASSIC_COMPLETION,dailyCoinMax,dailyTasks,taskReadyCount} from './daily-tasks.js';
import {dailyAt,DomainError,isExpired,newProgress,applyCommand} from './model.js';
import type {Command,Mode,Settings,Round} from './model.js';
import {ProgressStore,STORAGE_KEY,BACKUP_KEY} from './store.js';
import {ManualFixtureEngine,LiveGameEngine} from './engine.js';
import type {GameEngine} from './engine.js';
import {Analytics,ANALYTICS_CHOICE_KEY,savedAnalyticsConsent,analyticsChoice} from './analytics.js';
import CONFIG from './runtime-config.js';
import type {PendingThrow} from './game/types.js';
import {VendorFeedback} from './game/vendor-feedback.js';
import {MODE_LABELS,isSpecial,isClearing,SPECIAL_RULES} from './special-modes.js';

const route=document.body.dataset.route||'/';
const inLab=route==='/__dev/ui/';
const currentLab=['/__dev/game/v8/','/__dev/game/v9/','/__dev/game/v10/','/__dev/game/v11/','/__dev/game/special/'].includes(route);
const physicsLab=(route==='/__dev/game/'||currentLab)&&CONFIG.stage==='frontend-preview';
const localTestCredits=CONFIG.stage==='frontend-preview'&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&(physicsLab||inLab||route==='/'||route==='/games/ring-toss/');
const progressKey=inLab?'folkplay.frontend-preview.v1':physicsLab?(currentLab?'folkplay.physics-lab.'+route.split('/')[3]:'folkplay.physics-lab.v4'):STORAGE_KEY;
let activeProgressKey=progressKey;
let accountDashboard:AccountDashboard|null=null,accountDashboardLoading=true,accountDashboardMessage='',accountTab:AccountTab='classic',accountAllScores=false,accountDashboardRequest=0,accountInitialAnchorPending=true;
let requestedAccountShare=new URLSearchParams(location.search).get('share')==='1',sceneReadyForShare=false;
let rankingData:RankingData|null=null,rankingPeriod:RankingPeriod=(['total','daily','weekly'].includes(new URLSearchParams(location.search).get('period')||'')?new URLSearchParams(location.search).get('period'):'total') as RankingPeriod,rankingCountry='',rankingOffset=0,rankingMessage='',rankingLoading=true,rankingEditing=false,rankingRequest=0;
let billingStatus:BillingStatus|null=null,billingMessage='',billingAction='',billingBusy=false,billingChecking=true,billingRequestSequence=0,billingCheckedAt=0;
let accountUser:AccountUser|null=null,accountChecking=CONFIG.stage==='production',accountUnavailable=false,accountMessage='';
const loginFlow=new GoogleLoginFlow({
 open:(url,name,features)=>window.open(url,name,features),
 channel:name=>new BroadcastChannel(name),
 checkSession:async()=>!!(await accountSession()).user,
 complete:status=>{void finishGoogleLogin(status);},
 navigate:url=>location.assign(url),
 listen:check=>{window.addEventListener('focus',check);window.addEventListener('pageshow',check);const visible=()=>{if(!document.hidden)check();};document.addEventListener('visibilitychange',visible);return ()=>{window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);document.removeEventListener('visibilitychange',visible);};},
 timer:expire=>{const id=window.setTimeout(expire,660000);return ()=>clearTimeout(id);},
 id:()=>crypto.randomUUID()
});
async function finishGoogleLogin(status:string):Promise<void>{
 if(status==='signed-in'){
  const x=scrollX,y=scrollY;await loadAccount();
  if(accountUser&&!accountMessage&&!accountUnavailable){if(modal==='account')closeModal();toast('Logged in. You’re right where you left off.');requestAnimationFrame(()=>window.scrollTo(x,y));try{takeLoginPosition(sessionStorage,location.pathname+location.search+location.hash);}catch{}return;}
 }
 accountMessage=status==='cancelled'?'Google login was cancelled. You can try again here.':status==='expired'?'The login window timed out. Please try again.':'Google login could not finish. Please retry.';
 if(modal==='account')renderModal();else openModal('account');
}
const site=document.getElementById('site')!;
const dialog=document.getElementById('app-dialog') as HTMLDialogElement;
const announcer=document.getElementById('announcer')!;
const toastEl=document.getElementById('toast')!;
const initialReduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let fault:'none'|'fail'|'unknown'='none';let unreadable=false;
const store=new ProgressStore({
 read(){if(inLab&&unreadable)throw new Error('Test read unavailable');return localStorage.getItem(activeProgressKey);},
 write(value){if(inLab&&fault==='fail'){fault='none';throw new Error('Test write failure');}localStorage.setItem(activeProgressKey,value);if(inLab&&fault==='unknown'){fault='none';unreadable=true;throw new Error('Test confirmation unavailable');}}
},Date.now(),initialReduce,localTestCredits);
const engine:GameEngine=inLab?new ManualFixtureEngine():new LiveGameEngine();
const vendorFeedback=new VendorFeedback(()=>store.state.settings,(active,readMouth)=>engine.setSpeaking?.(active,readMouth));
const analytics=new Analytics({measurementId:CONFIG.analytics.measurementId??'',clarityId:CONFIG.analytics.clarityId,ahrefsKey:CONFIG.analytics.ahrefsKey,siteOrigin:CONFIG.siteOrigin,preview:CONFIG.stage!=='production'||!CONFIG.analytics.enabled});
function syncAnalyticsNotice():void{
 let banner=document.getElementById('analytics-notice');
 if(!analytics.configured||analytics.consent!=='unset'){banner?.remove();return;}
 if(banner)return;banner=document.createElement('aside');banner.id='analytics-notice';banner.className='analytics-notice';banner.setAttribute('aria-label','Optional analytics');banner.innerHTML='<strong>Help improve FolkPlay</strong><p>Allow Google Analytics, Clarity and Ahrefs to measure visits and interactions? Clarity masks page content. You can change this in Privacy choices.</p><div><button type="button" data-action="consent:rejected">Reject</button><button type="button" data-action="consent:accepted">Allow analytics</button><a href="/privacy#analytics">Details</a></div>';document.body.append(banner);
}
let modal='';let busy=false;let filter='all';let collectionGroup='all',collectionSort='catalog',sceneLoading=false;let returnAction='';let success='';let toastTimer=0;let dragging:{x:number;y:number;time:number;pointer:number}|null=null;
let currentDay=new Date().toISOString().slice(0,10);
let lastOperation:Command|null=null;let audio:AudioContext|null=null;
let ageChoice:Mode|'pack'|'daily'|'share'|{billing:string}|null=null;
let classicPack:'rings-20'|'rings-100'='rings-20';
let inlineAgeAccepted=false;
let pageWasHidden=false;
let returningFromModal=false;
let queuedModal:{name:string;trigger:string}|null=null;
let queuedNavigation:string|null=null;
let viewInterrupted=false;let preparingEngine=false;
const touchPointer=matchMedia('(pointer: coarse) and (hover: none)');
// Device emulation is restricted to an explicit localhost frontend preview.
const touchPreview=localTestCredits&&new URLSearchParams(location.search).get('device')==='touch';
const isTouchDevice=()=>mobileTouchDevice(touchPointer.matches,navigator.maxTouchPoints,navigator.userAgent)||touchPreview;
let deviceLayout:GameLayout=gameLayout(innerWidth,innerHeight,isTouchDevice());
let menuCollapsed=deviceLayout.startsWith('mobile-');
const taskPreferenceKey=progressKey+'.tasks-collapsed';
let tasksCollapsed=innerWidth<1500||deviceLayout.startsWith('mobile-');
try{const saved=localStorage.getItem(taskPreferenceKey);if(saved==='true'||saved==='false')tasksCollapsed=saved==='true';}catch{/* Keep the responsive default. */}
if(deviceLayout.startsWith('mobile-'))tasksCollapsed=true;
let shareCardUrl='',sharePublishing=false,shareMode='classic',shareScore=0;
let shareFile:File|null=null,sharePreview='',shareError='',sharePreparing=false,shareRequest=0;
async function prepareShareImage():Promise<void>{
 if(sharePreparing||sharePublishing)return;
 const request=++shareRequest;sharePreparing=true;shareError='';shareFile=null;shareCardUrl='';
 if(sharePreview)URL.revokeObjectURL(sharePreview);sharePreview='';if(modal==='share')renderModal();
 try{
  const frame=engine.captureFrame?.();if(!frame)throw new Error('Open the game and wait for it to load, then retry.');
  const round=state().round;shareMode=round?.mode??'classic';shareScore=round?.score??0;
  const file=await createGameShareImage(frame,MODE_LABELS[shareMode as Mode],shareScore);
  if(request!==shareRequest)return;shareFile=file;sharePreview=URL.createObjectURL(file);
 }catch(error){shareError=error instanceof Error?error.message:'The screenshot could not be prepared.';}
 finally{if(request===shareRequest){sharePreparing=false;if(modal==='share')renderModal();}}
}
let cancelGesture=()=>{dragging=null;};
const orientationDialog=document.createElement('dialog');
orientationDialog.id='mobile-orientation';orientationDialog.className='orientation-gate';
orientationDialog.setAttribute('aria-labelledby','orientation-title');
orientationDialog.setAttribute('aria-describedby','orientation-description');
orientationDialog.innerHTML=MobileOrientationPrompt();document.body.append(orientationDialog);
orientationDialog.addEventListener('cancel',e=>e.preventDefault());
function tasksOverlay():boolean{return innerWidth<1100||innerHeight<650||deviceLayout.startsWith('mobile-');}
function inputBlocked():boolean{return accountChecking||accountUnavailable||isGame()&&!inLab&&(blocksGameInput(deviceLayout,menuCollapsed)||(!tasksCollapsed&&tasksOverlay())||(deviceLayout==='mobile-landscape'&&!!site.querySelector('.platform-nav.nav-open')));}
function syncGamePause():void{engine.setPaused?.(dialog.open||viewInterrupted||document.hidden||inputBlocked());}
function syncDeviceLayout():void{
 const previous=deviceLayout;
 deviceLayout=gameLayout(innerWidth,innerHeight,isTouchDevice());
 if(deviceLayout.startsWith('mobile-')&&previous!==deviceLayout){menuCollapsed=true;tasksCollapsed=true;}
 document.documentElement.dataset.gameLayout=isGame()&&!inLab?deviceLayout:'desktop';
 if(previous!==deviceLayout)cancelGesture();
 const blocked=isGame()&&!inLab&&deviceLayout==='mobile-portrait';
 if(blocked){
  cancelGesture();vendorFeedback.dismiss();void audio?.suspend();
  if(!orientationDialog.open)orientationDialog.showModal();
 }else if(orientationDialog.open)orientationDialog.close();
 syncTasks();syncGamePause();
}
function syncTasks():void{
 const shell=site.querySelector<HTMLElement>('.stall-shell');if(!shell)return;
 const mobile=deviceLayout==='mobile-landscape';
 const gift=shell.querySelector<HTMLElement>('.task-toggle'),dock=shell.querySelector('.task-dock'),tools=shell.querySelector('.market-tools');
 if(gift&&dock&&tools){if(mobile)tools.insertBefore(gift,tools.querySelector('.mobile-site-menu'));else if(gift.parentElement!==dock)dock.prepend(gift);}
 const overlay=tasksOverlay(),count=taskReadyCount(state());
 shell.classList.toggle('tasks-open',!tasksCollapsed);shell.classList.toggle('tasks-overlay',overlay);
 const toggle=shell.querySelector<HTMLButtonElement>('.task-toggle');toggle?.setAttribute('aria-expanded',String(!tasksCollapsed));if(mobile)toggle?.setAttribute('aria-label',`Daily tasks${count?`, ${count} rewards available`:''}`);else toggle?.removeAttribute('aria-label');
 const label=shell.querySelector('[data-task-toggle-label]');if(label)label.textContent=tasksCollapsed?'Tasks':'Hide Tasks';
 const arrow=shell.querySelector('[data-task-arrow]');if(arrow)arrow.textContent=tasksCollapsed?'‹':'›';
 const badge=shell.querySelector<HTMLElement>('[data-task-badge]');if(badge){badge.hidden=count===0;badge.textContent=String(count);badge.setAttribute('aria-label',`${count} rewards available`);}
 const content=shell.querySelector<HTMLElement>('#daily-tasks-panel');
 const controls=shell.querySelector<HTMLElement>('.special-controls');
 controls?.style.removeProperty('top');controls?.style.removeProperty('bottom');
 if(content){
  content.hidden=tasksCollapsed;content.inert=tasksCollapsed;
  if(!tasksCollapsed&&!overlay){
   const shellRect=shell.getBoundingClientRect(),controlHeight=controls?.getBoundingClientRect().height??96;
   content.style.maxHeight=Math.max(120,shellRect.bottom-content.getBoundingClientRect().top-controlHeight-36)+'px';
   if(controls){controls.style.top=content.getBoundingClientRect().bottom-shellRect.top+20+'px';controls.style.bottom='auto';}
  }else content.style.removeProperty('max-height');
 }
 const modes=shell.querySelector<HTMLElement>('.stall-menu-dock');if(modes)modes.inert=overlay&&!tasksCollapsed;
 syncMenu();
}
function setTasksCollapsed(value:boolean,remember=false):void{tasksCollapsed=value;if(remember)try{localStorage.setItem(taskPreferenceKey,String(value));}catch{/* Current view still changes when preferences cannot be saved. */}syncTasks();}
let ringScale=1;
function refreshAim():void{
 const percent=state().round?.status==='active'?Math.round(aim.power*100):0;
 const range=document.getElementById('throw-power') as HTMLInputElement|null;if(range)range.value=String(percent);const output=document.getElementById('throw-power-value');if(output)output.textContent=percent+'%';
 engine.aim?.(state().round?.mode==='magic'?{...aim,ringScale}:aim);
}

function resizeMagicRing(value:number):void{
 if(inputBlocked()||state().round?.mode!=='magic'||state().round?.pendingShot||dialog.open)return;
 ringScale=Math.round(Math.max(SPECIAL_RULES.magic.minScale,Math.min(SPECIAL_RULES.magic.maxScale,value))*100)/100;
 const slider=document.getElementById('ring-size') as HTMLInputElement|null;if(slider)slider.value=String(ringScale);
 const output=document.getElementById('ring-size-value');if(output)output.textContent=ringScale.toFixed(2)+'×';
 engine.aim?.({...aim,ringScale});
}
function syncMenu():void {
 const shell=site.querySelector<HTMLElement>('.stall-shell');
 if(!shell)return;
 shell.classList.toggle('menu-collapsed',menuCollapsed);
 const toggle=shell.querySelector<HTMLButtonElement>('.menu-toggle[data-action="toggle-menu"]');
 toggle?.setAttribute('aria-expanded',String(!menuCollapsed));
 const label=shell.querySelector('[data-menu-toggle-label]');if(label)label.textContent=deviceLayout==='mobile-landscape'?(menuCollapsed?'Modes':'Hide'):(menuCollapsed?'Show Modes':'Hide Menu');
 const arrow=shell.querySelector('[data-menu-arrow]');if(arrow)arrow.textContent=menuCollapsed?'‹':'›';
 const content=shell.querySelector<HTMLElement>('#stall-menu-content');if(content)content.inert=menuCollapsed;
 const blocked=inputBlocked();
 const viewport=shell.querySelector<HTMLElement>('#game-viewport');if(viewport)viewport.inert=blocked;
 const controls=shell.querySelector<HTMLElement>('.special-controls');if(controls)controls.inert=blocked;
 syncGamePause();
}
let aim={x:-.10762254901960785,power:0};let aimRound='';let physicsFlight:Promise<void>|null=null;let flightAbort:AbortController|null=null;
const unsubscribeEngine=engine.onInterruption(()=>{viewInterrupted=true;dragging=null;openModal('graphics');announce('The game view was interrupted. New throws are paused.');});
const id=()=>crypto.randomUUID();
const state=()=>store.state;
const isGame=()=>physicsLab||inLab||route==='/'||route==='/games/ring-toss/'||route==='/daily-challenge/';
function announce(message:string):void {announcer.textContent='';requestAnimationFrame(()=>{announcer.textContent=message;});}
function toast(message:string):void {clearTimeout(toastTimer);toastEl.textContent=message;toastEl.hidden=false;announce(message);toastTimer=window.setTimeout(()=>{toastEl.hidden=true;},6500);}
function taskRewardFeedback(message:string):void{
 const feedback=site.querySelector<HTMLElement>('[data-task-feedback]');if(feedback){feedback.textContent=message;feedback.hidden=false;}else announce(message);
 const wallet=site.querySelector<HTMLElement>('.market-coins');wallet?.classList.add('reward-added');window.setTimeout(()=>wallet?.classList.remove('reward-added'),900);
}
function focusAction(action:string):void {if(!action)return;document.querySelector<HTMLElement>(`[data-action="${CSS.escape(action)}"]`)?.focus();}
function repaint():void {
 engine.configureBooth?.(route==='/daily-challenge/'?0:state().boothSeed||0);engine.configureRound?.(state().round);vendorFeedback.configure();
 if(state().round?.id!==aimRound){aimRound=state().round?.id??'';aim=state().round?.physicsVersion&&state().round?.physicsVersion!=='rapier-0.21-v1'?{x:-.10762254901960785,power:0}:{x:-.225,power:.16};}
 if(route==='/collection/'){repaintCollection();updateAccountUi();engine.configure(state().settings);document.documentElement.dataset.reduceMotion=String(state().settings.reduceMotion);return;}
 const focus=(document.activeElement as HTMLElement|null)?.dataset.action;
 const retained=!inLab?site.querySelector('#game-viewport'):null;
 site.innerHTML=renderPage(route,state(),localTestCredits);updateAccountUi();renderBillingUi();renderRankingUi();renderAccountUi();
 syncMenu();
 const powerPercent=state().round?.status==='active'?Math.round(aim.power*100):0;
 const power=site.querySelector<HTMLInputElement>('#throw-power');if(power)power.value=String(powerPercent);const powerLabel=site.querySelector('#throw-power-value');if(powerLabel)powerLabel.textContent=powerPercent+'%';
 const sizeInput=site.querySelector<HTMLInputElement>('#ring-size');if(sizeInput){sizeInput.value=String(ringScale);site.querySelector('#ring-size-value')!.textContent=ringScale.toFixed(2)+'×';}
 if(retained)site.querySelector('#game-viewport')?.replaceWith(retained);
 const viewport=site.querySelector<HTMLElement>('#game-viewport');if(viewport){viewport.dataset.shotState=state().round?.pendingShot?'in-flight':'ready';viewport.setAttribute('aria-busy',String(!!state().round?.pendingShot));}
 document.documentElement.dataset.reduceMotion=String(state().settings.reduceMotion);
 document.documentElement.dataset.quality=state().settings.quality;
 engine.configure(state().settings);
 if(inLab)renderLab();
 bindScene();
 syncDeviceLayout();
 if(physicsLab)renderPhysicsLab();
 if(focus)focusAction(focus);
 maybeAccountShare();
}
function closeModal(fromHistory=false):void {
 if(busy)return;
 if(modal==='age-required')ageChoice=null;
 if(modal==='account')loginFlow.cancel();
 modal='';dialog.close();syncGamePause();
 if(!fromHistory&&history.state?.folkplayModal){returningFromModal=true;dialog.dataset.navigation='returning';history.back();}
 else dialog.dataset.navigation='closed';
 requestAnimationFrame(()=>focusAction(returnAction));
}
function openModal(name:string,trigger=''):void {
 if(returningFromModal){queuedModal={name,trigger};return;}
 returnAction=trigger||((document.activeElement as HTMLElement|null)?.dataset.action??returnAction);
 modal=name;engine.setPaused?.(true);
 dialog.dataset.navigation='open';
 if(!dialog.open){history.pushState({folkplayModal:true},'',location.href);renderModal();dialog.showModal();}
 else renderModal();
 // The orientation prompt stays above saved-round and settings dialogs.
 if(orientationDialog.open){orientationDialog.close();orientationDialog.showModal();}
 queueMicrotask(()=>{if(!orientationDialog.open)dialog.querySelector<HTMLElement>('[data-initial-focus],.panel-head h2')?.focus();});
 if(name==='share')void prepareShareImage();
 if(name==='result'&&accountUser)void refreshResultRanking();
}
function panel(title:string,body:string,actions='',wide=false):void {
 const active=document.activeElement as HTMLElement|null;const activeId=active?.id;
 dialog.dataset.modal=modal;
 dialog.innerHTML=`<section class="panel ${isGame()?'game-panel ':''}${wide?'wide':''}"><header class="panel-head"><h2 id="dialog-title" tabindex="-1">${title}</h2><button type="button" class="close" data-action="close" aria-label="Close ${escapeHTML(title)}"${busy?' disabled':''}>Close</button></header><div class="panel-body">${body}</div>${actions?`<div class="panel-actions">${actions}</div>`:''}</section>`;
 dialog.setAttribute('aria-labelledby','dialog-title');
 if(activeId)dialog.querySelector<HTMLElement>(`#${CSS.escape(activeId)}`)?.focus();
}
const balance=()=>`<div class="balance-line"><span>Coins <strong>${state().coins}</strong></span><span>Available rings <strong>${availableRings(state())}</strong></span></div>`;
function requireAge(choice:typeof ageChoice=null):boolean {
 if(state().age==='accepted')return true;
 ageChoice=choice;
 openModal('age-required');
 return false;
}
async function transact(cmd:Command,onSuccess?:()=>void):Promise<boolean> {
 if(busy)return false;
 if(accountChecking||accountUnavailable){toast(accountChecking?'Checking your account…':'Reconnect your account before changing saved progress.');if(accountUnavailable)openModal('account');return false;}
 if(store.pending){openModal('unknown');return false;}
 busy=true;lastOperation=cmd;syncSaveUi();if(modal)renderModal();
 try{await store.commit(cmd,id());busy=false;
  if(!inLab&&!physicsLab&&isGame()&&(cmd.type==='throw'||cmd.type==='settle')&&state().round?.status==='active'&&patchGameProgress(site,state())){
   engine.configureRound?.(state().round);syncTasks();
  }else repaint();
  onSuccess?.();if(route==='/account/')void refreshAccountDashboard();return true;}
 catch(error){
  const e=error instanceof DomainError?error:new DomainError('unexpected','The action could not be completed. Your last confirmed record is unchanged.');
  busy=false;success=e.message;
  if(e.code==='auth'){accountUnavailable=true;openModal('account');}else if(e.code==='coins-low')openModal('coins-low');else if(e.code==='rings-low')openModal('rings-low');else if(e.code==='expired')openModal('expired');else if(e.code==='unknown')openModal('unknown');else if(e.code==='save'||e.code==='corrupt')openModal('save-error');else toast(e.message);
  repaint();return false;
 }finally{busy=false;syncSaveUi();if(modal)renderModal();}
}
function gameAgeBlocked():boolean{return state().age==='denied'||(state().age!=='accepted'&&!inlineAgeAccepted);}
function gameAgeField():string {
 return state().age==='accepted'?'':state().age==='denied'?'<p class="game-inline-note">For adults 18 and over.</p>':`<label class="game-age-check"><input id="age-inline-confirm" type="checkbox"${inlineAgeAccepted?' checked':''}> I’m 18 or older.</label>`;
}
function gameEntryActions(actions:string):string{return `<div class="game-entry-actions">${gameAgeField()}<div class="game-entry-buttons">${actions}</div></div>`;}
async function acceptGameAge():Promise<boolean>{
 if(state().age==='accepted')return true;
 if(gameAgeBlocked())return false;
 return await transact({type:'age',value:'accepted'});
}
function inlineReward():string {
 return `<div class="game-inline-note" role="status"><span>Not enough coins${dailyAt(state(),Date.now()).loginClaimed?'. Daily reward claimed; return next UTC day.':'. Your daily reward is ready.'}</span>${dailyAt(state(),Date.now()).loginClaimed?'':button('Claim 50 coins','inline-login','',busy||gameAgeBlocked())}</div>`;
}
function switchWarning(mode:Mode):string {
 const r=state().round;return r?.status==='active'&&(r.mode!==mode||r.challenge)?`<p class="game-inline-note">Switching ends ${MODE_LABELS[r.mode]}. ${isSpecial(r.mode)?'Its entry fee is not refunded.':`${r.ringsLeft} unused round rings will be forfeited.`} Other rings and confirmed catches stay.</p>`:'';
}
function renderModal():void {
 const disabled=busy;const s=state();
 if(modal==='account'){
  const blocked=busy||accountChecking||!!state().round?.pendingShot;
  panel(accountUser?'Your account':'Save your game',accountUser?`<p class="account-identity">${escapeHTML(accountUser.name)}</p><p>${escapeHTML(accountUser.email)}</p><p class="game-caption">${accountUnavailable?'Cloud save is unavailable. Reconnect before playing.':'Your progress is saved to your account.'}</p><p class="safe-note">Logging out returns to this browser’s separate guest record.</p>`:`<p class="game-caption">Keep your rings, scores and collection across devices.</p><p>First login saves this browser’s progress if your account has no cloud save. An existing cloud save is loaded without adding balances together. Your guest record stays on this device.</p>${loginFlow.pending?'<p role="status">Finish signing in in the Google window. This page stays open.</p>':accountMessage?`<p role="status">${escapeHTML(accountMessage)}</p>`:''}`,accountUnavailable?button('Reconnect','account-retry','primary',busy):accountUser?button('Log out','account-logout','',blocked):loginFlow.pending?button('Continue in Google window','google-login-focus','primary google-login')+button('Try again','google-login','',blocked):button(accountChecking?'Checking account…':'Continue with Google','google-login','primary google-login',blocked));return;
 }
 if(modal==='upcoming-pricing'){
  panel('Pricing · Coming soon','<div class="eyebrow">Coming soon</div><p>Membership plans and real-money purchases are not available yet. Current coin exchanges use virtual game coins only.</p><p class="safe-note">No subscription or checkout is active. Plan details will be published when memberships are ready.</p>',button('Got it','close','primary'));return;
 }
  if(modal.startsWith('special:')){
  const mode=SPECIAL_MODES.find(m=>m.id===modal.slice(8));if(!mode)return;
  const same=s.round?.status==='active'&&s.round.mode===mode.id;
  const facts=mode.id==='shower'?[['300','rings'],['10','per throw'],['30','throws']]:mode.id==='magic'?[['0.75–3×','ring size'],['40','prizes'],['5','head catches']]:[['40','prizes'],['5','head catches'],['100','coins / round']];
  panel(mode.label,`<div class="mode-intro-art illustrated-mode--${mode.id}" aria-hidden="true"></div><div class="game-facts">${facts.map(([n,l])=>`<div><strong>${n}</strong><span>${l}</span></div>`).join('')}</div><p class="game-caption">${mode.id==='shower'?'Ten colorful rings fly together. Make every throw count.':mode.id==='magic'?'Resize your ring. Catch several prizes in one throw.':'Clear every prize, then catch the stallholder five times.'}</p>${balance()}${switchWarning(mode.id)}${!same&&s.coins<100?inlineReward():''}<p class="safe-note">${same?'Your paid round is saved. Resume at no extra cost.':'One entry fee · Separate results · Cancel costs nothing'}</p>`,gameEntryActions(button('Cancel','close')+button(same?'Resume round':s.round?.status==='active'?'100 Coins · Switch':'100 Coins · Start',`start-special:${mode.id}`,'primary',disabled||gameAgeBlocked()||(!same&&s.coins<100))));return;
 }
 if(modal==='challenge-intro'){
  const r=s.round,active=r?.status==='active'&&!!r.challenge;
  const ready=rankingData?.profile&&rankingData?.challenge;
  const used=ready?.started&&!active;
  panel('Daily challenge',`<div class="game-facts"><div><strong>20</strong><span>Free rings</span></div><div><strong>1</strong><span>Attempt / UTC day</span></div><div><strong>15 min</strong><span>From first throw</span></div></div><p>Same stall. Base points only. Your points count toward today and this week.</p>${!accountUser?'<p>Log in and choose a public nickname to join.</p>':!ready?'<p>Set up your ranking profile before starting.</p>':used?'<p>Today’s formal attempt is used. Come back next UTC day.</p>':r?.status==='active'&&!active?'<p>Starting ends your current round. Confirmed points stay; unused assigned rings are forfeited.</p>':''}`,gameEntryActions(button('Back','close')+(!accountUser?button('Log in','account','primary'):!ready?href('Set up profile','/leaderboard/#rank-profile-start','button primary'):used?href('View standings','/leaderboard/?period=daily','button primary'):button(active?'Resume challenge':'Start challenge','challenge-start','primary',disabled||gameAgeBlocked()))));return;
 }
 if(modal==='classic-intro'||modal==='exchange'||modal==='rings-low'){
  const exchangeOnly=modal==='exchange',needsRings=s.inventory<RULES.rings.classicPerRound;
  const buying=exchangeOnly||needsRings,pack=RULES.rings.packages.find(p=>p.id===classicPack)!;
  const packs=buying?`<div class="game-pack-grid" role="group" aria-label="Ring packs">${RULES.rings.packages.map(p=>`<button type="button" class="game-pack ${p.id===classicPack?'selected':''}" aria-pressed="${p.id===classicPack}" data-action="classic-pack:${p.id}"${disabled?' disabled':''}><span class="pack-ring" aria-hidden="true"></span><strong>${p.rings} <small>Rings</small></strong><span class="pack-price">${p.coins} Coins</span>${p.rings===100?'<em>5 rounds</em>':'<em>1 round</em>'}</button>`).join('')}</div>`:'';
  const startVerb=s.round?.status==='active'&&s.round.mode!=='classic'?'Switch':'Start';
  const label=exchangeOnly?`${pack.coins} Coins · Exchange`:buying?`${pack.coins} Coins · ${startVerb}`:`Use 20 rings · ${startVerb}`;
  panel(exchangeOnly?'Ring counter':'Classic Toss',`<div class="classic-hero" aria-hidden="true"><img src="/assets/game/products/brocade-lion.webp" alt=""><img src="/assets/game/products/bamboo-panda.webp" alt=""><img src="/assets/game/products/jade-rabbit.webp" alt=""><span></span></div><p class="game-caption">${exchangeOnly?'Add rings to your available balance.':'20 rings. One round. Bring home your favorites.'}</p>${packs}${balance()}${exchangeOnly?'':`<p class="classic-completion-note">${CLASSIC_COMPLETION} Pausing or refreshing keeps the same saved round.</p>`+switchWarning('classic')}${buying&&s.coins<pack.coins?inlineReward():''}<p class="safe-note">${buying&&!exchangeOnly?`${pack.rings} rings added · 20 used now${pack.rings>20?' · 80 remain for later rounds':''}`:exchangeOnly?'Adds to your available rings. No round is started.':'20 rings per round · No extra coin charge'}</p>`,gameEntryActions(button('Cancel','close')+button(label,exchangeOnly?'exchange-selected':'classic-start','primary',disabled||gameAgeBlocked()||(buying&&s.coins<pack.coins))));return;
 }
 if(modal==='graphics'){panel('Let’s restore the view','<p>The game view was interrupted. New throws are paused while the original saved record is checked.</p><div class="notice">Confirmed catches and your other rings stay. An unsettled throw needs its original result before another throw can start.</div>',button('Check saved round','restore-view','primary',disabled));return;}
 if(modal==='coins-low'){panel('Not enough coins',`${balance()}<p>${escapeHTML(success||'Choose a pack or mode within your balance.')} Claim available daily rewards or return when more coins are available.</p>`,button('Daily rewards','daily','primary')+button('Back to the stall','close'));return;}
 if(modal==='daily'){
  const day=dailyAt(s,Date.now());
  const tasks=dailyTasks(s).map(t=>`<div class="task-row"><div>${t.title}<small>${['login','checkin'].includes(t.id)?(t.claimed?'Claimed today':'Ready today'):t.id==='share'?'Post, return and self-confirm once today':`${t.count} / ${t.goal} ${t.id==='throws-10'?'valid throws':'completed'}`}</small></div>${button(t.claimed?'Claimed':t.id==='share'?`Share · +${t.coins}`:`Claim ${t.coins}`,t.action,'primary',disabled||t.claimed||(!t.ready&&t.id!=='share'))}</div>`).join('');
  panel('Your daily coins',`<div class="eyebrow">UTC day ${day.day} · Up to ${dailyCoinMax(s)} coins</div>${CheckinCalendar(s)}${tasks}<p class="safe-note">${CLASSIC_COMPLETION} Each reward can be claimed once per UTC day. Sharing is self-confirmed, without checking the social post.</p>${success?`<p class="inline-status" role="status">${escapeHTML(success)}</p>`:''}`,button(route==='/account/'?'Done':'Back to the stall','close','primary',disabled),true);return;
 }
 if(modal==='share'){
  const day=dailyAt(s,Date.now()),claimed=!!day.shareClaimed,ready=!!shareFile&&!sharePreparing,locked=disabled||!ready||sharePublishing;
  const social=(id:'facebook'|'x',label:string,icon:string)=>`<button type="button" class="share-platform share-platform--${id}" data-action="share-platform:${id}"${locked?' disabled':''}>${icon}<span>${label}</span><span aria-hidden="true">↗</span></button>`;
  const facebook='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 22v-9h3l.5-4H14V7c0-1 .3-2 2-2h2V1.4A24 24 0 0 0 15 1c-3 0-5 1.9-5 5.4V9H7v4h3v9z"/></svg>';
  const x='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23.2 22H17l-4.9-7.4L5.6 22H2.4l8.2-9.4L.8 2h6.4l4.5 6.8L18.9 2zM17.8 20h1.7L6.1 4H4.3z"/></svg>';
  const preview=sharePreview?`<figure class="share-image-preview"><img src="${sharePreview}" alt="Your TAOQUAN game screenshot"><figcaption>${escapeHTML(MODE_LABELS[shareMode as Mode])} <span>·</span> <strong>${shareScore} points</strong></figcaption></figure>`:`<div class="share-image-wait" role="status">${sharePreparing?'Preparing screenshot…':escapeHTML(shareError||'Screenshot unavailable.')}${shareError?button('Retry','share-refresh'):''}</div>`;
  panel('Share your game',`${preview}<div class="share-destination"><div class="share-platforms" aria-label="Choose a social platform">${social('facebook','Facebook',facebook)}${social('x','X',x)}</div><p class="share-caption">${escapeHTML(sharePublishing?'Preparing your game card…':success||'Choose a platform. Post, then return here.')}</p><div class="share-secondary">${button('↓ Save image','share-download','',locked)}${shareFile&&canShareImage(shareFile)?button('More sharing','share-device','',locked):''}</div><p class="share-disclosure">Platform sharing creates a public game card for 7 days. <a href="/how-to-play/#coins" target="_blank" rel="noopener">Reward rules ↗</a></p></div>`,claimed?'<p class="share-claimed" role="status">✓ Today’s 30 coins claimed</p>':button('I posted · Claim 30 coins','claim-share','primary',disabled||!ready||sharePublishing||!day.shareStarted));return;
 }
 if(modal==='account-profile'){panel('Your public profile',AccountProfileForm(accountDashboard?.profile||null,accountDashboard?.detectedCountry||''));return;}
 if(modal==='account-activity'){panel('Coin activity',CoinActivityContent(accountDashboard?.activity||[]),button('Done','close','primary'),true);return;}
 if(modal==='account-delete'){panel('Request account deletion','<p>Contact support from your Google sign-in email to request deletion of your account, cloud save and public profile. We may need to verify ownership. Purchase records may be retained where required.</p>',href('Email deletion request','mailto:support@folkplay.org?subject=FolkPlay%20account%20deletion%20request','button primary')+button('Keep my account','close'));return;}
 if(modal==='settings'){
  const fullscreen=button(document.body.classList.contains('game-expanded')?'Exit full screen':'Full screen','fullscreen');
  const viewShortcuts=site.querySelector('.stall-shell')
   ? fullscreen+button('My scores','scores')+href('Collection','/collection/','button')+href('How to Play','/how-to-play/','button')
   : isGame()?button('Expand game','expand')+fullscreen:'';
  const p=s.settings;panel('Settings',`<div class="view-controls">${viewShortcuts}</div><form id="settings-form"><div class="settings-row"><label for="set-sound">Sound<small>Game effects and original Chinese vendor voice</small></label><input id="set-sound" name="sound" type="checkbox"${p.sound?' checked':''}></div><div class="settings-row"><label for="set-volume">Volume</label><input id="set-volume" name="volume" type="range" min="0" max="100" value="${p.volume}"></div><div class="settings-row"><label for="set-subtitles">Event subtitles<small>Only when an event line plays</small></label><input id="set-subtitles" name="subtitles" type="checkbox"${p.subtitles?' checked':''}></div><div class="settings-row"><label for="set-quality">Quality</label><select id="set-quality" name="quality">${['auto','low','high'].map(v=>`<option value="${v}"${v===p.quality?' selected':''}>${v[0]!.toUpperCase()+v.slice(1)}</option>`).join('')}</select></div><div class="settings-row"><label for="set-motion">Reduce motion<small>Shorter celebrations and fewer effects</small></label><input id="set-motion" name="reduceMotion" type="checkbox"${p.reduceMotion?' checked':''}></div></form><p class="safe-note">Low quality limits render resolution and turns off shadows. These settings apply to the live 3D scene.</p>`,button(disabled?'Saving…':'Save settings','save-settings','primary',disabled)+button('Preview vendor voice','test-sound','',disabled));return;
 }
 if(modal==='age-required'){
  if(ageChoice&&typeof ageChoice==='object'){
   const product=billingProduct(ageChoice.billing.slice(4)),test=billingStatus?.mode==='test';
   panel('Continue to Stripe',`<p><strong>${escapeHTML(product?.name||'Your purchase')}</strong>${product?' · $'+(product.cents/100).toFixed(2)+(product.kind==='subscription'?' / month':''):''}</p>${test?'<p class="safe-note">Test payment · No real charge.</p>':''}${s.age==='denied'?'<p>Purchases are for adults 18 and over.</p>':'<label class="check-example"><input id="age-dialog-confirm" type="checkbox"> I’m 18 or older.</label>'}`,s.age==='denied'?button('Close','close','primary'):button('Continue to Stripe','confirm-age','primary',true));return;
  }
  panel('For adults 18 and over',s.age==='denied'?'<p>You can’t continue into this game if you’re under 18.</p>':'<p>Confirm your age eligibility before using game resources.</p><label class="check-example"><input id="age-dialog-confirm" type="checkbox"> I’m 18 or older.</label>',s.age==='denied'?button('Close','close','primary'):button('Continue','confirm-age','primary',!document.querySelector<HTMLInputElement>('#age-dialog-confirm')?.checked));return;
 }
 if(modal==='resume'){
  const r=s.round;if(!r){panel('No unfinished round','<p>Your last confirmed record has no active round.</p>',button('Back to the stall','close','primary'));return;}
  panel('Your round is still here',`<div class="eyebrow">${r.challenge?'Daily challenge':MODE_LABELS[r.mode]} · ${store.cloud?'Your account':'This browser'}</div><div class="result-grid"><div><strong>${isClearing(r.mode)?r.throws:r.ringsLeft}</strong><span>${isClearing(r.mode)?'Rings used':'Rings left'}</span></div><div><strong>${r.score}</strong><span>Points so far</span></div><div><strong>${availableRings(s)}</strong><span>Available rings</span></div></div><p>Resume the same saved round, without assigning more rings or charging coins again.</p>${r.challenge?'<p>The original 15-minute timer keeps running. Accepted challenge points stay if you end early.</p>':''}${r.pendingShot?`<div class="notice">${r.challenge?'Your accepted throw is saved. Resume its animation, or end the challenge and keep its verified points.':'A throw is paused. Resume it, or leave this round to discard its unconfirmed result.'}</div>`:''}`,button('Resume round','resume','primary')+button('Leave this round','leave','',disabled));return;
 }
 if(modal==='leave'||modal.startsWith('switch:')){
  const remaining=s.round?.ringsLeft??0;
  if(s.round?.challenge){panel('End this challenge?',`<p>Your verified challenge points stay on today’s and this week’s boards. The ${remaining} unthrown rings count as misses.</p><div class="notice">${s.round.challenge.firstAt?'Today’s formal attempt is used; ending does not reset it.':'No ring has been accepted yet, so your formal attempt is still available.'} Your Classic rings and coins stay unchanged.</div>`,button('Keep playing','close','primary')+button('End challenge','confirm-leave','',disabled));return;}

  panel(modal.startsWith('switch:')?`Switch to ${MODE_LABELS[modal.slice(7) as Mode]}?`:'Leave this round?',`<p>${isSpecial(s.round?.mode??'')?'Leaving closes this paid round. The entry fee is not refunded.':`The ${remaining} unused rings already assigned to this round will be forfeited.`}</p>${s.round?.pendingShot?'<p>The paused throw will be discarded without scoring. Spent coins and assigned rings are not refunded.</p>':''}<div class="notice">Other available rings and confirmed catches stay. An abandoned round does not count as a completed-round task.</div>`,button('Keep playing','close','primary')+button(modal.startsWith('switch:')?'Leave and switch':'Leave round','confirm-leave','',disabled));return;
 }
 if(modal==='expired'&&s.round?.challenge){panel('Challenge window ended',`<p>${s.round.challenge.firstAt?'The 15-minute challenge window has ended. Accepted points stay; unthrown rings count as misses.':'This prepared challenge belongs to an earlier UTC day. No ring was accepted, so it did not use your formal attempt.'}</p>`,button('Show result','expire','primary',disabled));return;}
 if(modal==='expired'){panel('This round has expired',`<p>The saved round is more than 24 hours old. Its unused assigned rings expire; your other available rings and confirmed catches stay.</p>${balance()}`,button('Check saved record','expire','primary',disabled));return;}
 if(modal==='result'){
  const r=s.round;if(!r)return;
  panel(`${r.challenge?'Daily challenge':MODE_LABELS[r.mode]} · ${r.status==='complete'?'Results':'Round ended'}`,ScoreResult(s,r)+`<div id="rank-result-summary" class="rank-result-link"><a href="${isSpecial(r.mode)?'/account/#scores':'/leaderboard/?period='+(r.challenge?'daily':'total')}">${isSpecial(r.mode)?'View special-mode history':r.challenge?'View daily &amp; weekly standings':'View total points leaderboard'} ↗</a><span>${isSpecial(r.mode)?'Special-mode points have their own history and do not enter the Classic leaderboard.':accountUser?'Checking your verified leaderboard points…':'Log in to join public rankings. Your personal points are saved.'}</span></div>`,button('Back to the stall','close')+button('Play again',r.challenge?'challenge-intro':isSpecial(r.mode)?`special:${r.mode}`:'classic-intro','primary')+button('My scores','scores'));return;
 }
 if(modal==='scores'){panel('My scores',ScoreHistory(s),button('Back to the stall','close','primary'));return;}
 if(modal.startsWith('detail:')){
  const p=productById(modal.slice(7));if(!p)return;
  panel(p.name,`<div class="eyebrow">${s.collection[p.id]?'Collected':'Not collected'}</div><img class="detail-image" src="${p.image}" alt="${escapeHTML(p.name+' · '+p.note)}"><p>${p.series} · ${p.note}. </p><div class="notice">${s.collection[p.id]?'Collected · First unlocked '+new Date(s.collection[p.id]!).toLocaleDateString('en-US',{timeZone:'UTC'})+'. Repeat catches keep this entry.':'Catch this figurine in Classic Toss or a special mode to add it to your collection.'}</div>`,button('Back to collection','close','primary')+href('Play TAOQUAN','/#game-viewport','button'));return;
 }
 if(modal==='save-error'||modal==='unknown'){
  const unknown=modal==='unknown';
  panel(unknown?'Checking the original action':'Progress hasn’t been saved',`<div class="notice error" role="alert">${escapeHTML(success||store.message||'This browser could not save the latest game record.')}</div><p>${unknown?'Your result is not confirmed. Check the original request before starting another resource action.':'Your last confirmed record is unchanged. Keep this page open and try again.'}</p>`,button('Check saved record','query-save','primary',disabled)+(!unknown&&lastOperation?button('Retry action','retry-save','',disabled):''));return;
 }
 if(modal==='privacy-choices'){
  panel('Privacy choices',(analytics.configured?'<p>Google Analytics measures visits and game events; Microsoft Clarity records masked interactions; Ahrefs measures traffic. These tools load only after you allow them. Reject or withdraw here at any time.</p>':'<p>Optional analytics is disabled in this environment. No analytics or advertising scripts are loaded.</p>')+'<p>Your choice does not affect gameplay.</p><p>Current analytics preference: <strong>'+analytics.consent+'</strong></p>',button('Reject optional analytics','consent:rejected','primary')+button('Allow optional analytics','consent:accepted'));return;
 }
 if(modal==='recovery'){
  panel('Start a fresh local record?',`<p>The current local record could not be read. Its original text will be copied to a local recovery key before a fresh record is created. This affects saved progress in this browser only.</p>`,button('Keep existing record','close','primary')+button('Back up and start fresh','recover','',disabled));
 }
}
async function startMode(mode:Mode,pack?:'rings-20'|'rings-100'):Promise<void> {
 if(!(modal==='classic-intro'||modal==='rings-low'||modal.startsWith('special:')?await acceptGameAge():requireAge(mode)))return;
 if(state().round?.status==='active'){if(state().round!.mode===mode&&!state().round!.challenge){closeModal();if(state().round?.pendingThrow)void runOriginalThrow(state().round!.pendingThrow!);return;}if(modal!==(isSpecial(mode)?'special:'+mode:'classic-intro')&&modal!=='rings-low'){openModal(isSpecial(mode)?'special:'+mode:'classic-intro');return;}}
 if(isSpecial(mode)||pack){try{await engine.prepare(mode,'');}catch{toast('The game view is not ready. No coins were charged.');return;}}
 const currentRound=state().round,replaceRound=currentRound?.status==='active'&&(currentRound.mode!==mode||!!currentRound.challenge);
 if(replaceRound){flightAbort?.abort();await physicsFlight;vendorFeedback.dismiss();}
 await transact({type:'start',mode,...(pack?{pack}:{}),...(replaceRound?{replaceRound:true}:{})},()=>{if(deviceLayout.startsWith('mobile-')){menuCollapsed=true;syncMenu();}ringScale=1;success='';closeModal();resizeMagicRing(1);if(!inLab)vendorFeedback.play('welcome');analytics.event('game_started',{mode});});
}
async function confirmAge():Promise<void> {
 const check=document.querySelector<HTMLInputElement>(dialog.open?'#age-dialog-confirm':'#age-confirm');if(!check?.checked||state().age==='denied')return;
 const choice=ageChoice;
 if(!await transact({type:'age',value:'accepted'}))return;
 closeModal();
 if(choice&&typeof choice==='object'){await dispatchBilling(choice.billing);return;}
 if(choice==='pack'){
  success='';openModal('exchange');
  return;
 }
 if(choice==='daily'){success='';openModal('daily');return;}
 if(choice==='share'){shareCardUrl='';success='';openModal('share');return;}
 if(choice){openModal(isSpecial(choice)?'special:'+choice:'classic-intro');return;}
 menuCollapsed=false;syncMenu();
}
function settingsFromForm():Settings {
 const form=document.getElementById('settings-form') as HTMLFormElement;const f=new FormData(form);
 return {sound:f.has('sound'),volume:Number(f.get('volume')),subtitles:f.has('subtitles'),quality:f.get('quality') as Settings['quality'],reduceMotion:f.has('reduceMotion')};
}
function soundCheck(settings=state().settings):void {
 if(!settings.sound||settings.volume===0){toast('Sound is off.');return;}
 try{audio??=new AudioContext();void audio.resume();const osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);gain.gain.setValueAtTime(settings.volume/100*.1,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.2);osc.frequency.value=660;osc.start();osc.stop(audio.currentTime+.2);}catch{toast('Audio could not start. Your sound preference is still saved.');}
}
async function querySave():Promise<void> {
 unreadable=false;
 try{await store.queryRemote();success='The original saved record has been checked.';repaint();closeModal();toast(success);}
 catch(e){success=e instanceof Error?e.message:'The saved record could not be checked.';modal=store.status==='corrupt'?'save-error':store.status==='failed'?'save-error':'unknown';renderModal();}
}
async function dispatch(action:string):Promise<void> {
  if(action==='toggle-site-nav'){
   const header=site.querySelector('.platform-nav'),expanded=!header?.classList.contains('nav-open');
   site.querySelectorAll('[data-action="toggle-site-nav"]').forEach(toggle=>toggle.setAttribute('aria-expanded',String(expanded)));header?.classList.toggle('nav-open',expanded);
   if(deviceLayout==='mobile-landscape'){menuCollapsed=true;tasksCollapsed=true;cancelGesture();syncTasks();}return;
  }
  if(action.startsWith('rank-')){await dispatchRanking(action);return;}
 if(action==='challenge-intro'){if(rankingLoading||!rankingData)await refreshRanking();openModal('challenge-intro');return;}
 if(action==='challenge-start'){
  if(!accountUser){openModal('account');return;}if(!await acceptGameAge())return;
  const r=state().round;
  if(r?.challenge&&r.status==='active'){if(isExpired(r,Date.now())){openModal('expired');return;}closeModal();if(r.pendingThrow)void runOriginalThrow(r.pendingThrow);return;}
  try{await engine.prepare('classic','');}catch{toast('The stall is not ready. No attempt was used.');return;}
  if(await transact({type:'challenge-start',...(r?.status==='active'?{replaceRound:true}:{})})){closeModal();menuCollapsed=true;tasksCollapsed=true;syncMenu();void refreshRanking();}return;
 }
 if(action==='upcoming-login'||action==='account'){if(accountUser&&!accountUnavailable){if(route==='/account/')document.getElementById('overview')?.scrollIntoView({behavior:'smooth'});else location.assign('/account/');}else openModal('account',action);return;}
 if(action.startsWith('ac-')){await dispatchAccountCenter(action);return;}
 if(action==='billing-refresh'){await refreshBilling();return;}
 if(action.startsWith('buy:')||action.startsWith('check-order:')||action==='billing-portal'){await dispatchBilling(action);return;}
 if(action==='google-login'){if(busy||state().round?.pendingShot){toast('Wait for the current throw to settle before logging in.');return;}const path=location.pathname+location.search+location.hash;try{rememberLoginPosition(sessionStorage,path,scrollX,scrollY);}catch{}accountMessage='';loginFlow.start(path);if(modal==='account')renderModal();return;}
 if(action==='google-login-focus'){loginFlow.focus();return;}
 if(action==='account-retry'){await loadAccount();return;}
 if(action==='account-logout'){if(busy||state().round?.pendingShot){toast('Wait for the current throw to settle before logging out.');return;}try{await logoutAccount();localStorage.removeItem('folkplay.account-id');location.assign('/');}catch{toast('Logout could not be confirmed. Please retry.');}return;}
 if(action==='upcoming-pricing'){
   site.querySelector('.platform-nav')?.classList.remove('nav-open');site.querySelectorAll('[data-action="toggle-site-nav"]').forEach(toggle=>toggle.setAttribute('aria-expanded','false'));syncMenu();openModal(action,action);return;
  }
 if(action==='toggle-menu'){
  if(state().round?.pendingShot){toast('Let this ring settle before changing the view.');return;}
  menuCollapsed=!menuCollapsed;if(!menuCollapsed&&tasksOverlay())tasksCollapsed=true;if(deviceLayout==='mobile-landscape'){site.querySelector('.platform-nav')?.classList.remove('nav-open');site.querySelectorAll('[data-action="toggle-site-nav"]').forEach(toggle=>toggle.setAttribute('aria-expanded','false'));}cancelGesture();if(!menuCollapsed&&deviceLayout==='mobile-landscape')vendorFeedback.dismiss();syncTasks();engine.configure(state().settings);return;
 }
 if(action==='toggle-tasks'||action==='close-tasks'){
  const opening=action==='toggle-tasks'&&tasksCollapsed;
  if(opening&&state().round?.pendingShot){toast('Let this ring settle before opening tasks.');return;}
  if(opening&&tasksOverlay())menuCollapsed=true;
  if(opening&&deviceLayout==='mobile-landscape'){site.querySelector('.platform-nav')?.classList.remove('nav-open');site.querySelectorAll('[data-action="toggle-site-nav"]').forEach(toggle=>toggle.setAttribute('aria-expanded','false'));}
  cancelGesture();setTasksCollapsed(!opening,true);if(!opening)site.querySelector<HTMLButtonElement>('.task-toggle')?.focus();return;
 }
 if(action==='task-play'){setTasksCollapsed(true);await dispatch('classic-intro');return;}
 if(action.startsWith('special:')){const mode=action.slice(8);if(isSpecial(mode))openModal(action,action);return;}
 if(action.startsWith('start-special:')){const mode=action.slice(14);if(isSpecial(mode))await startMode(mode);return;}
 if(action==='preview-credit'&&localTestCredits){await transact({type:'preview-credit'},()=>{closeModal();toast('5,000 test coins added. Local playtest only.');});return;}
 if(action==='classic-intro'){const r=state().round;if(r?.status==='active'&&r.mode==='classic'&&!r.challenge){await startMode('classic');return;}openModal(action,action);return;}
 if(busy&&action!=='privacy-choices')return;
 if(action==='close'){closeModal();return;}
 if(action==='confirm-age'){await confirmAge();return;}
 if(action==='deny-age'){await transact({type:'age',value:'denied'});return;}
 if(action==='settings'){openModal('settings',action);return;}
 if(action==='scores'){openModal('scores',action);return;}
 if(action==='sound'){await transact({type:'settings',value:{...state().settings,sound:!state().settings.sound}});return;}
 if(action==='save-settings'){await transact({type:'settings',value:settingsFromForm()},()=>{success='';closeModal();toast(accountUser?'Settings saved to your account.':'Settings saved in this browser.');});return;}
 if(action==='test-sound'){vendorFeedback.preview(settingsFromForm());return;}
 if(action==='exchange'){success='';openModal('exchange',action);return;}
 if(action==='daily'){if(requireAge('daily')){success='';openModal('daily',action);}return;}
 if(action.startsWith('quick-pack:')){
  if(state().age!=='accepted'){classicPack=action.slice('quick-pack:'.length) as typeof classicPack;openModal('exchange');return;}
  const offer=RULES.rings.packages.find(p=>p.id===action.slice('quick-pack:'.length));
  if(offer)await transact({type:'exchange',pack:offer.id},()=>toast(`${offer.rings} rings added for ${offer.coins} coins.`));
  return;
 }
 if(action.startsWith('classic-pack:')){classicPack=action.slice(13) as typeof classicPack;renderModal();return;}
 if(action==='classic-start'){await startMode('classic',state().inventory<20?classicPack:undefined);return;}
 if(action==='exchange-selected'){
  if(!await acceptGameAge())return;
  const offer=RULES.rings.packages.find(p=>p.id===classicPack)!;
  await transact({type:'exchange',pack:classicPack},()=>{if(route==='/account/'){success='';closeModal();toast(`${offer.rings} rings added to your available rings.`);}else{modal='classic-intro';success='';announce(`${offer.rings} rings added. Ready to start.`);}});return;
 }
 if(action==='inline-login'){if(await acceptGameAge())await transact({type:'login'},()=>{success='Login coins added.';announce(success);});return;}
 if(action==='refresh-booth'){if(route==='/daily-challenge/'||state().round?.status==='active'){toast('Finish this round before refreshing. Daily challenges use a fixed booth.');return;}if(!requireAge())return;try{await engine.prepare('classic','');}catch{toast('Wait for the booth to finish loading. No coins were used.');return;}await transact({type:'refresh-booth',expectedCost:refreshAllowance(state()).cost},()=>toast('Booth refreshed. Current prizes have a new arrangement.'));return;}
 if(action.startsWith('avatar-frame:')){if(!accountUser){openModal('account');return;}await transact({type:'avatar-frame',frame:action.slice(13) as import('./member-perks.js').AvatarFrame},()=>toast('Avatar frame saved. Your account and leaderboard use this frame.'));return;}
 if(action==='claim-checkin'){const before=state().coins;if(requireAge())await transact({type:'check-in'},()=>{success=(state().coins-before)+' check-in coins added.';analytics.event('daily_reward_claimed',{count:state().coins-before});if(modal)announce(success);else taskRewardFeedback(success);});return;}
 if(action==='claim-login'){const before=state().coins;if(requireAge())await transact({type:'login'},()=>{const coins=state().coins-before;success=coins+' login coins added.';analytics.event('daily_reward_claimed',{count:coins});if(modal)announce(success);else taskRewardFeedback(success);});return;}
 if(action.startsWith('mission:')){if(requireAge())await transact({type:'mission',mission:action.slice(8)},()=>{success='Task reward added to your coins.';if(modal)announce(success);else taskRewardFeedback(success);});return;}
 if(action==='share'){if(requireAge('share')){shareCardUrl='';success='';openModal('share',action);}return;}
 if(action==='share-refresh'){if(requireAge('share'))void prepareShareImage();return;}
 if(action.startsWith('share-platform:')){
  const platform=action.slice(15);if((platform!=='facebook'&&platform!=='x')||!requireAge('share')||!shareFile||sharePreparing||sharePublishing)return;
  // Open within the click gesture so asynchronous card creation does not trigger popup blocking.
  const target=window.open('about:blank','_blank');
  if(!target){success='Allow pop-ups to open the platform, then try again.';renderModal();return;}
  target.opener=null;target.document.title='Preparing your FolkPlay game card';target.document.body.textContent='Preparing your game card…';
  sharePublishing=true;success='';renderModal();
  try{
   shareCardUrl=shareCardUrl||await publishShareCard(shareFile,shareMode,shareScore);
   if(target.closed)throw new Error('Sharing was cancelled. Choose a platform to try again.');
   target.location.replace(platformShareUrl(platform,shareCardUrl));
   await transact({type:'share-start'},()=>{success='After publishing, return here to claim 30 coins.';announce(success);});
  }catch(error){target.close();success=error instanceof Error?error.message:'Sharing could not open. Please retry.';}
  finally{sharePublishing=false;if(modal==='share')renderModal();}return;
 }
 if(action==='share-download'){
  if(!requireAge('share')||!shareFile||!sharePreview||sharePreparing||sharePublishing)return;
  const link=document.createElement('a');link.href=sharePreview;link.download=shareFile.name;document.body.append(link);link.click();link.remove();
  await transact({type:'share-start'},()=>{success='Add the saved image to your post, then return here to claim.';announce(success);});return;
 }
 if(action==='share-device'){
  if(!requireAge('share')||!shareFile||sharePreparing||sharePublishing)return;
  if(!canShareImage(shareFile)){toast('Save the screenshot and attach it to your post.');return;}
  try{await navigator.share(imageShareData(shareFile));await transact({type:'share-start'},()=>{success='After publishing, return here to claim 30 coins.';announce(success);});}catch(error){if(!(error instanceof DOMException&&error.name==='AbortError')){success='Sharing could not open. Save the image instead.';renderModal();announce(success);}}return;
 }
 if(action==='claim-share'){
  if(!shareFile||!dailyAt(state(),Date.now()).shareStarted){toast('Choose a platform and publish your game first.');return;}
  if(requireAge('share'))await transact({type:'share-claim',confirmed:true},()=>{success='30 coins added.';announce(success);analytics.event('daily_reward_claimed',{count:30});});return;
 }
 if(action==='classic'){await startMode(action);return;}
 if(action==='resume'){if(isExpired(state().round,Date.now()))openModal('expired');else {closeModal();if(state().round?.pendingThrow)void runOriginalThrow(state().round!.pendingThrow!);}return;}
 if(action==='leave'){openModal('leave');return;}
 if(action==='confirm-leave'){
  const next=modal.startsWith('switch:')?modal.slice(7) as Mode:null;
  if(await transact({type:'leave',discardPending:true})){flightAbort?.abort();await physicsFlight;vendorFeedback.dismiss();engine.configureRound?.(state().round);if(next)openModal(isSpecial(next)?'special:'+next:next==='classic'?'classic-intro':'resume');else openModal('result');}return;
 }
 if(action==='expire'){flightAbort?.abort();await transact({type:'expire'},()=>{closeModal();toast('Expired round closed. Other rings and confirmed catches stay.');});return;}
 if(action==='query-save'){if(busy)return;await querySave();syncSaveUi();return;}
 if(action==='retry-save'&&lastOperation){const cmd=lastOperation;await transact(cmd,()=>{closeModal();toast('Action saved.');});return;}
 if(action==='privacy-choices'){openModal(action,action);return;}
 if(action.startsWith('consent:')){analytics.setConsent(action.slice(8) as 'accepted'|'rejected');try{localStorage.setItem(ANALYTICS_CHOICE_KEY,analyticsChoice(analytics.consent));}catch{/* Choice remains effective in this page. */}closeModal();syncAnalyticsNotice();if(analytics.requiresReload)location.reload();else toast('Analytics preference updated.');return;}
 if(action==='collection-reset'){filter='all';collectionGroup='all';collectionSort='catalog';repaintCollection();return;}
 if(action.startsWith('collection-series:')){const value=action.slice(18);if(COLLECTION_SERIES.includes(value)){collectionGroup=collectionGroup===value?'all':value;repaintCollection();}return;}
 if(action.startsWith('filter:')){filter=action.slice(7);repaintCollection();return;}
 if(action.startsWith('detail:')){openModal(action,action);return;}
 if(action==='reload-scene'&&!inLab){void mountLiveView();return;}
 if(action==='expand'){document.body.classList.toggle('game-expanded');document.querySelectorAll('[data-action=expand]').forEach(el=>{el.textContent=document.body.classList.contains('game-expanded')?'Exit expanded view':'Expand game';});if(dialog.open)closeModal();return;}
 if(action==='fullscreen'){
  if(site.querySelector('.game-shell')){
   try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(!document.body.classList.toggle('game-expanded'))document.querySelector<HTMLElement>('.game-shell')?.scrollIntoView();
    else await document.documentElement.requestFullscreen();
   }catch{toast('Expanded view is ready. Browser full screen is unavailable.');}
   if(dialog.open)closeModal();
  }
  return;
 }
 if(action==='reload-scene'){const art=document.getElementById('stall-art') as HTMLImageElement|null;if(art){document.querySelectorAll<HTMLSourceElement>('.scene source').forEach(s=>{s.srcset=(s.dataset.original||s.srcset).split('?')[0]+'?retry='+Date.now();});art.src=(art.dataset.original||art.src).split('?')[0]+'?retry='+Date.now();}return;}
 if(action==='restore-view'){try{engine.debugContext?.(false);await store.queryRemote();if(state().round)await engine.prepare(state().round!.mode,state().round!.id);viewInterrupted=false;repaint();closeModal();if(state().round?.pendingThrow)void runOriginalThrow(state().round!.pendingThrow!);else toast('Saved local record checked. No rings were charged again.');}catch{toast('The original saved view could not be restored yet. New throws stay paused.');}return;}
 if(action==='ring-smaller'||action==='ring-larger'){resizeMagicRing(ringScale+(action==='ring-smaller'?-.1:.1));return;}
 if(action==='skip-celebration'){engine.dismissFeedback?.();vendorFeedback.dismiss();const el=document.getElementById('catch-feedback');if(el)el.hidden=true;return;}
 if(physicsLab&&action==='debug:loss'){engine.debugContext?.(true);return;}
 if(physicsLab&&action==='debug:restore'){engine.debugContext?.(false);return;}
 if(action==='recover-prompt'){openModal('recovery');return;}
 if(action==='recover'){if(store.cloud){toast('Cloud records cannot be reset here. Contact support for recovery.');return;}
  try{const raw=localStorage.getItem(activeProgressKey);if(raw!==null)localStorage.setItem(BACKUP_KEY,raw);store.replaceFixture(newProgress(Date.now(),initialReduce));closeModal();repaint();toast('A fresh local record is ready. The original record was backed up locally.');}catch{toast('Recovery could not be saved. The existing record was kept.');}return;
 }
 if(inLab)await labAction(action);
}
import {Collection,PreviewNotice} from './components.js';
function repaintCollection():void {const active=document.activeElement as HTMLElement|null,focus=active?.dataset.action,focusId=active?.id;site.innerHTML=PreviewNotice()+Collection(state(),filter,collectionGroup,collectionSort);updateAccountUi();if(focus)focusAction(focus);else if(focusId)document.getElementById(focusId)?.focus();}
function openLinkedCollectible():void{if(route!=='/collection/'||modal)return;let name='';try{name=decodeURIComponent(location.hash.slice(1));}catch{return;}const product=productById(name);if(product){openModal('detail:'+product.id);}}
window.addEventListener('hashchange',openLinkedCollectible);
async function mountLiveView():Promise<void> {
 const viewport=document.getElementById('game-viewport'),host=document.getElementById('webgl-host');if(!viewport||!host||sceneLoading)return;
 const loading=document.getElementById('game-loading')!,error=document.getElementById('game-load-error')!;
 sceneLoading=true;loading.hidden=false;error.hidden=true;loading.textContent='Loading the 3D view…';
 const slow=window.setTimeout(()=>{if(sceneLoading)loading.textContent='Still opening the stall… Large game assets can take longer on a slow connection.';},12000);
 try{await engine.mount?.(host);loading.textContent='Preparing your booth…';await engine.prepare(state().round?.mode??'classic',state().round?.id??'');loading.hidden=true;error.hidden=true;syncGamePause();sceneReadyForShare=true;analytics.event('game_loaded');maybeAccountShare();}
 catch{loading.hidden=true;error.hidden=false;announce('The 3D view could not start. Your saved coins, rings and scores are unchanged. Retry the view.');}
 finally{clearTimeout(slow);sceneLoading=false;}
}
function bindScene():void {
 const viewport=document.getElementById('game-viewport');if(!viewport)return;
 const notice=document.querySelector<HTMLElement>('.preview-notice');if(notice)document.documentElement.style.setProperty('--preview-height',notice.offsetHeight+'px');
 if(viewport.dataset.bound==='true')return;
 viewport.dataset.bound='true';
 if(!inLab){void mountLiveView();}
 else {
  const art=document.getElementById('stall-art') as HTMLImageElement;
  const loading=document.getElementById('game-loading')!,error=document.getElementById('game-load-error')!;
  art.dataset.original=art.src;viewport.querySelectorAll<HTMLSourceElement>('source').forEach(source=>{source.dataset.original=source.srcset;});
  loading.hidden=art.complete;art.onload=()=>{loading.hidden=true;error.hidden=true;};art.onerror=()=>{loading.hidden=true;error.hidden=false;};
 }
 const surface=document.createElement('div');surface.className='throw-surface';surface.setAttribute('aria-hidden','true');viewport.append(surface);
 const touches=new Map<number,{x:number;y:number}>();let pinch:{distance:number;scale:number}|null=null,wasPinch=false;
 cancelGesture=()=>{const pointers=new Set([...touches.keys(),...(dragging?[dragging.pointer]:[])]);for(const pointer of pointers)if(surface.hasPointerCapture(pointer))surface.releasePointerCapture(pointer);dragging=null;touches.clear();pinch=null;wasPinch=false;};
 surface.addEventListener('pointerdown',e=>{
  if(inputBlocked()||dialog.open||document.hidden)return;
  if(state().round?.status!=='active'){
   const rect=viewport.getBoundingClientRect();
   if(e.button===0&&!busy&&(!engine.canGrabRing||engine.canGrabRing((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2))){e.preventDefault();openModal(route==='/daily-challenge/'?'challenge-intro':'classic-intro');}
   return;
  }
  if(state().round?.mode==='magic'&&!state().round?.pendingShot){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});surface.setPointerCapture(e.pointerId);if(touches.size>=2){const [a,b]=[...touches.values()];pinch={distance:Math.max(1,Math.hypot(a!.x-b!.x,a!.y-b!.y)),scale:ringScale};wasPinch=true;dragging=null;return;}}
 if(e.button!==0||busy||dialog.open||state().round?.status!=='active'||state().round?.pendingShot)return;const bounds=viewport.getBoundingClientRect();if(engine.canGrabRing&&!engine.canGrabRing((e.clientX-bounds.left)/bounds.width*2-1,1-(e.clientY-bounds.top)/bounds.height*2))return;vendorFeedback.dismiss();dragging={x:e.clientX,y:e.clientY,time:performance.now(),pointer:e.pointerId};surface.setPointerCapture(e.pointerId);refreshAim();});
 surface.addEventListener('pointermove',e=>{
  if(inputBlocked())return;
  if(touches.has(e.pointerId))touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&touches.size>=2){const [a,b]=[...touches.values()];resizeMagicRing(pinch.scale*Math.hypot(a!.x-b!.x,a!.y-b!.y)/pinch.distance);return;}
 if(!dragging)return;const rect=viewport.getBoundingClientRect();aim=dragAim(e.clientX-dragging.x,dragging.y-e.clientY,rect.width,rect.height);refreshAim();});
 surface.addEventListener('pointercancel',cancelGesture);
 surface.addEventListener('pointerup',e=>{touches.delete(e.pointerId);if(wasPinch){dragging=null;if(touches.size===0){pinch=null;wasPinch=false;}return;}const start=dragging;dragging=null;if(!start||start.pointer!==e.pointerId)return;const dy=start.y-e.clientY;if(dy<18){toast('Throw cancelled. No ring used.');return;}const rect=viewport.getBoundingClientRect();aim=dragAim(e.clientX-start.x,dy,rect.width,rect.height);refreshAim();void throwRing(aim.x,aim.power);});
 viewport.addEventListener('keydown',e=>{if(inputBlocked()||dialog.open)return;if(e.key==='['||e.key===']'){e.preventDefault();resizeMagicRing(ringScale+(e.key==='['?-.1:.1));return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(state().round?.pendingShot)return;aim={x:Math.max(-1,Math.min(1,aim.x+(e.key==='ArrowLeft'?-.025:e.key==='ArrowRight'?.025:0))),power:Math.max(0,Math.min(1,aim.power+(e.key==='ArrowUp'?.025:e.key==='ArrowDown'?-.025:0)))};refreshAim();announce('Aim '+aim.x.toFixed(2)+', strength '+Math.round(aim.power*100)+' percent');}if(e.key===' '||e.key==='Enter'){e.preventDefault();void throwRing(aim.x,aim.power);}});
}
async function throwRing(x:number,power:number):Promise<void> {
 
 if(inputBlocked()||busy||dialog.open||preparingEngine||physicsFlight)return;
 const r=state().round;if(route==='/daily-challenge/'&&!r?.challenge){await refreshRanking();openModal('challenge-intro');return;}if(!r||r.status!=='active'){if(route==='/daily-challenge/'){await refreshRanking();openModal('challenge-intro');}else openModal('classic-intro');return;}
 if(!requireAge())return;
 if(viewInterrupted){openModal('graphics');return;}
 if(isExpired(r,Date.now())){openModal('expired');return;}
 if(r.pendingThrow){openModal('resume');return;}
 const releaseViewport=document.getElementById('game-viewport');if(releaseViewport)releaseViewport.dataset.releaseStartedAt=String(performance.now());
 preparingEngine=true;try{await engine.prepare(r.mode,r.id);}catch{viewInterrupted=true;openModal('graphics');return;}finally{preparingEngine=false;}
 if(inputBlocked()||dialog.open||document.hidden)return;
 const shot=id(),command:Command={type:'throw',shot,input:engine.captureInput?.({x,power,...(r.mode==='magic'?{ringScale}:{})})??{x,power,...(r.mode==='magic'?{ringScale}:{})}};
 // Apply the same normalization (including shower seed) to a disposable copy.
 // Wallet, score and saved progress change only through the original command.
 let preview:Round;try{preview=applyCommand(state(),command,'preview-'+shot,Date.now()).round!;}catch(error){toast(error instanceof Error?error.message:'Throw unavailable');return;}
 const acceptance=new ThrowAcceptance();engine.setThrowPending?.(true);engine.configureRound?.(preview);
 const surface=site.querySelector<HTMLElement>('#game-viewport');if(surface){surface.dataset.shotState='in-flight';surface.setAttribute('aria-busy','true');}
 site.querySelectorAll<HTMLInputElement>('#throw-power,#ring-size').forEach(input=>{input.disabled=true;});
 if(!inLab){vendorFeedback.beginShot(shot);vendorFeedback.warm();vendorFeedback.playForShot(shot,'throw');}
 const flight=runOriginalThrow(preview.pendingThrow!,{round:preview,acceptance});
 let accepted=false;
 try{accepted=await transact(command);}finally{
  acceptance.confirm(accepted);engine.setThrowPending?.(false);
  if(!accepted){flightAbort?.abort();engine.configureRound?.(state().round);}
 }
 await flight;
}
async function runOriginalThrow(pending:PendingThrow,preview?:{round:Round;acceptance:ThrowAcceptance}):Promise<void> {
 if(physicsFlight)return physicsFlight;
 flightAbort=new AbortController();if(!inLab)vendorFeedback.beginShot(pending.shot);
 physicsFlight=(async()=>{
  try{
   const r=preview?.round??state().round;if(!r||r.status!=='active'||r.pendingShot!==pending.shot)return;
   if(!preview)await engine.prepare(r.mode,r.id);
   const checkpoint=async(step:number)=>{await preview?.acceptance.require();try{await store.commit({type:'checkpoint',shot:pending.shot,step},pending.shot+':checkpoint:'+step);}catch(error){engine.setPaused?.(true);success=error instanceof Error?error.message:'The original throw could not be saved.';openModal(store.pending?'unknown':'save-error');throw error;}};
   const predicted=await engine.throw(pending,flightAbort!.signal,pending,inLab?undefined:checkpoint);
   await preview?.acceptance.require();
   const authoritative=state().round?.pendingThrow?.authoritative??pending.authoritative;
   const result=authoritative?{...authoritative,landings:[{position:authoritative.position,rotation:authoritative.rotation}]}:predicted;
   if(state().round?.id!==r.id||state().round?.pendingShot!==pending.shot||state().round?.status!=='active')return;
   const fresh=!!result.product&&!state().collection[result.product];
   const before=structuredClone(state().round!);
   if(await transact({type:'settle',shot:pending.shot,...result})){
    const award=state().round!.lastAward!,confirmed=settledFeedback(before,state().round,pending.shot);engine.feedback?.(result,award);
    const head=award.kind==='vendor',headCount=state().round?.vendorHits??0;
    const missEvent=result.position?Math.abs(result.position.x)>1.8?'miss-wide':result.position.z>1.65?'miss-short':result.position.z< -2.6?'miss-long':'miss':'miss';
    if(!inLab)vendorFeedback.playForShot(pending.shot,confirmed?(head?(headCount>=5?'crown':headCount>1?'repeat-head':'head'):award.base>=5?'rare-catch':fresh&&r.mode==='classic'?'new-collection':'catch'):missEvent);
    if(confirmed)soundCheck();
    const celebration=document.getElementById('catch-feedback');
    if(celebration){celebration.hidden=!confirmed;if(confirmed){
     celebration.querySelector('strong')!.textContent=`+${confirmed.points}`;
     const name=head?'The stallholder':productById(result.product??'')?.name??'Confirmed catches';
     celebration.querySelector('span')!.textContent=`${fresh?'New collectible · ':''}${name} · Round score ${confirmed.score}${award.bonus?' · Streak bonus +'+award.bonus:''}`;
     const collectionLink=celebration.querySelector<HTMLAnchorElement>('[data-catch-collection]');if(collectionLink){collectionLink.hidden=!fresh||!result.product;collectionLink.href='/collection/#'+(result.product||'');}
     celebration.dataset.shot=pending.shot;
     setTimeout(()=>{if(celebration.dataset.shot===pending.shot)celebration.hidden=true;},state().settings.reduceMotion?1800:3000);
    }}
    analytics.event('ring_thrown',{mode:r.mode});if(confirmed)analytics.event('ring_hit',{mode:r.mode,...(result.product?{product_id:result.product}:{})});if(fresh&&confirmed)analytics.event('toy_unlocked',{mode:r.mode});if(state().round?.status==='complete')analytics.event('round_completed',{mode:r.mode,score:state().round!.score});
    if(state().round?.status==='complete')openModal('result');else if(state().round?.status==='expired')openModal('result');else announce(confirmed?`Catch confirmed · +${confirmed.points} points · Round score ${confirmed.score}`:'Ring settled · no points added.');
   }
  }catch{const saved=state().round;if(saved?.status==='active'&&saved.pendingShot){engine.setPaused?.(true);if(!modal)toast('The original throw is saved. Resume it to continue; no extra ring will be charged.');}}
 })().finally(()=>{physicsFlight=null;flightAbort=null;});return physicsFlight;
}
function renderLab():void {
 const target=document.getElementById('test-lab');if(!target)return;
 target.innerHTML=`<section class="test-lab"><div><h2>Frontend UI test tools</h2><p>Manual fixture outcomes, not 3D physics. Uses this browser’s separate preview record.</p></div><div class="lab-actions">${button('Test hit','test-hit','primary')}${button('Test miss','test-miss')}${button('Finish test round','test-finish')}${button('Classic Toss','classic')}${button('Daily rewards','daily')}${button('Resume dialog','test-resume')}${button('Leave dialog','leave')}${button('View interruption','test-interruption')}${button('Scene load failure','test-load-failure')}</div><h3>Load an explicit test scenario</h3><div class="lab-actions">${[['new','New player'],['low','Low coins'],['task','Task ready'],['resume','Saved round'],['expired','Expired round']].map(([key,label])=>button(label!,'fixture:'+key)).join('')}</div><h3>Next save: controlled fault</h3><div class="lab-actions">${button('Fail before write','fault:fail')}${button('Lose confirmation after write','fault:unknown')}${button('Restore storage / query','query-save')}${button('Recovery dialog','test-corrupt')}</div><p>Pending test shot: <code>${state().round?.pendingShot?'yes':'none'}</code> · Store: <strong>${store.status}</strong></p></section>`;
}
async function labAction(action:string):Promise<void> {
 if(action==='test-interruption'){if(engine instanceof ManualFixtureEngine)engine.interrupt();return;}
 if(action==='test-load-failure'){const art=document.getElementById('stall-art') as HTMLImageElement;document.querySelectorAll<HTMLSourceElement>('.scene source').forEach(s=>{s.srcset='/__dev/missing-stall.webp';});art.src='/__dev/missing-stall.webp';return;}
 if(action==='test-hit'||action==='test-miss'){if(engine instanceof ManualFixtureEngine)engine.next=action==='test-hit'?{product:'bamboo-panda',points:2}:{product:null,points:0};await throwRing(0,.5);return;}
 if(action==='test-finish'){
  if(engine instanceof ManualFixtureEngine)engine.next={product:null,points:0};
  for(let i=0;i<20;i++){const r=state().round;if(!r||r.status!=='active')break;await throwRing(0,.5);if(store.status!=='ready')break;}return;
 }
 if(action==='test-resume'){openModal('resume');return;}
 if(action.startsWith('fault:')){fault=action.slice(6) as 'fail'|'unknown';toast('Controlled storage fault armed for the next test save.');return;}
 if(action==='test-corrupt'){openModal('recovery');return;}
 if(action.startsWith('fixture:')){
  const key=action.slice(8);let s=newProgress(Date.now(),initialReduce);if(key!=='new')s=applyCommand(s,{type:'age',value:'accepted'},'fixture-age',Date.now());
  if(key==='low')s.coins=10;
  if(key==='task')s.daily.throws=10;
  if(key==='resume'||key==='expired'){
   s.inventory=100;s=applyCommand(s,{type:'start',mode:'classic'},'fixture-round',Date.now());s.round!.throws=7;s.round!.ringsLeft=13;s.round!.score=6;s.round!.hits=3;if(key==='expired')s.round!.createdAt=Date.now()-25*3600000;
  }
  try{unreadable=false;fault='none';store.replaceFixture(s);closeModal();repaint();toast('Explicit test scenario loaded.');if(key==='resume')openModal('resume');if(key==='expired')openModal('expired');}catch{toast('Test fixture could not be saved.');}return;
 }
}
document.addEventListener('click',e=>{const anchor=(e.target as Element).closest<HTMLAnchorElement>('a[href]');if(returningFromModal&&anchor&&anchor.origin===location.origin){e.preventDefault();queuedNavigation=anchor.href;return;}const target=(e.target as Element).closest<HTMLElement>('[data-action]');if(!target||target instanceof HTMLButtonElement&&target.disabled)return;const action=target.dataset.action;if(action){e.preventDefault();void dispatch(action);}});
document.addEventListener('change',e=>{const input=e.target as HTMLInputElement;if(input.id==='collection-series'){collectionGroup=input.value;repaintCollection();return;}if(input.id==='collection-sort'){collectionSort=input.value;repaintCollection();return;}if(input.id==='rank-country-filter'){rankingCountry=input.value;rankingOffset=0;void refreshRanking();return;}if(input.id==='age-inline-confirm'){inlineAgeAccepted=input.checked;renderModal();return;}if(input.id==='age-confirm'||input.id==='age-dialog-confirm'){const scope=input.id==='age-confirm'?site:dialog;const btn=scope.querySelector<HTMLButtonElement>('[data-action="confirm-age"]');if(btn)btn.disabled=!input.checked;}});
dialog.addEventListener('cancel',e=>{e.preventDefault();closeModal();});
window.addEventListener('popstate',()=>{if(returningFromModal){returningFromModal=false;dialog.dataset.navigation='closed';if(queuedNavigation){const url=queuedNavigation;queuedNavigation=null;queuedModal=null;location.assign(url);return;}const next=queuedModal;queuedModal=null;if(next)openModal(next.name,next.trigger);return;}if(dialog.open)closeModal(true);});
window.addEventListener('resize',()=>{const notice=document.querySelector<HTMLElement>('.preview-notice');if(notice)document.documentElement.style.setProperty('--preview-height',notice.offsetHeight+'px');if(dragging){cancelGesture();announce('Throw cancelled because the viewport changed. No ring was used.');}syncDeviceLayout();});
touchPointer.addEventListener('change',syncDeviceLayout);
window.addEventListener('storage',async e=>{if(e.key===ANALYTICS_CHOICE_KEY){analytics.setConsent(savedAnalyticsConsent(e.newValue));syncAnalyticsNotice();if(analytics.requiresReload)location.reload();return;}if(e.key==='folkplay.account-id'){location.reload();return;}if(e.key===activeProgressKey&&!busy&&!store.pending){try{await store.queryRemote();repaint();if(modal)renderModal();toast('Progress updated from another tab.');}catch{success='Progress could not be read from another tab.';openModal('save-error');}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){syncGamePause();cancelGesture();pageWasHidden=true;vendorFeedback.dismiss();void audio?.suspend();}else{syncDeviceLayout();const day=new Date().toISOString().slice(0,10);if(day!==currentDay){currentDay=day;shareCardUrl='';repaint();if(modal==='daily'||modal==='share')renderModal();}if(pageWasHidden&&isGame()&&isExpired(state().round,Date.now()))openModal('expired');pageWasHidden=false;}});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('game-expanded');});
window.addEventListener('pagehide',()=>{if(sharePreview)URL.revokeObjectURL(sharePreview);shareRequest++;dragging=null;vendorFeedback.dispose();unsubscribeEngine();engine.dispose();});
try{const saved=savedAnalyticsConsent(localStorage.getItem(ANALYTICS_CHOICE_KEY));if(saved!=='unset')analytics.setConsent(saved);}catch{/* Default remains unset and no tracker loads. */}
syncAnalyticsNotice();
document.addEventListener('input',e=>{const el=e.target as HTMLInputElement;if(el.id==='ring-size')resizeMagicRing(Number(el.value));if(el.id==='throw-power'){if(inputBlocked()||state().round?.pendingShot||dialog.open)return;aim={...aim,power:Number(el.value)/100};refreshAim();}});
const hadActive=state().round?.status==='active';
ringScale=state().round?.pendingThrow?.ringScale??state().round?.ringScale??1;
repaint();
if(store.status==='corrupt'){success=store.message;openModal('save-error');dialog.querySelector('.panel-body')?.insertAdjacentHTML('beforeend',button('Choose recovery','recover-prompt'));}
else if(isGame()&&hadActive&&!accountChecking){if(isExpired(state().round,Date.now()))openModal('expired');else if(state().round?.pendingShot)openModal('resume');else announce('Your saved round is ready. Continue playing.');}
function renderPhysicsLab():void{if(document.getElementById('physics-test-lab'))return;const lab=document.createElement('section');lab.id='physics-test-lab';lab.className='test-lab';lab.innerHTML='<h2>Real game diagnostics</h2><p>Isolated local test progress. No manual hit injection. Frame metrics describe this browser only.</p>'+button('Simulate graphics interruption','debug:loss')+button('Restore graphics','debug:restore')+'<pre id="engine-diagnostics">Waiting for actual renderer metrics…</pre>';site.append(lab);}
if(physicsLab)setInterval(()=>{const el=document.getElementById('engine-diagnostics'),raw=document.getElementById('webgl-host')?.dataset.diagnostics;if(el&&raw)el.textContent=JSON.stringify(JSON.parse(raw),null,2);},1000);

if(localTestCredits&&store.status==='ready'&&!state().previewCreditGranted)void transact({type:'preview-credit',initial:true},()=>toast('5,000 test coins added. Local playtest only.'));

window.setInterval(()=>{const day=new Date().toISOString().slice(0,10);if(day!==currentDay&&!busy&&!dragging&&!state().round?.pendingShot){currentDay=day;shareCardUrl='';repaint();if(modal==='daily'||modal==='share')renderModal();}},30000);

document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||dialog.open)return;
 if(deviceLayout==='mobile-landscape'&&site.querySelector('.platform-nav.nav-open')){e.preventDefault();e.stopPropagation();void dispatch('toggle-site-nav');site.querySelector<HTMLButtonElement>('.mobile-site-menu')?.focus();return;}
 if(!tasksCollapsed){e.preventDefault();e.stopPropagation();setTasksCollapsed(true,true);site.querySelector<HTMLButtonElement>('.task-toggle')?.focus();return;}
 if(deviceLayout==='mobile-landscape'&&!menuCollapsed){e.preventDefault();e.stopPropagation();void dispatch('toggle-menu');site.querySelector<HTMLButtonElement>('.menu-toggle[data-action="toggle-menu"]')?.focus();}
},true);

function syncSaveUi():void{
 const feedback=saveFeedback(busy?'pending':store.status,store.cloud,accountUnavailable);
 if(store.cloud&&!navigator.onLine){feedback.label='Cloud save · Offline';feedback.kind='error';feedback.help='Reconnect, then check the original saved action before retrying.';}
 document.querySelectorAll<HTMLElement>('[data-save-label]').forEach(el=>{el.textContent=accountChecking?'Checking cloud save…':feedback.label;el.dataset.saveState=accountChecking?'pending':feedback.kind;el.title=feedback.help;});
 document.querySelectorAll<HTMLElement>('[data-save-status]').forEach(root=>{let control=root.querySelector<HTMLButtonElement>('.save-check');if(feedback.kind==='error'&&!accountChecking){if(!control){control=document.createElement('button');control.type='button';control.className='button save-check';root.append(control);}control.textContent=accountUnavailable?'Reconnect':'Check save';control.dataset.action=accountUnavailable?'account-retry':'query-save';}else control?.remove();});
}
function updateAccountUi():void{
 site.querySelectorAll<HTMLElement>('.nav-account').forEach(el=>{el.innerHTML=accountChecking?'Checking…':accountUser?'<img class="ac-nav-avatar" src="'+productById(accountDashboard?.profile?.avatar||'bamboo-panda')!.image+'" width="29" height="29" alt=""><span>My account</span>':'Log in';el.setAttribute('aria-label',accountUser?'My account':'Log in with Google');});
 syncSaveUi();
}
async function loadAccount():Promise<void>{
 if(CONFIG.stage!=='production')return;
 accountChecking=true;accountUnavailable=false;syncGamePause();updateAccountUi();if(modal==='account')renderModal();
 try{
  const session=await accountSession();
  if(session.user){
   accountUser=session.user;
   if(!session.progress&&store.status==='corrupt'){accountUnavailable=true;accountMessage='Recover this browser’s unreadable guest save before linking it.';return;}
   // Snapshot the guest record before selecting an account-scoped local mirror.
   const cloud=session.progress||await importAccount(state());
   activeProgressKey=STORAGE_KEY+'.account.'+session.user.id;
   try{localStorage.setItem('folkplay.account-id',session.user.id);}catch{/* Cloud saving does not require local storage. */}
   store.attachRemote(accountRemote,cloud);
  }else{
   const previous=localStorage.getItem('folkplay.account-id');localStorage.removeItem('folkplay.account-id');
   if(previous&&store.cloud){location.reload();return;}
  }
  accountMessage='';
 }catch{
  const hadAccount=!!accountUser||!!localStorage.getItem('folkplay.account-id')||new URL(location.href).searchParams.get('auth')==='signed-in';
  accountUnavailable=hadAccount;accountMessage='Account service is unavailable. Please retry.';
 }finally{
  accountChecking=false;repaint();if(modal==='account')renderModal();syncGamePause();if(route==='/pricing/'||route==='/account/')void refreshBilling();if(route==='/account/')void refreshAccountDashboard();openLinkedCollectible();maybeAccountShare();if(route==='/leaderboard/'||route==='/daily-challenge/')void refreshRanking();
 }
 const status=new URL(location.href).searchParams.get('auth');
 if(status){const clean=new URL(location.href);clean.searchParams.delete('auth');history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);if(status!=='signed-in'){accountMessage=status==='cancelled'?'Google login was cancelled. Your guest progress is unchanged.':'Google login could not finish. Please retry.';openModal('account');}else if(accountUser)toast('Logged in. Your account progress is ready.');}
 if(status){const position=takeLoginPosition(sessionStorage,location.pathname+location.search+location.hash);if(position)requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo(position.x,position.y)));}
 if(accountUser&&isGame()&&state().round?.status==='active'&&!modal){if(isExpired(state().round,Date.now()))openModal('expired');else if(state().round?.pendingShot)openModal('resume');}
}
void loadAccount();
if(route==='/collection/'&&CONFIG.stage!=='production')openLinkedCollectible();
if(route==='/pricing/')void refreshBilling();
window.addEventListener('online',()=>{syncSaveUi();announce('Connection restored. Check any unconfirmed save before retrying.');});
window.addEventListener('offline',()=>{syncSaveUi();announce(store.cloud?'You are offline. Keep this page open to protect your current progress.':'You are offline. Guest progress stays in this browser.');});
window.addEventListener('pageshow',()=>{if(route==='/pricing/'&&!billingBusy&&Date.now()-billingCheckedAt>1000)void refreshBilling();});
window.addEventListener('focus',()=>{if(route==='/pricing/'&&!billingBusy&&Date.now()-billingCheckedAt>15000)void refreshBilling();});

function renderBillingUi():void{
 const root=document.getElementById('pricing-root');if(!root){renderAccountUi();return;}
 const focused=(document.activeElement as HTMLElement)?.dataset.action;
 root.innerHTML=PricingContent(state(),billingStatus,billingMessage,billingBusy,billingChecking,billingAction);
 if(focused?.startsWith('buy:')||focused?.startsWith('check-order:'))focusAction(focused);
}

function renderAccountUi():void{
 const root=document.getElementById('account-root');if(!root)return;
 const focus=(document.activeElement as HTMLElement|null)?.dataset.action;
 root.innerHTML=AccountContent(state(),{data:accountUser&&accountDashboard?.user.id===accountUser.id?accountDashboard:null,billing:billingStatus,loading:accountChecking||accountDashboardLoading,authenticated:!!accountUser,message:accountMessage||accountDashboardMessage,tab:accountTab,allScores:accountAllScores,billingMessage,billingChecking,billingBusy});
 syncAccountSections();
 if(accountInitialAnchorPending&&accountDashboard&&!accountDashboardLoading&&!billingChecking){accountInitialAnchorPending=false;const anchor=location.hash;if(['#overview','#scores','#rankings','#collectibles','#membership','#account-settings'].includes(anchor))requestAnimationFrame(()=>document.querySelector(anchor)?.scrollIntoView());}
 if(focus?.startsWith('avatar-frame:'))focusAction(focus);
 if(focus?.startsWith('ac-')||focus==='claim-login')focusAction(focus);
}
async function refreshAccountDashboard():Promise<void>{
 if(route!=='/account/')return;
 const sequence=++accountDashboardRequest,uid=accountUser?.id;
 if(!uid){accountDashboard=null;accountDashboardLoading=false;renderAccountUi();return;}
 accountDashboardLoading=true;renderAccountUi();
 try{
  const data=await loadAccountDashboard();
  if(sequence!==accountDashboardRequest||accountUser?.id!==uid)return;
  if(data.user.id!==uid)throw new Error('Your account changed. Please reconnect.');
  if(!store.pending&&!busy&&data.progress.revision>=state().revision){store.attachRemote(accountRemote,data.progress);}
  accountDashboard=data;accountDashboardMessage='';
 }catch(error){if(sequence===accountDashboardRequest)accountDashboardMessage=error instanceof Error?error.message:'Account overview could not be loaded. Please retry.';}
 finally{if(sequence===accountDashboardRequest){accountDashboardLoading=false;renderAccountUi();updateAccountUi();}}
}
async function saveAccountProfile(value:unknown):Promise<void>{
 const response=await fetch('/api/leaderboards/profile',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-FolkPlay-Request':'1'},body:JSON.stringify(value),signal:AbortSignal.timeout(20000)});
 const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||'Your profile could not be saved.');
 await refreshAccountDashboard();
}
async function dispatchAccountCenter(action:string):Promise<void>{
 if(action==='ac-refresh'){if(store.pending||busy){toast('Wait for the original action to finish before checking sync.');return;}await loadAccount();return;}
 if(!accountUser||!accountDashboard){openModal('account');return;}
 if(action.startsWith('ac-tab:')){const tab=action.slice(7);if(['classic','special','daily'].includes(tab)){accountTab=tab as AccountTab;accountAllScores=false;renderAccountUi();}return;}
 if(action==='ac-all-scores'){accountAllScores=!accountAllScores;renderAccountUi();return;}
 if(action==='ac-edit-profile'){openModal('account-profile',action);return;}
 if(action==='ac-activity'){openModal('account-activity',action);return;}
 if(action==='ac-delete'){openModal('account-delete',action);return;}
 if(action==='ac-visibility'&&accountDashboard.profile&&!accountDashboardLoading){
  accountDashboardLoading=true;renderAccountUi();
  try{await saveAccountProfile({...accountDashboard.profile,listed:!accountDashboard.profile.listed});toast('Leaderboard visibility updated.');}
  catch(error){accountDashboardLoading=false;accountDashboardMessage=error instanceof Error?error.message:'Visibility could not be saved.';renderAccountUi();}
 }
}
function maybeAccountShare():void{
 if(!requestedAccountShare||!isGame()||!sceneReadyForShare||accountChecking||accountUnavailable||modal||state().round?.pendingShot)return;
 requestedAccountShare=false;const clean=new URL(location.href);clean.searchParams.delete('share');history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);void dispatch('share');
}
document.addEventListener('submit',async e=>{
 const form=e.target;if(!(form instanceof HTMLFormElement)||form.id!=='account-profile-form')return;e.preventDefault();
 const input=new FormData(form),submit=form.querySelector<HTMLButtonElement>('[type="submit"]');if(!submit||submit.disabled)return;submit.disabled=true;
 try{await saveAccountProfile({nickname:input.get('nickname'),avatar:input.get('avatar'),listed:input.has('listed')});closeModal();toast('Your public profile is saved.');}
 catch(error){const message=form.querySelector<HTMLElement>('#ac-profile-error');if(message){message.textContent=error instanceof Error?error.message:'Could not save your profile.';message.hidden=false;}submit.disabled=false;}
});
async function refreshBilling():Promise<void>{
 if(route!=='/pricing/'&&route!=='/account/')return;
 const request=++billingRequestSequence;billingChecking=true;renderBillingUi();
 try{const status=await loadBilling();if(request!==billingRequestSequence)return;billingStatus=status;billingMessage='';}
 catch{if(request!==billingRequestSequence)return;billingStatus=null;billingMessage='We could not check purchase availability. Choose Retry purchase availability below.';}
 finally{if(request===billingRequestSequence){billingChecking=false;billingCheckedAt=Date.now();renderBillingUi();}}
 if(request!==billingRequestSequence)return;
 const order=new URL(location.href).searchParams.get('order');
 if(order&&/^buy-[a-f0-9-]{36}$/.test(order)&&billingStatus?.user){const clean=new URL(location.href);clean.searchParams.delete('order');history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);await dispatchBilling('check-order:'+order);}
 if(new URL(location.href).searchParams.get('checkout')==='cancelled'){billingMessage='Checkout cancelled. No coins were added.';renderBillingUi();}
 const selected=requestedTestCheckout(location.href,billingStatus);
 if(selected&&accountUser&&!accountChecking&&!modal&&!billingBusy){
  const clean=new URL(location.href);clean.searchParams.delete('product');history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);
  await dispatchBilling('buy:'+selected.id);
 }
}
async function dispatchBilling(action:string):Promise<void>{
 if(billingBusy)return;
 billingAction=action;
 if(!accountUser){openModal('account');return;}
 if(action.startsWith('buy:')&&!billingStatus?.enabled){billingMessage='Purchases are not open yet. Your balance has not changed.';renderBillingUi();return;}
 if(action.startsWith('buy:')&&!requireAge({billing:action}))return;
 billingBusy=true;billingMessage='';renderBillingUi();
 try{
  if(action==='billing-portal'){
   const result=await billingRequest('portal',{});const target=new URL(String(result.url));if(target.origin!=='https://billing.stripe.com')throw new Error('Invalid billing destination.');location.assign(target.href);return;
  }
  if(action.startsWith('buy:')){
   const result=await checkoutWithRecovery(action.slice(4),sessionStorage);
   if(typeof result.processedOrder==='string'){
    const checked=await billingRequest('check-order',{order:result.processedOrder}),order=checked.order as {status:string};
    await loadAccount();billingStatus=await loadBilling();
    billingMessage=order.status==='paid'?'Payment already confirmed. Your balance and membership are up to date.':'Previous order: '+order.status.replaceAll('_',' ')+'. You can choose a new purchase.';toast(billingMessage);return;
   }
   const target=new URL(String(result.url));if(target.origin!=='https://checkout.stripe.com')throw new Error('Invalid checkout destination.');location.assign(target.href);return;
  }
  if(action.startsWith('check-order:')){
   const result=await billingRequest('check-order',{order:action.slice(12)}),order=result.order as {product:string;status:string};
   billingMessage=order.status==='paid'?'Payment confirmed. Your account is up to date.':order.status==='pending'?'Payment is still being confirmed. Check this original order again; you do not need to buy again.':'Order status: '+order.status.replaceAll('_',' ')+'.';
   if(order.status==='paid'){sessionStorage.removeItem('folkplay.checkout.'+order.product);await loadAccount();}
   billingStatus=await loadBilling();
  }
 }catch(error){if(error instanceof BillingError&&error.code==='new-order'&&action.startsWith('buy:'))sessionStorage.removeItem('folkplay.checkout.'+action.slice(4));billingMessage=error instanceof Error?error.message:'Payment could not be confirmed. Check your original order before retrying.';toast(billingMessage);}
 finally{billingBusy=false;renderBillingUi();}
}

function renderRankingUi():void{
 const root=document.getElementById('leaderboard-root');if(!root)return;
 root.innerHTML=LeaderboardContent(state(),rankingData,rankingPeriod,rankingCountry,rankingMessage,rankingLoading,rankingEditing);
}
async function refreshRanking():Promise<void>{
 const sequence=++rankingRequest;rankingLoading=true;renderRankingUi();
 try{const query=new URLSearchParams({period:rankingPeriod,country:rankingCountry,offset:String(rankingOffset)});const response=await fetch('/api/leaderboards?'+query,{credentials:'same-origin',cache:'no-store'});const data=await response.json() as RankingData&{error?:string};if(!response.ok)throw new Error(data.error||'Leaderboards are unavailable.');if(sequence===rankingRequest){rankingData=data;rankingMessage='';}}
 catch(error){if(sequence===rankingRequest)rankingMessage=error instanceof Error?error.message:'Could not load rankings. Try refreshing.';}
 finally{if(sequence===rankingRequest){rankingLoading=false;renderRankingUi();}}
}
async function dispatchRanking(action:string):Promise<void>{
 if(action==='rank-edit'||action==='rank-edit-cancel'){rankingEditing=action==='rank-edit';renderRankingUi();return;}
 if(rankingLoading)return;
 if(action.startsWith('rank-period:')){const value=action.slice(12);if(!['total','daily','weekly'].includes(value))return;rankingPeriod=value as RankingPeriod;rankingOffset=0;const url=new URL(location.href);url.searchParams.set('period',value);history.replaceState(history.state,'',url.pathname+url.search+url.hash);}
 else if(action==='rank-next')rankingOffset=Math.min(80,rankingOffset+20);
 else if(action==='rank-prev')rankingOffset=Math.max(0,rankingOffset-20);
 await refreshRanking();
}
document.addEventListener('submit',async e=>{
 const form=e.target;if(!(form instanceof HTMLFormElement)||form.id!=='ranking-profile-form')return;e.preventDefault();if(rankingLoading)return;
 const input=new FormData(form),button=form.querySelector<HTMLButtonElement>('[type="submit"]');if(button)button.disabled=true;
 try{const response=await fetch('/api/leaderboards/profile',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-FolkPlay-Request':'1'},body:JSON.stringify({nickname:input.get('nickname'),avatar:input.get('avatar'),listed:input.has('listed')})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||'Profile could not be saved.');rankingEditing=false;await refreshRanking();toast('Profile saved. Your verified Classic points can now appear on Total points.');}
 catch(error){rankingMessage=error instanceof Error?error.message:'Profile could not be saved.';const message=document.querySelector<HTMLElement>('.rank-message');if(message){message.hidden=false;message.textContent=rankingMessage;}if(button)button.disabled=false;}
});
window.setInterval(()=>{
 const r=state().round,el=document.getElementById('challenge-timer');if(!r?.challenge||r.status!=='active'||!el)return;
 const remaining=r.challenge.firstAt?Math.max(0,Math.ceil((r.challenge.deadline-Date.now())/1000)):900;el.textContent=r.challenge.firstAt?`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')} left`:'Timer starts on your first throw';
 if(remaining===0&&!busy&&!physicsFlight&&!dialog.open)openModal('expired');
},1000);
if((route==='/leaderboard/'||route==='/daily-challenge/')&&CONFIG.stage!=='production')void refreshRanking();

async function refreshResultRanking():Promise<void>{
 const round=state().round;if(!round||isSpecial(round.mode))return;
 try{const response=await fetch('/api/leaderboards?period='+(round.challenge?'daily':'total'),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error();const data=await response.json() as RankingData;const target=dialog.querySelector('#rank-result-summary span');if(modal==='result'&&state().round?.id===round.id&&target){const status=scoreVisibility(true,data.verifiedTotal??null,data.profile);target.textContent=round.challenge?`Daily challenge: ${data.challenge?.score??round.score} points · ${data.mine?'Rank #'+data.mine.rank:'Results saved'} · Separate from Classic total.`:`Verified Classic total: ${(data.verifiedTotal??0).toLocaleString('en-US')} points. ${status.title}`;}}
 catch{const target=dialog.querySelector('#rank-result-summary span');if(modal==='result'&&state().round?.id===round.id&&target)target.textContent='Your personal result is saved. Leaderboard status could not be checked; open the board to refresh.';}
}

function syncAccountSections():void{
 const hash=['#scores','#rankings','#collectibles','#membership','#account-settings'].includes(location.hash)?location.hash:'#overview';site.querySelectorAll<HTMLAnchorElement>('.ac-sidebar a').forEach(link=>{const active=link.hash===hash;link.classList.toggle('is-active',active);if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
}
window.addEventListener('hashchange',()=>{if(route==='/account/')syncAccountSections();});

document.addEventListener('keydown',e=>{
 const target=e.target;if(route!=='/account/'||!(target instanceof HTMLElement)||!target.closest('.ac-tabs')||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 e.preventDefault();const tabs:AccountTab[]=['classic','special','daily'];let index=tabs.indexOf(accountTab);index=e.key==='Home'?0:e.key==='End'?2:(index+(e.key==='ArrowRight'?1:2))%3;
 accountTab=tabs[index]!;accountAllScores=false;renderAccountUi();document.getElementById('ac-tab-'+accountTab)?.focus();
});

window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||dialog.open||orientationDialog.open)return;
 const nav=site.querySelector('.platform-nav.nav-open');if(nav){void dispatch('toggle-site-nav');site.querySelector<HTMLElement>('[data-action="toggle-site-nav"]')?.focus();e.preventDefault();return;}
 if(tasksOverlay()&&!tasksCollapsed){setTasksCollapsed(true,true);site.querySelector<HTMLElement>('[data-action="toggle-tasks"]')?.focus();e.preventDefault();return;}
 if(deviceLayout==='mobile-landscape'&&!menuCollapsed){menuCollapsed=true;syncMenu();site.querySelector<HTMLElement>('[data-action="toggle-menu"]')?.focus();e.preventDefault();}
});
