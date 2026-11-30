export type Consent='unset'|'accepted'|'rejected';
export interface AnalyticsConfig {measurementId:string;clarityId?:string;ahrefsKey?:string;preview:boolean;siteOrigin?:string}
type Clarity=((...args:unknown[])=>void)&{q?:unknown[][]};
declare global {interface Window {dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;clarity?:Clarity;AhrefsAnalytics?:{sendEvent:(name:string,options?:{props?:Record<string,string|number>})=>void}}}
export const ANALYTICS_CHOICE_KEY='folkplay.analytics-choice.v2';
export function savedAnalyticsConsent(raw:string|null,time=Date.now()):Consent{
 try{const value=JSON.parse(raw||'null');return value&&value.expires>time&&['accepted','rejected'].includes(value.choice)?value.choice:'unset';}catch{return 'unset';}
}
export const analyticsChoice=(choice:Consent,time=Date.now())=>JSON.stringify({choice,expires:time+180*86400000});
const ALLOWED=new Set(['game_loaded','game_started','ring_thrown','ring_hit','round_completed','toy_unlocked','collection_opened','daily_reward_claimed','mission_completed']);
const PUBLIC_PATHS=new Set(['/','/how-to-play/','/games/ring-toss/','/pricing/','/leaderboard/','/daily-challenge/']);
export function trackingPage(href:string,origin='https://folkplay.org'):boolean{
 try{const u=new URL(href);return u.origin===origin&&u.protocol==='https:'&&!u.search&&(!u.hash||/^#(?:game-viewport|site|coins|controls|catches|scoring|modes|rankings|membership|plus-benefits|coin-packs)$/.test(u.hash))&&PUBLIC_PATHS.has(u.pathname);}catch{return false;}
}
export function cleanTrackingUrl(href:string):string{try{const u=new URL(href);return ['https:','http:'].includes(u.protocol)?u.origin+(PUBLIC_PATHS.has(u.pathname)?u.pathname:'/'):'';}catch{return '';}}
export class Analytics {
 consent:Consent='unset';requiresReload=false;private loaded=false;private pageSent=false;
 constructor(private config:AnalyticsConfig){}
 get configured():boolean{return !this.config.preview&&(/^G-[A-Z0-9]+$/.test(this.config.measurementId)||/^[a-z0-9]{6,20}$/.test(this.config.clarityId||'')||/^[a-zA-Z0-9/+_-]{16,80}={0,2}$/.test(this.config.ahrefsKey||''))&&typeof window!=='undefined'&&window.location.origin===(this.config.siteOrigin||'https://folkplay.org');}
 private get eligible():boolean{return this.configured&&trackingPage(window.location.href,this.config.siteOrigin);}
 private script(id:string,src:string,attrs:Record<string,string>={}):void{
  if(document.getElementById(id))return;
  const script=document.createElement('script');script.id=id;script.async=true;script.src=src;script.referrerPolicy='no-referrer';script.dataset.status='loading';
  for(const [key,value] of Object.entries(attrs))script.setAttribute(key,value);
  script.onload=()=>{script.dataset.status='loaded';};script.onerror=()=>{script.dataset.status='error';};document.head.append(script);this.loaded=true;
 }
 setConsent(value:Consent):void{
  if(!['unset','accepted','rejected'].includes(value))return;
  const previous=this.consent;this.consent=value;
  if(typeof window==='undefined'||typeof document==='undefined')return;
  document.documentElement.dataset.analyticsConsent=value;
  if(value!=='accepted'){
   (window as unknown as Record<string,unknown>)['ga-disable-'+this.config.measurementId]=true;
   if(this.loaded){window.gtag?.('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});window.clarity?.('consentv2',{analytics_Storage:'denied',ad_Storage:'denied'});window.clarity?.('stop');}
   for(const cookie of document.cookie.split(';')){const name=cookie.split('=')[0]?.trim()||'';if(/^_ga(?:_|$)|^_cl[cs]k$/.test(name))for(const domain of ['',`; Domain=${window.location.hostname}`,`; Domain=.${window.location.hostname}`])document.cookie=`${name}=; Max-Age=0; Path=/${domain}; SameSite=Lax`;}
   this.requiresReload=this.loaded&&previous==='accepted';return;
  }
  if(!this.eligible)return;
  const page=cleanTrackingUrl(window.location.href),referrer=cleanTrackingUrl(document.referrer);
  if(/^G-[A-Z0-9]+$/.test(this.config.measurementId)){
   (window as unknown as Record<string,unknown>)['ga-disable-'+this.config.measurementId]=false;
   window.dataLayer??=[];window.gtag??=function(){window.dataLayer!.push(arguments);};
   if(!document.getElementById('folkplay-ga4')){window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});window.gtag('js',new Date());window.gtag('config',this.config.measurementId,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:page,page_referrer:referrer,cookie_expires:180*86400});this.script('folkplay-ga4','https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(this.config.measurementId));}
   else window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
   if(!this.pageSent){window.gtag('event','page_view',{send_to:this.config.measurementId,page_location:page,page_referrer:referrer,page_title:document.title});this.pageSent=true;}
  }
  // These SDKs read the browser URL themselves. Exclude query-bearing referrers too.
  const safeReferrer=!document.referrer||(()=>{try{const u=new URL(document.referrer);return !u.search&&!u.hash;}catch{return false;}})();
  if(safeReferrer&&/^[a-z0-9]{6,20}$/.test(this.config.clarityId||'')&&['/','/games/ring-toss/','/how-to-play/'].includes(window.location.pathname)){
   document.body.setAttribute('data-clarity-mask','true');
   if(!window.clarity){const clarity:Clarity=(...args)=>{(clarity.q??=[]).push(args);};window.clarity=clarity;}
   window.clarity('consentv2',{analytics_Storage:'granted',ad_Storage:'denied'});this.script('folkplay-clarity','https://www.clarity.ms/tag/'+this.config.clarityId);
  }
  if(safeReferrer&&/^[a-zA-Z0-9/+_-]{16,80}={0,2}$/.test(this.config.ahrefsKey||''))this.script('folkplay-ahrefs','https://analytics.ahrefs.com/analytics.js',{'data-key':this.config.ahrefsKey!,'data-page-location':page,'data-no-pageview-auto':''});
 }
 event(name:string,props:Record<string,string|number>={}):boolean{
  if(this.consent!=='accepted'||!this.eligible||!this.loaded||!ALLOWED.has(name))return false;
  const safe:Record<string,string|number>={};for(const key of ['mode','count','score','product_id']){const v=props[key];if(typeof v==='number'&&Number.isFinite(v)&&v>=0)safe[key]=v;else if(typeof v==='string'&&/^[a-z0-9-]{1,40}$/.test(v))safe[key]=v;}
  try{window.gtag?.('event',name,{...safe,send_to:this.config.measurementId,page_location:cleanTrackingUrl(window.location.href),page_referrer:cleanTrackingUrl(document.referrer)});}catch{/* Analytics never blocks play. */}
  try{window.clarity?.('event',name);}catch{}try{window.AhrefsAnalytics?.sendEvent(name,{props:safe});}catch{}return true;
 }
}
