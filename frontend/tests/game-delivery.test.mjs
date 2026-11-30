import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import * as T from 'three';
import {packCollision} from '../scripts/game-delivery.mjs';
import {unpackCollision} from '../.compiled/game/collision-pack.js';
import {GAME_ASSETS} from '../.compiled/game/asset-delivery.js';
import {WorldAssets} from '../.compiled/game/world-assets.js';
import {SpriteVendorActor} from '../.compiled/game/sprite-vendor-actor.js';
test('deduplicated collision transport reconstructs every original byte for current and saved booths',async()=>{
 for(const version of ['v10','v11']){const base='public/assets/game/lineup-'+version+'/',m=JSON.parse(await readFile(base+'manifest.json')),bytes=await readFile(base+'collision.bin'),packed=packCollision(bytes,m.targets);assert.deepEqual(Buffer.from(unpackCollision(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength))),bytes);assert(gzipSync(packed).length<gzipSync(bytes).length*.8);}
 assert.throws(()=>unpackCollision(new ArrayBuffer(8)),/Invalid/);
});
test('malformed packed transport falls back to original collider bytes',async()=>{
 const key='/assets/game/lineup-v11/collision.bin';GAME_ASSETS[key]={url:'/raw.bin',packed:'/bad.pack.gz'};
 try{const a=new WorldAssets('rapier-0.21-v11','https://test.invalid',async url=>url.endsWith('manifest.json')?Response.json({version:'rapier-0.21-v11',targets:[]}):url.endsWith('bad.pack.gz')?new Response(gzipSync(new Uint8Array(8))):new Response(gzipSync(new Uint8Array([1,2,3]))));assert.deepEqual(new Uint8Array(await a.collision),new Uint8Array([1,2,3]));}finally{delete GAME_ASSETS[key];}
});
test('compressed model failures fall back to the matching immutable raw copy',async()=>{
 const key='/assets/game/lineup-v11/toy.glb';GAME_ASSETS[key]={url:'/hashed.glb',gzip:'/broken.glb.gz'};const calls=[];
 try{const a=new WorldAssets('rapier-0.21-v11','https://test.invalid',async url=>{calls.push(url);if(url.endsWith('manifest.json'))return Response.json({version:'rapier-0.21-v11',targets:[{file:'toy.glb'}]});if(url.endsWith('.gz'))return new Response(null,{status:404});return new Response(new Uint8Array([9,8,7]));});assert.deepEqual(new Uint8Array(await a.model(a.url('toy.glb'))),new Uint8Array([9,8,7]));assert(calls.includes('https://test.invalid/hashed.glb'));}finally{delete GAME_ASSETS[key];}
});
test('deferred greeting and reactions preserve mouth frames, geometry and walking',()=>{
 const performance=new T.Texture(),greeting=new T.Texture(),reactions=new T.Texture(),actor=new SpriteVendorActor(new T.Group(),performance,.86,performance,()=>.5,undefined,false),vertices=Array.from(actor.mesh.geometry.attributes.position.array);
 actor.speak(true,()=>2);actor.update(.02,false,false,false);assert.equal(actor.mesh.material.map,performance);assert.equal(actor.pose[0],8);
 actor.speak(false);actor.react(true);actor.update(.02,false,false,false);assert.equal(actor.mesh.material.map,performance);
 actor.attachAtlas('greeting',greeting);actor.attachAtlas('reactions',reactions);actor.react(true);actor.update(.02,false,false,false);assert.equal(actor.mesh.material.map,reactions);assert.deepEqual(Array.from(actor.mesh.geometry.attributes.position.array),vertices);actor.dispose();
});
test('production delivery keeps exact model/WASM bytes and preloads the engine only on game routes',async(t)=>{
 let report;try{report=JSON.parse(await readFile('evidence/game-delivery-production.json'));}catch{t.skip('Build production before artifact verification');return;}
 for(const [original,entry] of Object.entries(report.assets))if(original.endsWith('.glb'))assert.deepEqual(gunzipSync(await readFile('dist-production'+entry.gzip)),await readFile('dist-production'+original));
 assert.deepEqual(await readFile('dist-production'+report.wasm),await readFile('node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm'));
 const home=await readFile('dist-production/index.html','utf8'),guide=await readFile('dist-production/how-to-play/index.html','utf8');assert.match(home,/rel="modulepreload"/);assert.match(home,/application\/wasm/);assert.doesNotMatch(guide,/rel="modulepreload"|application\/wasm/);
 assert.match(await readFile('dist-production/_headers','utf8'),/\/assets\/game\/cache\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
});
