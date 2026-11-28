import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WorldAssets} from '../.compiled/game/world-assets.js';
import {gzipSync} from 'node:zlib';

const turn=()=>new Promise(resolve=>setImmediate(resolve));
const manifest=(version,files)=>({version,bytes:4,targets:files.map(file=>({file}))});
test('model downloads start ahead of renderer demand, deduplicate files and respect the network limit',async()=>{
 const files=Array.from({length:13},(_,i)=>`toy-${i}.glb`),pending=[],calls=[];
 let active=0,peak=0;
 const request=async url=>{
  calls.push(url);
  if(url.endsWith('manifest.json'))return Response.json(manifest('rapier-0.21-v11',[...files,files[0]]));
  if(url.endsWith('collision.bin.gz'))return new Response(gzipSync(new Uint8Array(4)));
  if(url.endsWith('collision.bin'))return new Response(new Uint8Array(4));
  active++;peak=Math.max(peak,active);
  return new Promise(resolve=>pending.push(()=>{active--;resolve(new Response(new Uint8Array([7,8,9])));}));
 };
 const assets=new WorldAssets('rapier-0.21-v11','https://example.test',request,6);
 await assets.manifest;
 assert.equal(active,6,'fetch models before the renderer asks for the first model');
 const first=assets.model(assets.url(files[0]));
 while(pending.length){pending.splice(0).forEach(resolve=>resolve());await turn();}
 assert.equal((await first).byteLength,3);
 assert.equal(peak,6);
 assert.equal(calls.filter(url=>url.endsWith('.glb')).length,13,'repeated prize positions reuse their design download');
 assert.equal(await assets.model(assets.url(files[0])),await first,'decode consumes the already downloaded bytes');
});

test('saved legacy rounds use their own manifest, collisions and original model paths',async()=>{
 const calls=[];
 const assets=new WorldAssets('rapier-0.21-v1','https://example.test',async url=>{calls.push(url);return url.endsWith('manifest.json')?Response.json(manifest('rapier-0.21-v1',['festival-lion.glb'])):new Response(new Uint8Array(4));});
 await assets.model(assets.url('festival-lion.glb'));
 assert(calls.includes('/assets/game/legacy-v1/collision.bin'));
 assert(calls.includes('https://example.test/assets/game/festival-lion.glb'));
});

test('a failed model rejects the scene load and a fresh retry can download it',async()=>{
 let fail=true;
 const request=async url=>url.endsWith('manifest.json')?Response.json(manifest('rapier-0.21-v11',['toy.glb'])):new Response(new Uint8Array(4),{status:url.endsWith('.glb')&&fail?503:200});
 const first=new WorldAssets('rapier-0.21-v11','https://example.test',request);
 await assert.rejects(first.model(first.url('toy.glb')),/Game asset unavailable/);
 fail=false;
 const retry=new WorldAssets('rapier-0.21-v11','https://example.test',request);
 assert.equal((await retry.model(retry.url('toy.glb'))).byteLength,4);
});

test('a mismatched manifest never queues unversioned model downloads',async()=>{
 const calls=[];
 const assets=new WorldAssets('rapier-0.21-v11','https://example.test',async url=>{calls.push(url);return url.endsWith('manifest.json')?Response.json(manifest('rapier-0.21-v10',['toy.glb'])):new Response(new Uint8Array(4));});
 await assert.rejects(assets.manifest,/Incompatible physics assets/);
 assert(!calls.some(url=>url.endsWith('.glb')));
});

test('compressed collision transport restores every byte and avoids a second raw download',async()=>{
 const raw=new Uint8Array([0,1,3,9,25,81,255,0]),calls=[];
 const assets=new WorldAssets('rapier-0.21-v11','https://example.test',async url=>{
  calls.push(url);
  if(url.endsWith('manifest.json'))return Response.json(manifest('rapier-0.21-v11',[]));
  assert(url.endsWith('collision.bin.gz'));
  return new Response(gzipSync(raw));
 });
 assert.deepEqual(new Uint8Array(await assets.collision),raw);
 assert(!calls.some(url=>url.endsWith('collision.bin')));
});

test('a missing compressed file falls back to the compatible original collision file',async()=>{
 const raw=new Uint8Array([2,4,6,8]);
 const assets=new WorldAssets('rapier-0.21-v11','https://example.test',async url=>url.endsWith('manifest.json')?Response.json(manifest('rapier-0.21-v11',[])):url.endsWith('.gz')?new Response(null,{status:404}):new Response(raw));
 assert.deepEqual(new Uint8Array(await assets.collision),raw);
});
