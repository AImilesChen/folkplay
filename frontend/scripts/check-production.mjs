import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=(process.argv[2]??'http://127.0.0.1:8794').replace(/\/$/,'');
const rows=[];
for(const route of ['/account/','/leaderboard/','/daily-challenge/','/','/games/ring-toss/','/how-to-play/','/pricing/','/collection/','/privacy','/terms','/contact']){
 const res=await fetch(base+route),html=await res.text();
 assert.equal(res.status,200,route);assert.match(html,/<h1[ >]/);assert.match(html,/<title>[^<]+<\/title>/);assert.match(html,/name="description"/);
 const canonical=route==='/games/ring-toss/'?'/':route;
 assert(html.includes(`rel="canonical" href="https://folkplay.org${canonical}"`),route+' canonical');
 const indexable=['/leaderboard/','/daily-challenge/','/','/how-to-play/','/pricing/'].includes(route);
 assert.equal(/name="robots" content="noindex/.test(html),!indexable,route+' robots');
 assert.equal((res.headers.get('x-robots-tag')??'').includes('noindex'),['/account/','/collection/','/privacy','/terms','/contact'].includes(route),route+' headers');
 assert(res.headers.get('content-security-policy')?.includes("object-src 'none'"));
 assert(!html.includes('Test Coins'));assert(!html.includes('G-FAKE'));
 if(route==='/contact')assert(html.includes('mailto:support@folkplay.org'));
 for(const asset of new Set([...html.matchAll(/(?:src|href)="(\/(?:assets|styles|js)\/[^"?#]+)/g)].map(m=>m[1])))assert.equal((await fetch(base+asset)).status,200,asset);
 rows.push({route,status:200,metadata:true,assets:true,indexable});
}
for(const route of ['/__dev/game/v10/','/__dev/ui/','/.git/config','/.env','/evidence/mail-setup.json','/missing-page/'])assert.equal((await fetch(base+route)).status,404,route);
const robots=await(await fetch(base+'/robots.txt')).text();assert.match(robots,/Allow: \//);assert.match(robots,/Disallow: \/__dev\//);assert.match(robots,/Sitemap: https:\/\/folkplay\.org\/sitemap.xml/);
const sitemap=await(await fetch(base+'/sitemap.xml')).text();assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),['https://folkplay.org/leaderboard/','https://folkplay.org/daily-challenge/','https://folkplay.org/','https://folkplay.org/how-to-play/','https://folkplay.org/pricing/']);
const redirect=await fetch(base+'/games/ring-toss',{redirect:'manual'});assert([301,307,308].includes(redirect.status));assert(redirect.headers.get('location')?.endsWith('/games/ring-toss/'));
await mkdir('evidence',{recursive:true});await writeFile('evidence/production-http-'+(base.includes('127.0.0.1')?'local':'live')+'.json',JSON.stringify({base,checkedAt:new Date().toISOString(),rows,privateRoutesExcluded:true,robots:true,sitemap:true,redirects:true},null,2));
console.log('Production HTTP checks passed: 11 public pages, assets, 6 excluded routes, headers, robots, sitemap and redirects.');
