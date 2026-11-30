import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newProgress} from '../.compiled/model.js';
import {scoreVisibility,ScoreOverview} from '../.compiled/score-visibility.js';
import {collectionProducts,collectionSeries} from '../.compiled/collection-progress.js';
import {saveFeedback} from '../.compiled/save-feedback.js';
import {Collection} from '../.compiled/components.js';

test('verified points, personal history and public opt-in remain separate, including zero versus unavailable',()=>{
 const profile={nickname:'Panda',country:'HK',avatar:'bamboo-panda',listed:false};
 assert.equal(scoreVisibility(true,2,null).kind,'profile');
 assert.equal(scoreVisibility(true,2,profile).kind,'hidden');
 assert.equal(scoreVisibility(true,0,{...profile,listed:true}).kind,'empty');
 assert.equal(scoreVisibility(true,null,profile).kind,'unavailable');
 assert.equal(scoreVisibility(false,null,null).kind,'guest');
 const html=ScoreOverview(17,2,true,null,true);
 assert(html.includes('>17</strong>'));assert(html.includes('>2</strong>'));
 assert(html.includes('data-action="ac-edit-profile"'));assert(!html.includes('name="listed" checked'));
 assert(ScoreOverview(17,null,true,null).includes('>—</strong>'));
});
test('collection series, missing filters and recent ordering combine without changing saved unlocks',()=>{
 const s=newProgress(),before=JSON.stringify(s);assert.equal(collectionProducts(s,'missing').length,30);assert.equal(JSON.stringify(s),before);
 s.collection['gold-ingot']=100;s.collection['market-lantern']=300;s.collection['bamboo-panda']=200;
 const snapshot=JSON.stringify(s),series=collectionSeries(s).find(g=>g.name==='Market keepsakes');
 assert.equal(series.collected,2);assert.equal(series.total,12);
 assert.deepEqual(collectionProducts(s,'collected','Market keepsakes','recent').map(p=>p.id),['market-lantern','gold-ingot']);
 assert.equal(collectionProducts(s,'missing','Market keepsakes').length,10);
 assert.equal(JSON.stringify(s),snapshot);
 const html=Collection(s,'collected','Market keepsakes','recent');assert(html.includes('Recently collected'));assert(!html.includes('data-action="detail:bamboo-panda"'));assert(html.includes('data-action="detail:gold-ingot"'));
});
test('save feedback never labels unknown, failed or offline account state as saved',()=>{
 for(const status of ['unknown','failed','conflict','corrupt'])assert.equal(saveFeedback(status,true).kind,'error');
 assert.equal(saveFeedback('pending',true).kind,'pending');assert.match(saveFeedback('ready',true).label,/Saved/);
 assert.match(saveFeedback('ready',false).label,/This browser/);assert.equal(saveFeedback('ready',true,true).kind,'error');
});
