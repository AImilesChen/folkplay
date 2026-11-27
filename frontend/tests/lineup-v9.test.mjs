import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initPhysics,TossSimulation,decodeMeshes} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
import {CATALOG} from '../.compiled/catalog.js';
await initPhysics();
const manifest=JSON.parse(await readFile('public/assets/game/lineup-v9/manifest.json')),bytes=await readFile('public/assets/game/lineup-v9/collision.bin'),meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets),calibrated=JSON.parse(await readFile('evidence/calibrated-lineup-v9.json')).found;
const run=target=>{const input=calibrated[target.id]?.input;assert(input,target.id+' needs a genuine launch');const sim=new TossSimulation(manifest.targets,meshes,input);try{let result;while(!result)result=sim.step();return result;}finally{sim.dispose();}};
test('forty independently scored positions reuse thirty designs in 16/12/8/4 rows',()=>{
 const products=manifest.targets.filter(t=>t.kind==='product');assert.equal(manifest.version,'rapier-0.21-v9');assert.equal(manifest.bytes,bytes.length);assert.equal(manifest.targets.length,41);assert.equal(products.length,40);assert.equal(new Set(manifest.targets.map(t=>t.id)).size,41);assert.equal(new Set(products.map(t=>t.productId)).size,30);assert.equal(CATALOG.length,30);
 const rows=new Map();for(const t of products)rows.set(t.z,(rows.get(t.z)??0)+1);assert.deepEqual([...rows.values()],[16,12,8,4]);assert.equal(new Set(products.map(t=>new URL(t.file,'http://localhost/assets/game/lineup-v9/').pathname)).size,30);
 for(const t of products){const product=CATALOG.find(p=>p.id===t.productId);assert(product);assert.equal(t.points,product.points);const first=products.find(p=>p.productId===t.productId);assert.deepEqual(meshes.get(t.id),meshes.get(first.id));}
 const head=manifest.targets.find(t=>t.kind==='vendor');assert.equal(head.x,0);assert(head.height<1.03);
});
for(const target of manifest.targets)test(`forty-position world genuinely reaches ${target.id}`,()=>{const result=run(target);assert.equal(result.instance??result.target??result.product,target.id);assert.equal(result.product,target.kind==='vendor'?null:target.productId);assert.equal(result.points,target.points);assert.equal(result.reason,'catch');});
test('two different copies score once per throw and add to one catalogue collectible',()=>{
 let s=newProgress(100000),n=0;const apply=command=>s=applyCommand(s,command,'v9-'+(++n),100000);apply({type:'age',value:'accepted'});apply({type:'exchange',pack:'rings-20'});apply({type:'start',mode:'classic'});assert.equal(s.round.physicsVersion,PHYSICS_VERSION);
 const copies=manifest.targets.filter(t=>t.productId==='gold-ingot');assert.equal(copies.length,2);for(let i=0;i<copies.length;i++){const result=run(copies[i]),shot='gold-'+i;apply({type:'throw',shot});apply({type:'settle',shot,product:result.product,points:result.points});}
 assert.equal(s.collection['gold-ingot'],100000,'collection stores the unlock timestamp, not a duplicate catalogue entry');assert.equal(Object.keys(s.collection).length,1);assert.equal(s.round.ringsLeft,18);assert.equal(s.round.score,3);assert.equal(s.coins,80);assert(validProgress(s));
});
test('unfinished thirty-position rounds keep their existing physics and resources',()=>{
 let s=newProgress(100000);s=applyCommand(s,{type:'age',value:'accepted'},'age',100000);s.inventory=20;s=applyCommand(s,{type:'start',mode:'classic'},'start',100000);s.round.physicsVersion='rapier-0.21-v8';s=applyCommand(s,{type:'throw',shot:'saved-v8'},'throw',100000);assert.equal(s.round.pendingThrow.physicsVersion,'rapier-0.21-v8');assert.equal(s.round.ringsLeft,19);assert(validProgress(s));
});
