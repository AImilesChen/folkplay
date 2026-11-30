import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privacySettings} from '../.compiled/privacy-settings.js';
import {Policy,SiteFooter} from '../.compiled/components.js';
import {PricingContent} from '../.compiled/pricing-page.js';
import {newProgress} from '../.compiled/model.js';

test('a saved choice offers only its inverse action, without requesting the same consent again',()=>{
 const on=privacySettings('accepted',true),off=privacySettings('rejected',true);
 assert.deepEqual(on.actions,[{label:'Turn analytics off',action:'consent:rejected'}]);
 assert.deepEqual(off.actions,[{label:'Turn analytics on',action:'consent:accepted'}]);
 assert.match(on.body,/role="status">On</);assert.match(off.body,/role="status">Off</);
 assert.match(on.body,/does not erase data already held/);
});

test('an unchosen preference stays opt-in, while a disabled environment has no enabling action',()=>{
 assert.deepEqual(privacySettings('unset',true).actions.map(a=>a.action),['consent:rejected','consent:accepted']);
 for(const state of ['unset','accepted','rejected']){
  const unavailable=privacySettings(state,false);assert.deepEqual(unavailable.actions,[]);assert.match(unavailable.body,/Unavailable here/);
 }
});

test('purchase and footer policy links resolve to published sections, including refunds and Stripe data',()=>{
 const pages={privacy:Policy('privacy'),terms:Policy('terms')};
 const html=SiteFooter()+PricingContent(newProgress());
 const links=[...html.matchAll(/href="\/(privacy|terms)#([a-z-]+)"/g)];assert(links.length>=4);
 for(const [,page,anchor] of links)assert(pages[page].includes(`id="${anchor}"`),`${page}#${anchor}`);
 assert.match(pages.privacy,/data-action="privacy-choices"/);
 assert(!pages.terms.includes('No real-money purchases, subscriptions or advertising rewards are available.'));
});
