import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Analytics,trackingPage,cleanTrackingUrl,savedAnalyticsConsent,analyticsChoice} from '../.compiled/analytics.js';
import {trackingCsp,verificationTags} from '../scripts/tracking-build.mjs';
const config={measurementId:'G-D7TYKY7K59',clarityId:'zloza3tjmn',ahrefsKey:'6/Nff92H8Rk/z9etUibquQ',preview:false};
function browser(t,href='https://folkplay.org/',referrer=''){
 const previous={window:Object.getOwnPropertyDescriptor(globalThis,'window'),document:Object.getOwnPropertyDescriptor(globalThis,'document')},scripts=new Map(),cookies=[];
 const window={location:new URL(href)};
 const document={title:'TAOQUAN | FolkPlay',referrer,documentElement:{dataset:{}},body:{setAttribute(k,v){this[k]=v;}},head:{append(node){scripts.set(node.id,node);}},getElementById(id){return scripts.get(id)||null;},createElement(){return {dataset:{},setAttribute(k,v){this[k]=v;}};}};
 Object.defineProperty(document,'cookie',{get(){return '_ga=test; _clck=test; folkplay_session=private';},set(value){cookies.push(value);}});
 Object.defineProperty(globalThis,'window',{value:window,configurable:true});Object.defineProperty(globalThis,'document',{value:document,configurable:true});
 t.after(()=>{for(const key of ['window','document']){if(previous[key])Object.defineProperty(globalThis,key,previous[key]);else delete globalThis[key];}});
 return {window,document,scripts,cookies,commands(){return (window.dataLayer||[]).map(x=>Array.from(x));}};
}
test('unset and rejected consent load no tracker; accepted consent loads all three once with exact project IDs',t=>{
 const b=browser(t),a=new Analytics(config);assert.equal(a.event('ring_thrown'),false);a.setConsent('rejected');assert.equal(b.scripts.size,0);a.setConsent('accepted');a.setConsent('accepted');
 assert.equal(b.scripts.size,3);assert.equal(b.scripts.get('folkplay-ahrefs')['data-key'],config.ahrefsKey);assert.equal(b.scripts.get('folkplay-ahrefs')['data-page-location'],'https://folkplay.org/');assert.equal(b.scripts.get('folkplay-ahrefs')['data-no-pageview-auto'],'');assert.equal(b.scripts.get('folkplay-clarity').src,'https://www.clarity.ms/tag/'+config.clarityId);assert.equal(b.scripts.get('folkplay-ga4').async,true);assert.equal(b.document.body['data-clarity-mask'],'true');let sent;b.window.AhrefsAnalytics={sendEvent:(name,options)=>{sent={name,options};}};a.event('ring_thrown',{mode:'classic',email:'private@example.test'});assert.deepEqual(sent,{name:'ring_thrown',options:{props:{mode:'classic'}}});
 assert.equal(b.commands().filter(x=>x[0]==='event'&&x[1]==='page_view').length,1);assert.deepEqual(b.window.clarity.q[0],['consentv2',{analytics_Storage:'granted',ad_Storage:'denied'}]);
});
test('private pages, checkout URLs, local builds and the payment sandbox never load production trackers',t=>{
 for(const href of ['https://folkplay.org/account/','https://folkplay.org/collection/','https://folkplay.org/?auth=signed-in','https://folkplay.org/pricing/?order=secret','https://folkplay.org/#private-token','https://folkplay-payment-sandbox.example.workers.dev/','http://127.0.0.1:8800/'])assert.equal(trackingPage(href),false,href);
 const b=browser(t,'https://folkplay.org/account/'),a=new Analytics(config);a.setConsent('accepted');assert.equal(b.scripts.size,0);assert.equal(a.event('ring_thrown'),false);
});
test('query-bearing referrers block SDKs that read raw URLs; GA events use sanitized values and no account data',t=>{
 const b=browser(t,'https://folkplay.org/','https://folkplay.org/pricing/?order=private-id#secret'),a=new Analytics(config);a.setConsent('accepted');assert.equal(b.scripts.size,1);
 assert.equal(a.event('purchase',{email:'private@example.test'}),false);a.event('ring_hit',{mode:'classic',count:1,email:'private@example.test',order_id:'private-id',product_id:'bamboo-panda',score:-1});
 const command=b.commands().find(x=>x[1]==='ring_hit');assert.equal(command[2].page_referrer,'https://folkplay.org/pricing/');assert.equal(command[2].email,undefined);assert.equal(command[2].order_id,undefined);assert.equal(command[2].score,undefined);assert.equal(command[2].count,1);assert.equal(JSON.stringify(b.commands()).includes('private-id'),false);
 assert.equal(cleanTrackingUrl('https://example.com/private/user/123?token=secret'),'https://example.com/');
});
test('withdrawal disables further events, clears only analytics cookies and requests reload to stop all SDK listeners',t=>{
 const b=browser(t),a=new Analytics(config);a.setConsent('accepted');a.setConsent('rejected');assert.equal(a.requiresReload,true);assert.equal(b.window['ga-disable-'+config.measurementId],true);assert.equal(a.event('ring_hit'),false);assert(b.window.clarity.q.some(x=>x[0]==='stop'));assert(b.cookies.some(x=>x.startsWith('_ga=;')));assert(!b.cookies.some(x=>x.startsWith('folkplay_session=')));
 a.setConsent('accepted');assert.equal(b.window['ga-disable-'+config.measurementId],false);assert.equal(b.scripts.size,3);assert.equal(b.commands().filter(x=>x[1]==='page_view').length,1);
});
test('consent expires after 180 days and invalid or old unversioned choices do not silently enable new tools',()=>{
 const now=1000;assert.equal(savedAnalyticsConsent(analyticsChoice('accepted',now),now),'accepted');assert.equal(savedAnalyticsConsent(analyticsChoice('rejected',now),now+181*86400000),'unset');for(const input of ['accepted','{broken','{"choice":"invalid","expires":9999999999}'])assert.equal(savedAnalyticsConsent(input,now),'unset');
});
test('tracking CSP permits only configured providers, keeps inline execution blocked and verification needs a real token',()=>{
 const cfg={analytics:{...config,enabled:true},searchVerification:{bing:'A'.repeat(32)}};const csp=trackingCsp(cfg,true);for(const host of ['www.googletagmanager.com','*.google-analytics.com','*.clarity.ms','c.bing.com','analytics.ahrefs.com'])assert(csp.includes(host));assert(!csp.includes("'unsafe-inline'"));assert(!trackingCsp(cfg,false).includes('clarity.ms'));
 assert.equal(verificationTags(cfg,true),'<meta name="msvalidate.01" content="'+cfg.searchVerification.bing+'">');assert.equal(verificationTags(cfg,false),'');assert.throws(()=>verificationTags({searchVerification:{bing:'fake-token'}},true),/Invalid/);
});
