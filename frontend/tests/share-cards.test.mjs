import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker,{handleShare,jpegSize} from '../worker/share-cards.mjs';

// Header fixture for parser/routing tests. Browser acceptance separately uses an actual canvas JPEG.
const jpeg=Uint8Array.from([255,216,255,192,0,17,8,2,118,4,176,3,1,17,0,2,17,0,3,17,0,255,217]);
const origin='https://folkplay.org';
function database(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../worker/share-schema.sql',import.meta.url),'utf8'));
 return {sql,prepare(query){return {bind(...args){const bound=args.map(a=>a instanceof ArrayBuffer?Buffer.from(a):a);return {async first(){return sql.prepare(query).get(...bound)||null;},async run(){return {meta:{changes:Number(sql.prepare(query).run(...bound).changes)}};}};}};}};
}
const upload=(ip='test',data=jpeg)=>new Request(origin+'/api/share-cards?mode=classic&score=7',{method:'POST',headers:{Origin:origin,'Content-Type':'image/jpeg','CF-Connecting-IP':ip},body:data});
test('public card round trip serves screenshot bytes, server-rendered social metadata and HEAD',async()=>{
 const db=database(),env={SHARE_DB:db};const response=await handleShare(upload(),env);assert.equal(response.status,201);
 const {url,expiresAt}=await response.json();assert(url.startsWith(origin+'/share/'));assert(expiresAt>Date.now()+6*86400000);
 const page=await handleShare(new Request(url),env),html=await page.text();assert(html.includes('og:image'));assert(html.includes('summary_large_image'));assert(html.includes('7 points'));assert.equal(page.headers.get('X-Robots-Tag'),'noindex, nofollow');
 const image=await handleShare(new Request(url+'image.jpg'),env);assert.equal(image.headers.get('Content-Type'),'image/jpeg');assert.deepEqual(new Uint8Array(await image.arrayBuffer()),jpeg);
 assert.equal((await (await handleShare(new Request(url+'image.jpg',{method:'HEAD'}),env)).arrayBuffer()).byteLength,0);
 db.sql.exec('UPDATE share_cards SET expires=0');assert.equal((await handleShare(new Request(url),env)).status,410);db.sql.close();
});
test('uploads reject cross-origin requests, wrong files, unbounded scores and oversized bodies',async()=>{
 const db=database(),env={SHARE_DB:db};const cross=upload();cross.headers.set('Origin','https://other.example');assert.equal((await handleShare(cross,env)).status,403);
 assert.equal((await handleShare(upload('a',new Uint8Array(250001)),env)).status,413);
 assert.equal((await handleShare(upload('a',new TextEncoder().encode('<html>not an image</html>')),env)).status,400);
 const req=upload();assert.equal((await handleShare(new Request(req.url.replace('score=7','score=Infinity'),req),env)).status,400);
 assert.equal((await handleShare(upload(),{})).status,503);assert.equal(db.sql.prepare('SELECT count(*) n FROM share_cards').get().n,0);db.sql.close();
});
test('an atomic upload quota prevents simultaneous duplicate requests from consuming capacity',async()=>{
 const db=database(),env={SHARE_DB:db};const results=await Promise.all([handleShare(upload('same'),env),handleShare(upload('same'),env)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,429]);
 const now=Math.floor(Date.now()/1000);db.sql.prepare('UPDATE share_cards SET created=?').run(now-120);
 for(let i=0;i<4;i++){assert.equal((await handleShare(upload('same'),env)).status,201);db.sql.prepare('UPDATE share_cards SET created=?').run(now-120);}
 assert.equal((await handleShare(upload('same'),env)).status,429);db.sql.close();
});
test('hourly cleanup removes expired cards and old network hashes without deleting active screenshots',async()=>{
 const db=database(),env={SHARE_DB:db};await handleShare(upload(),env);const now=Math.floor(Date.now()/1000);
 db.sql.prepare('UPDATE share_cards SET created=?').run(now-90000);await worker.scheduled({},env);
 assert.equal(db.sql.prepare('SELECT network FROM share_cards').get().network,null);
 db.sql.exec('UPDATE share_cards SET expires=0');await worker.scheduled({},env);assert.equal(db.sql.prepare('SELECT count(*) n FROM share_cards').get().n,0);db.sql.close();
});
test('JPEG parser rejects metadata-bearing and invalid files',()=>{
 assert.deepEqual(jpegSize(jpeg),{width:1200,height:630});const metadata=jpeg.slice();metadata[3]=225;assert.equal(jpegSize(metadata),null);assert.equal(jpegSize(new Uint8Array(50)),null);
});
