import {HomeEditorial,GuideEditorial} from './editorial.js';
import CONFIG from './runtime-config.js';
import { CATALOG } from './catalog.js';
import { dailyAt } from './model.js';
import type {Progress,Round} from './model.js';
import {scoreBookFor,settledCount,SCORE_MODES} from './score-book.js';
import {RULES} from './rules.js';
import {MODE_LABELS,isSpecial,isClearing,SPECIAL_RULES,SPECIAL_TARGETS} from './special-modes.js';
export const escapeHTML=(text:unknown)=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const button=(label:string,action:string,kind='',disabled=false)=>`<button type="button" class="button ${kind}" data-action="${escapeHTML(action)}"${disabled?' disabled':''}>${escapeHTML(label)}</button>`;
export const href=(label:string,url:string,kind='')=>`<a class="${kind}" href="${url}">${label}</a>`;
export const platformBrand=()=>`<img class="brand-icon" src="/assets/brand/folkplay-icon-64.png" width="24" height="24" alt="">FolkPlay`;
export const SiteNav=()=>`<header class="page-nav platform-nav"><a class="brand" href="/" aria-label="FolkPlay home">${platformBrand()}</a><button type="button" class="site-nav-toggle" data-action="toggle-site-nav" aria-expanded="false" aria-controls="platform-links">Menu <span aria-hidden="true">☰</span></button><nav id="platform-links" aria-label="Main navigation">${href('Play','/')}${href('How to Play','/how-to-play/')}${href('My Collection','/collection/')}<button type="button" class="nav-upcoming" data-action="upcoming-pricing">Pricing <span>Coming soon</span></button><button type="button" class="nav-upcoming nav-account" data-action="upcoming-login">Log in <span>Coming soon</span></button></nav></header>`;
export const SiteFooter=()=>`<footer class="page-footer"><div class="footer-column"><strong>FolkPlay</strong><p>Traditional games in your browser, starting with TAOQUAN.</p><p class="block-gap">For adults 18 and over. Virtual collectibles have no cash value.</p></div><nav>${href('How to Play','/how-to-play/')}${href('Privacy','/privacy')}${href('Terms','/terms')}${href('Contact','/contact')}${button('Privacy choices','privacy-choices','footer-choice')}</nav></footer>`;
export const PreviewNotice=(internal=false)=>internal?`<div class="preview-notice" role="note"><span>Internal UI test lab · Manual test outcomes</span>${href('Back to game','/')}</div>`:'';
const statIcons:Record<string,string>={
 coins:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.3"/><path d="M9.5 9.5h5v5h-5z"/>',
 inventory:'<ellipse cx="12" cy="6.5" rx="8" ry="3.5"/><path d="M4 6.5v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-5M4 11.5v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-5"/>',
 rings:'<ellipse cx="12" cy="12" rx="9" ry="6.5"/><ellipse cx="12" cy="12" rx="6.5" ry="4"/>',
 score:'<path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v5m-4 2h8m-6-2h4"/>'
};
const stat=(label:string,value:string|number,key:string)=>`<span class="stat">${statIcons[key]?`<svg class="stat-icon stat-icon-${key}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${statIcons[key]}</svg>`:''}<span class="stat-label">${label}</span><strong data-stat="${key}">${value}</strong></span>`;
export function GameHud(s:Progress,stallMenu=false):string {
 const r=s.round,mode=r?.status==='active'?r.mode:'classic';
 const pickingMode=stallMenu&&r?.status!=='active';
 const title=MODE_LABELS[mode];
 const rings=pickingMode?'—':isClearing(mode)?r?.throws??0:r?.status==='active'?r.ringsLeft:0;
 const score=r?.status==='active'?r.score:0;
 const soundControl=`<button type="button" class="button dark" data-action="sound" aria-label="Sound ${s.settings.sound?'on':'off'}" aria-pressed="${s.settings.sound}">${s.settings.sound?'Sound':'Muted'}</button>`;
 if(stallMenu)return `<header class="hud market-hud">
  <a class="market-brand" href="/" aria-label="FolkPlay home"><img src="/assets/brand/folkplay-icon-64.png" width="28" height="28" alt=""></a>
  <div class="market-stats">
   <button type="button" class="market-coins" data-action="daily" aria-label="Daily coins">${stat('Coins',s.coins,'coins')}<span class="coin-plus" aria-hidden="true">+</span></button>
   ${stat('Inventory',s.inventory,'inventory')}${stat(isClearing(mode)?'Rings used':'Rings left',rings,'rings')}<button type="button" class="market-score" data-action="scores" aria-label="View my scores">${stat('Score',score,'score')}</button>
  </div>
  <div class="market-tools">
   <button type="button" data-action="sound" aria-label="Sound ${s.settings.sound?'on':'off'}" aria-pressed="${s.settings.sound}" title="Sound"><span class="sound-glyph" aria-hidden="true"></span></button>
   <button type="button" data-action="settings" aria-label="Settings" title="Settings"><span aria-hidden="true">⚙</span></button>
  </div>
 </header>`;
 return `<header class="hud"><a class="brand game-brand" href="/" aria-label="TAOQUAN on FolkPlay"><img class="brand-icon" src="/assets/brand/taoquan-icon-64.png" width="24" height="24" alt="">TAOQUAN</a><div class="hud-group">${stat('Coins',s.coins,'coins')}<span class="hud-main-stats mode-tag">${title}</span><span class="hud-main-stats">${stat(isClearing(mode)?'Rings used':'Rings left',rings,'rings')}</span><span class="hud-main-stats">${stat('Score',score,'score')}</span></div><div class="hud-group">${soundControl}${button('Settings','settings','dark')}</div></header><div class="hud-secondary"><span class="mode-tag">${title}</span>${stat(isClearing(mode)?'Rings used':'Rings left',rings,'rings')}${stat('Score',score,'score')}</div>`;
}
export const GameViewport=(live=false)=>live?`<div class="scene real-scene" id="game-viewport" tabindex="0" role="application" aria-label="TAOQUAN live 3D game. Arrow keys aim and adjust strength; Space throws." aria-describedby="game-accessibility"><div id="webgl-host"></div><div id="game-loading" class="stage-status-message" role="status">Opening the night-market stall…</div><div id="game-load-error" class="stage-status-message" hidden><p>The 3D view could not start. Check WebGL support or retry.</p>${button('Retry 3D view','reload-scene','primary')}</div><div id="event-subtitle" class="subtitle" hidden></div><div id="catch-feedback" class="catch-feedback" hidden><strong></strong><span></span><button type="button" data-action="skip-celebration" aria-label="Skip celebration">×</button></div></div>`:`<div class="scene" id="game-viewport" tabindex="0" role="application" aria-label="TAOQUAN game viewport; gameplay not connected in this frontend preview" aria-describedby="game-accessibility"><picture><source media="(max-width:700px) and (orientation:portrait)" srcset="/assets/stall-portrait.webp"><source media="(max-height:600px) and (orientation:landscape)" srcset="/assets/stall-landscape.webp"><img id="stall-art" src="/assets/stall-desktop.webp" alt="Chinese night-market stall with thirty distinct target positions and a standing vendor in a floral padded jacket" fetchpriority="high"></picture><div id="game-loading" class="stage-status-message" hidden>Loading the stall…</div><div id="game-load-error" class="stage-status-message" hidden><p>The stall could not be loaded.</p>${button('Retry loading','reload-scene','primary')}</div><div id="event-subtitle" class="subtitle" hidden></div></div>`;
export const GameActions=()=>`<div class="game-links">${button('Exchange rings','exchange','dark')}<span class="expand-shortcut">${button('Expand game','expand','dark')}</span><div class="links">${href('Collection','/collection/')}<span class="desktop-link">${href('How to Play','/how-to-play/')}</span></div></div>`;
export const SPECIAL_MODES=[
 {id:'clear',label:'Clear the Booth',hint:'Catch every target',description:'100 coins per round. Keep throwing within this paid round until all 40 prize positions are cleared and the stallholder is caught 5 times. Compare rings used and elapsed time.'},
 {id:'shower',label:'Ring Shower',hint:'Throw 10 rings at once',description:'100 coins buys 300 rings: 30 throws of 10 rings together. Each ring uses real physics and can score one catch. This mode has its own result and does not count toward Classic Toss tasks.'},
 {id:'magic',label:'Magic Ring',hint:'Resize your ring',description:'100 coins per round. Resize with two fingers, the size slider, or [ and ] on a keyboard. One large ring can catch several targets. Clear all 40 prize positions and catch the stallholder 5 times.'},
] as const;
function SpecialRoundControls(s:Progress):string{
 const r=s.round;if(!r||r.status!=='active')return `<section class="special-controls controller-ready" aria-label="Game controls"><div class="control-status"><span class="control-counter" title="No active round"><img src="/assets/game/products/market-lantern.webp" alt=""><strong>—</strong></span>${button('Start Classic Toss','classic-intro','controller-start')}</div><p id="idle-control-hint" class="visually-hidden">Classic Toss is selected. Exchange coins for rings, then confirm a 20-ring round. Special modes are in the left menu.</p><div class="power-controls"><label for="throw-power">Power <output id="throw-power-value">0%</output></label><input id="throw-power" type="range" min="0" max="100" step="1" value="0" aria-label="Throw power" aria-describedby="idle-control-hint" disabled></div></section>`;
 const pause=`<button type="button" class="control-key" data-action="leave" title="Pause" aria-label="Pause game"><span aria-hidden="true">Ⅱ</span></button>`;
 const progress=!isSpecial(r.mode)?`<span class="control-counter" title="Rings left"><img src="/assets/game/products/market-lantern.webp" alt=""><strong>${r.ringsLeft}<small>/${RULES.rings.classicPerRound}</small></strong></span><progress max="${RULES.rings.classicPerRound}" value="${r.ringsLeft}" aria-label="Rings remaining"></progress>`:r.mode==='shower'?`<span class="control-counter" title="Throws used"><img src="/assets/game/products/market-lantern.webp" alt=""><strong>${r.throws/10}<small>/30</small></strong></span><progress max="30" value="${r.throws/10}" aria-label="Throws used"></progress>`:`<span class="control-counter" title="Prizes cleared"><img src="/assets/game/products/brocade-lion.webp" alt=""><strong>${r.cleared?.length??0}<small>/${SPECIAL_TARGETS.length}</small></strong></span><span class="control-counter" title="Stallholder catches"><img src="/assets/game/vendor-sprite-v1/still.png" alt=""><strong>${Math.min(5,r.vendorHits??0)}<small>/5</small></strong></span>`;
 return `<section class="special-controls controller-${r.mode}" aria-label="${MODE_LABELS[r.mode]} controls"><div class="control-status">${progress}${pause}</div><div class="power-controls"><label for="throw-power">Power <output id="throw-power-value">0%</output></label><input id="throw-power" type="range" min="0" max="100" step="1" value="0" aria-label="Throw power"${r.pendingShot?' disabled':''}></div>${r.mode==='magic'?`<div class="size-controls"><button type="button" class="control-key" data-action="ring-smaller" aria-label="Smaller ring"${r.pendingShot?' disabled':''}>−</button><div class="size-track"><output id="ring-size-value">1.00×</output><input id="ring-size" type="range" min="${SPECIAL_RULES.magic.minScale}" max="${SPECIAL_RULES.magic.maxScale}" step="0.05" value="1" aria-label="Ring size"${r.pendingShot?' disabled':''}></div><button type="button" class="control-key" data-action="ring-larger" aria-label="Larger ring"${r.pendingShot?' disabled':''}>+</button></div>`:''}</section>`;
}
function StallModes():string {
 return `<nav class="stall-modes" aria-label="Game modes">
  ${SPECIAL_MODES.map(({id,label,hint})=>`<button type="button" class="illustrated-mode illustrated-mode--${id}" data-action="special:${id}" aria-label="${label} — ${hint}">
   <span class="visually-hidden">${label} — ${hint}</span>
  </button>`).join('')}
 </nav>`;
}
function StallCounter():string {
 const packs=RULES.rings.packages.map(pack=>`<button type="button" class="stall-pack" data-action="quick-pack:${pack.id}" aria-label="Exchange ${pack.coins} coins for ${pack.rings} rings">
  <span class="ticket-cost"><i aria-hidden="true"></i>${pack.coins} Coins</span><span aria-hidden="true" class="ticket-arrow">→</span><strong>${pack.rings} Rings</strong>
 </button>`).join('');
 return `<div class="stall-pack-options" role="group" aria-label="Exchange coins for rings">${packs}</div>`;
}
export function AgeLine(s:Progress):string {
 if(s.age==='accepted')return '';
 if(s.age==='denied')return `<div class="age-line"><div><strong>TAOQUAN is for adults 18 and over.</strong><p>You can’t continue into the game if you’re under 18.</p></div></div>`;
 return `<div class="age-line"><div><label><input id="age-confirm" type="checkbox"> I’m 18 or older.</label><p>For adults 18 and over.</p></div><div class="age-actions">${button('Enter the stall','confirm-age','primary',true)}${button('I’m under 18','deny-age','subtle')}</div></div>`;
}
export const MobileOrientationPrompt=()=>`<section class="orientation-card" aria-labelledby="orientation-title" aria-describedby="orientation-description">
 <div class="orientation-illustration" aria-hidden="true"><span class="rotate-phone"><i></i></span><span class="rotate-arrow">↻</span></div>
 <p class="orientation-eyebrow">TAOQUAN</p><h2 id="orientation-title" tabindex="-1">Turn your phone to play</h2>
 <p id="orientation-description">A wider view. A better throw.<br>Your round stays paused while you rotate.</p>
 <p class="orientation-help">Still upright? Turn off portrait orientation lock on your phone.</p>
 <a class="orientation-guide" href="/how-to-play/">Read the game guide <span aria-hidden="true">›</span></a>
</section>`;
export function GameShell(s:Progress,live=false,stallMenu=false):string {
 const playArea=stallMenu?`<button type="button" class="mobile-menu-shade" data-action="toggle-menu" aria-label="Close game menu" tabindex="-1"></button><aside class="stall-menu-dock"><button type="button" class="menu-toggle" data-action="toggle-menu" aria-expanded="true" aria-controls="stall-menu-content"><span data-menu-toggle-label>Hide Menu</span><span aria-hidden="true" data-menu-arrow>›</span></button><div id="stall-menu-content" class="stall-menu-content">${StallModes()}${StallCounter()}${button('Play Classic Toss','classic-intro','classic-entry')}</div></aside><p class="window-size-hint">For a larger view, widen this window.</p>`+GameViewport(live):GameViewport(live)+GameActions();
 const disclosures='<div class="disclosures"><span>18+</span><span data-save-status>Local progress · This browser</span><span class="virtual">Virtual collectibles only</span></div>';
 return `<section class="game-shell${stallMenu?' stall-shell':''}" aria-label="TAOQUAN">${GameHud(s,stallMenu)}${playArea}${SpecialRoundControls(s)}${stallMenu?'':disclosures}</section>${stallMenu?disclosures:''}${AgeLine(s)}<p id="game-accessibility" class="visually-hidden">Hold the ring and flick forward, or use a mouse drag on desktop. Arrow keys adjust aim and strength; Space or Enter throws. Physical catches require the ring to settle around the target. </p>`;
}
export function ScoreResult(s:Progress,r:Round):string {
 const book=scoreBookFor(s),settled=settledCount(r),ended=r.status!=='complete';
 return `<div class="score-result-head"><span class="score-medal" aria-hidden="true">✦</span><div><span class="eyebrow">${ended?'Ended early · Points kept':'Round complete'}</span><div class="result-number">${r.score}<span> points</span></div></div></div><div class="game-facts"><div><strong>${r.hits}<small> / ${settled}</small></strong><span>Successful / settled rings</span></div><div><strong>${Math.round(r.hits/Math.max(1,settled)*100)}%</strong><span>Accuracy</span></div><div><strong>${r.catches.length}</strong><span>Different keepsakes</span></div></div><div class="score-total-card"><span>${MODE_LABELS[r.mode]} · Lifetime points</span><strong data-mode-total="${r.mode}">${book.totals[r.mode]}</strong></div>${isSpecial(r.mode)?`<p class="safe-note">${r.mode==='shower'?`${settled/10} / 30 throws`:`${r.cleared?.length??0} / 40 prizes · ${Math.min(5,r.vendorHits??0)} / 5 head catches`} · ${Math.max(0,Math.round(((r.finishedAt??Date.now())-r.createdAt)/1000))} seconds</p>`:''}<p class="safe-note">${ended?'Confirmed points and keepsakes are saved. Unused round rings are forfeited; no completed-round reward.':'Confirmed points and keepsakes are saved.'} Unsettled rings never award points.</p>`;
}
export function ScoreHistory(s:Progress):string {
 const book=scoreBookFor(s);
 return `<div class="score-mode-totals">${SCORE_MODES.map(mode=>`<div><span>${MODE_LABELS[mode]}</span><strong>${book.totals[mode]}</strong><small>Lifetime points</small></div>`).join('')}</div><h3 class="block-gap">Recent rounds</h3>${book.history.length?`<div class="score-history">${book.history.slice(0,10).map(row=>`<div><span><strong>${MODE_LABELS[row.mode]}</strong><small>${row.status==='complete'?'Completed':row.status==='expired'?'Expired · Points kept':'Ended early · Points kept'} · ${row.hits}/${row.throws} rings</small></span><b>${row.score}<small>points</small></b></div>`).join('')}</div>`:'<p class="safe-note">Your completed and ended rounds appear here.</p>'}<p class="safe-note">Saved in this browser. Each mode has its own total; clearing browser data removes local progress.</p>`;
}
export const FAQ=()=>`<div class="faq" id="faq"><details open><summary>How do I start playing?</summary><p>Classic Toss is selected by default and uses 20 inventory rings per round; exchange 20 coins for 20 rings or 60 coins for 100 rings. Each special mode costs 100 virtual coins to start. The stall has 40 prize positions featuring 30 figurine designs and a moving stallholder.</p></details><details><summary>Do I need an account?</summary><p>No account is needed. Your progress is saved in this browser. Clearing site data or changing devices can remove access to your local progress.</p></details><details><summary>Are the figurines real prizes?</summary><p>They are virtual collectibles. There are no physical prizes, cash payouts or item cash-outs.</p></details><details><summary>How do coins turn into rings?</summary><p>Exchange 20 coins for 20 rings, or 60 coins for 100 rings. A Classic Toss round takes 20 rings from inventory without another coin charge.</p></details>`;
export function DailyRewardStrip(s:Progress):string {
 const claimed=dailyAt(s,Date.now()).loginClaimed;
 return `<section class="reward-strip"><div><div class="eyebrow">A little more play</div><h2>Your daily coins</h2><p>${claimed?'Login reward claimed for this UTC day.':'50 daily coins per UTC day.'} Complete Classic Toss tasks to earn up to 50 more.</p></div>${button('View daily rewards','daily','primary')}</section>`;
}
export function BelowGame(s:Progress):string {
 return HomeEditorial(DailyRewardStrip(s))+SiteFooter();
}
export function Collection(s:Progress,filter='all'):string {
 const collected=Object.keys(s.collection).length;
 const filtered=CATALOG.filter(p=>filter==='all'||(filter==='collected'?!!s.collection[p.id]:!s.collection[p.id]));
 return `${SiteNav()}<div class="content-page"><div class="collection-top"><div><div class="eyebrow">Your night-market keepsakes</div><h1>My TAOQUAN Collection</h1><p class="muted">Local progress · Saved in this browser</p></div><div class="count">${collected} <small>collected</small></div></div><div class="filter-bar" role="group" aria-label="Filter collection">${[['all','All'],['collected','Collected'],['missing','Not collected']].map(([key,label])=>`<button class="filter-button ${filter===key?'active':''}" aria-pressed="${filter===key}" data-action="filter:${key}">${label}</button>`).join('')}</div><p class="catalogue-note">${CATALOG.length} virtual figurine designs. Repeated designs on the stall share one collectible entry.</p>${filtered.length?`<div class="cards">${filtered.map(p=>`<button class="product ${s.collection[p.id]?'':'locked'}" data-action="detail:${p.id}" aria-label="${escapeHTML(p.name)} · ${s.collection[p.id]?'Collected':'Not collected'}"><img src="${p.image}" width="240" height="240" loading="lazy" alt="${escapeHTML(p.name+' · '+p.note)}"><span class="status">${s.collection[p.id]?'Collected':'Not collected'}</span><h3>${p.name}</h3><p>${p.series}</p></button>`).join('')}</div>`:`<div class="empty"><h2>Your first catch is waiting.</h2><p class="muted">${filter==='collected'?'No collected items match this filter.':'No items match this filter.'} Unlocks from Classic Toss and special modes appear here after a confirmed result.</p>${href('Back to the stall','/','button primary')}</div>`}<div class="notice">Your collection stays in this browser. Clearing site data may remove it. Cloud sync is not available.</div></div>${SiteFooter()}`;
}
export function GameGuide():string {
 return SiteNav()+GuideEditorial()+SiteFooter();
}
const contactEmail=String(CONFIG.contactEmail??'');
const contactLink=()=>contactEmail?href(escapeHTML(contactEmail),'mailto:'+encodeURIComponent(contactEmail).replace('%40','@')):'Contact channel is being configured';
const operator=()=>`<dl class="operator-card"><div><dt>Operator</dt><dd>mileschen · Individual operator</dd></div><div><dt>Location</dt><dd>Mainland China</dd></div><div><dt>Contact email · folkplay.org</dt><dd>${contactLink()}</dd></div></dl>`;
const policyNotice=()=>'<p class="muted">Last updated: November 27, 2026</p>';
const policySections:Record<string,readonly [string,string,string][]>={
 privacy:[
 ['overview','What this notice covers','FolkPlay is a platform for traditional games; TAOQUAN is its first planned game. This notice covers the website, game progress saved in your browser and support correspondence.'],
 ['local','Progress in your browser','The game stores your age eligibility choice, virtual coins, ring inventory, confirmed results, collection and settings in this browser. Clearing browser site data removes this local progress; it does not transfer across devices. No birth date or identity document is requested.'],
 ['delivery','Delivering the website','Loading the website involves technical request information such as an IP address, request time and browser information. The site is prepared for hosting on Cloudflare, which processes technical request information when delivering and securing a hosted website. This information is separate from your locally saved game progress.'],
 ['analytics','Analytics and your choices','Optional analytics is currently disabled and no analytics or advertising script is loaded. You can review your preference through Privacy choices in the footer. Rejecting optional analytics will not prevent free play. Sound, subtitles, quality and reduced-motion settings are stored locally.'],
 ['support','Contact and requests','The operator is mileschen, an individual in mainland China. The contact address is support@folkplay.org. If you email us, your email address and the information you choose to send are used to handle your request. You may ask us about your correspondence or request its deletion. We cannot retrieve game progress that exists only in your browser. Do not send passwords, card information or identity documents.'],
 ['future','Later features and updates','Accounts, cloud saves, payments, advertising and other traditional games are later features. Before they are enabled, this notice needs the actual service names, purposes, retention periods, transfer arrangements and relevant choices. No player upload or public chat feature is included.']
 ],
 terms:[
 ['scope','FolkPlay and TAOQUAN','FolkPlay is a traditional-game browser platform operated by mileschen, an individual based in mainland China. TAOQUAN is the first planned game. These terms cover TAOQUAN and its supporting pages.'],
 ['age','Adults 18 and over','TAOQUAN is intended only for adults aged 18 and over. Players who are under 18 cannot continue into the game. You must confirm your eligibility before playing.'],
 ['play','Game coins and modes','Classic Toss uses 20 rings from ordinary inventory. Exchange 20 coins for 20 rings, or 60 coins for 100 rings; starting a round does not charge coins again.'],
 ['items','Virtual coins, rings and collectibles','These are in-game resources with no cash value. There is no physical prize delivery, cash payout or item cash-out. Score, coins and inventory are separate. Virtual resources and local scores are game records, not a financial wallet or verified public ranking.'],
 ['progress','Local progress','The game saves progress in the current browser. Clearing site data or changing devices may remove access. Eligible unfinished rounds may be resumed within 24 hours. Unused assigned rings are forfeited when a round is left or expires; unallocated inventory and confirmed catches stay.'],
 ['conduct','Responsible play','Do not interfere with the website, obtain another person’s data or exploit faults to duplicate rewards. Local scores are not verified public rankings. Game or support questions can be sent to support@folkplay.org.'],
 ['later','Payments and later features','No real-money purchases, subscriptions or advertising rewards are available. Entry fees and ring exchanges use virtual game coins. If paid services are introduced later, their price, renewal, cancellation and refund conditions will be provided before purchase.']
 ]
};
export function Policy(kind:'privacy'|'terms'):string {
 const sections=policySections[kind]!;const title=kind==='privacy'?'Privacy Notice':'Terms of Use';
 return `${SiteNav()}<article class="content-page closure-page"><div class="eyebrow">FolkPlay</div><h1>${title}</h1>${policyNotice()}${operator()}<div class="policy-layout"><nav class="policy-toc" aria-label="On this page"><strong>On this page</strong>${sections.map(([id,title])=>href(title,`#${id}`)).join('')}</nav><div class="policy-copy">${sections.map(([id,title,body])=>`<section class="policy-section" id="${id}"><h2>${title}</h2><p>${body}</p></section>`).join('')}</div></div></article>${SiteFooter()}`;
}
export const Contact=()=>`${SiteNav()}<article class="content-page closure-page"><div class="eyebrow">Operator and support</div><h1>Contact</h1><p class="page-intro">Questions about FolkPlay, TAOQUAN, local progress or privacy are handled by the operator.</p>${policyNotice()}${operator()}<div class="contact-layout"><section class="contact-channel"><div class="eyebrow">Email support</div><h2>A direct way to reach us</h2><p>Send game feedback or questions about local progress and privacy.</p>${contactEmail?href(escapeHTML(contactEmail),'mailto:'+encodeURIComponent(contactEmail).replace('%40','@'),'button primary'):'<p>Contact channel is being configured.</p>'}</section><div class="contact-topics"><section><h3>Game feedback</h3><p>Include the mode, what happened and your browser/device type. Avoid sharing private information.</p>${href('Check the game guide','/how-to-play/')}</section><section><h3>Missing local progress</h3><p>Use the same browser and device. Clearing site data can remove local progress.</p>${href('Read the Privacy Notice','/privacy')}</section></div></div></article>${SiteFooter()}`;
export const NotFound=()=>`${SiteNav()}<article class="content-page"><div class="not-found-block"><img src="/assets/brand/folkplay-icon-128.png" width="96" height="96" alt="FolkPlay"><p class="not-found-code">404</p><h1>This page has wandered off.</h1><p>The stall is still here. Head back to TAOQUAN or read the game guide.</p><div class="panel-actions">${href('Back to TAOQUAN','/','button primary')}${href('Game guide','/how-to-play/','button')}</div></div></article>${SiteFooter()}`;
export function renderPage(route:string,state:Progress,_testCredits=false):string {
 const notice=PreviewNotice(route==='/__dev/ui/');
 if(route==='/collection/')return notice+Collection(state);
 if(route==='/how-to-play/')return notice+GameGuide();
 if(route==='/privacy'||route==='/terms')return notice+Policy(route==='/privacy'?'privacy':'terms');
 if(route==='/contact')return notice+Contact();
 if(route==='/404.html')return notice+NotFound();
 const stallMenu=['/','/games/ring-toss/','/__dev/game/v10/','/__dev/game/v11/','/__dev/game/special/'].includes(route);
 return (route==='/'||route==='/games/ring-toss/'?SiteNav():'')+(stallMenu?'':notice)+GameShell(state,route!=='/__dev/ui/',stallMenu)+(route==='/__dev/ui/'?'<div id="test-lab"></div>':'')+BelowGame(state)+(stallMenu?notice:'');
}
