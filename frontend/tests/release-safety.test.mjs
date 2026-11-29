import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {buildProfile,isPublicRoute,isIndexableRoute} from '../scripts/build-profile.mjs';
import {createPreviewServer} from '../scripts/serve.mjs';

const config={stage:'frontend-preview',siteOrigin:'https://folkplay.org',contactEmail:'support@folkplay.org',contactEmailVerified:false};
test('candidate builds cannot accidentally enable production indexing or local test credits',()=>{
 const p=buildProfile(config,['--candidate']);
 assert.equal(p.directory,'dist-release');assert.equal(p.indexable,false);assert.equal(p.publicBuild,true);
 assert.equal(p.runtime.stage,'release-candidate');
 assert.throws(()=>buildProfile(config,['--production']),/mailbox/);
 assert.throws(()=>buildProfile({...config,contactEmail:''},['--candidate']),/contact email/);
 assert.throws(()=>buildProfile({...config,siteOrigin:'http://localhost'},['--candidate']),/HTTPS/);
 assert.throws(()=>buildProfile(config,['--candidate','--production']),/one build profile/);
 const reviewed=buildProfile({...config,stage:'production',contactEmailVerified:true},['--production']);
 assert.equal(reviewed.indexable,true);assert.equal(reviewed.directory,'dist-production');
 assert.equal(isPublicRoute('/__dev/game/v10/'),false);assert.equal(isIndexableRoute('/collection/'),false);
 assert.throws(()=>createPreviewServer('../'),/Unknown preview directory/);
});

test('release candidate serves public routes, contact and game assets while developer pages return 404',async(t)=>{
 // Run npm run build:candidate before this test, or as part of release verification.
 try{await stat('dist-release/index.html');}catch{t.skip('Build the release candidate before artifact checks.');return;}
 const server=createPreviewServer('dist-release');await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 try{
  for(const route of ['/account/','/leaderboard/','/daily-challenge/','/pricing/','/','/games/ring-toss/','/how-to-play/','/collection/','/privacy','/terms','/contact']){
   const response=await fetch(origin+route),html=await response.text();assert.equal(response.status,200,route);
   assert.match(html,/name="robots" content="noindex,nofollow"/);
   assert.doesNotMatch(html,/Free tutorial|tutorial rings|5 free|UI test tools|Local preview|UI copy draft|Email address pending|Prototype catalogue|Test Coins|href="\/__dev\//i,route);
   for(const [,asset] of html.matchAll(/(?:src|href)="(\/(?:assets|styles|js)\/[^"?#]+)[^"]*"/g))assert.equal((await fetch(origin+asset)).status,200,asset);
   if(route==='/contact')assert.match(html,/href="mailto:support@folkplay\.org"/);
   if(route==='/how-to-play/')assert.match(html,/Portrait pauses the game with a rotation prompt/);
  }
  for(const route of ['/__dev/ui/','/__dev/game/v10/','/__dev/vendor/','/design/','/missing/'])assert.equal((await fetch(origin+route)).status,404,route);
  assert.match(await(await fetch(origin+'/robots.txt')).text(),/Disallow: \//);
  assert.doesNotMatch(await(await fetch(origin+'/sitemap.xml')).text(),/<loc>/);
  const headers=await readFile('dist-release/_headers','utf8');assert.match(headers,/X-Robots-Tag: noindex, nofollow/);
  const record=JSON.parse(await readFile('evidence/build-candidate.json','utf8'));assert.equal(record.deploymentPerformed,false);assert.equal(record.routes.length,12);assert(!record.routes.some(r=>r.startsWith('/__dev/')));
 }finally{await new Promise(resolve=>server.close(resolve));}
});
