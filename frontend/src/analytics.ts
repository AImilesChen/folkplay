export type Consent='unset'|'accepted'|'rejected';
export interface AnalyticsConfig { measurementId:string; preview:boolean }
declare global {interface Window { dataLayer?:unknown[];gtag?:(...args:unknown[])=>void }}
const ALLOWED=new Set(['game_loaded','game_started','ring_thrown','ring_hit','round_completed','toy_unlocked','collection_opened','daily_reward_claimed','mission_completed']);
export class Analytics {
 consent:Consent='unset';private loaded=false;
 constructor(private config:AnalyticsConfig){}
 get configured():boolean{return /^G-[A-Z0-9]+$/.test(this.config.measurementId)&&!this.config.preview;}
 setConsent(value:Consent):void {
  this.consent=value;
  if(value!=='accepted'){if(this.loaded)window.gtag?.('consent','update',{analytics_storage:'denied'});return;}
  if(!this.configured||this.loaded)return;
  window.dataLayer=[];window.gtag=(...args:unknown[])=>{window.dataLayer!.push(args);};
  window.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  window.gtag('js',new Date());window.gtag('config',this.config.measurementId,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});
  const script=document.createElement('script');script.id='folkplay-ga4';script.async=true;script.src=`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(this.config.measurementId)}`;document.head.append(script);this.loaded=true;
 }
 event(name:string,props:Record<string,string|number>={}):boolean {
  if(this.consent!=='accepted'||!this.configured||!this.loaded||!ALLOWED.has(name))return false;
  const safe:Record<string,string|number>={};for(const key of ['mode','count','score','product_id']){const v=props[key];if(typeof v==='number'&&Number.isFinite(v))safe[key]=v;else if(typeof v==='string'&&/^[a-z0-9-]{1,40}$/.test(v))safe[key]=v;}
  window.gtag?.('event',name,safe);return true;
 }
}
