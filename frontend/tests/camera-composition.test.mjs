import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {composeCompactStall,composeMarketOverlay,positionHeldRing} from '../.compiled/game/camera-composition.js';
import {decodeMeshes,launchPosition} from '../.compiled/game/physics.js';
import {RING} from '../.compiled/game/types.js';

// Real collision extents catch a zoom change that clips a front product or head.
const versions=['legacy-v1','lineup-v3','lineup-v4','lineup-v5','lineup-v6','lineup-v7','lineup-v8','lineup-v9'];
test('phone framing enlarges prizes, keeps forty real colliders visible and leaves desktop unchanged',async()=>{
 const manifest=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json'));
 const bytes=await readFile('public/assets/game/lineup-v11/collision.bin');
 const meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets);
 assert.equal(manifest.targets.filter(t=>t.kind!=='vendor').length,40);
 for(const aspect of [2,2.47,2.8,3.5]){
  const desktop=new T.OrthographicCamera(-1,1,1,-1,.02,60),phone=desktop.clone(),explicitDesktop=desktop.clone();
  const old=composeMarketOverlay(desktop,aspect,false,4.96,.32),current=composeMarketOverlay(phone,aspect,false,4.96,.32,true);
  composeMarketOverlay(explicitDesktop,aspect,false,4.96,.32,false);
  assert.deepEqual(desktop.projectionMatrix.elements,explicitDesktop.projectionMatrix.elements);
  assert(current.width<old.width,'phone should use the reclaimed height for larger prizes');
  for(const t of manifest.targets){
   const box=new T.Box3().setFromArray(meshes.get(t.id).positions);
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new T.Vector3(x+t.x,y+t.top,z+t.z).project(phone);
    assert(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,`${t.id} clipped at ${aspect}`);
   }
  }
  const ring=new T.Mesh(new T.TorusGeometry(RING.radius,RING.tube,10,48));
  positionHeldRing(ring,launchPosition,true,phone,true,{x:0,y:-.87});ring.updateMatrixWorld();
  const positions=ring.geometry.getAttribute('position');for(let i=0;i<positions.count;i++){const p=new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(ring.matrixWorld).project(phone);assert(Math.abs(p.x)<1&&Math.abs(p.y)<1,'held ring must remain grabbable');}
  ring.geometry.dispose();ring.material.dispose();
 }
});
for(const version of versions){
 const manifest=JSON.parse(await readFile(`public/assets/game/${version}/manifest.json`));
 const bytes=await readFile(`public/assets/game/${version}/collision.bin`);
 const meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets);
 for(const aspect of [1,1.4,1.8,2.423,3.0,3.303])test(`${version} compact camera keeps targets inside at ${aspect}`,()=>{
  const camera=new T.OrthographicCamera(-1,1,1,-1,.02,60);composeCompactStall(camera,aspect,['lineup-v5','lineup-v6','lineup-v7','lineup-v8','lineup-v9'].includes(version),0,version==='lineup-v8'||version==='lineup-v9',version==='lineup-v9');
  for(const target of manifest.targets){
   const box=new T.Box3().setFromArray(meshes.get(target.id).positions);
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y+(target.kind==='vendor'?.10:0)])for(const z of [box.min.z,box.max.z]){
    const p=new T.Vector3(x+target.x,y+target.top,z+target.z).project(camera);
    assert(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,`${target.id}: ${p.toArray()}`);
   }
  }
 });
}
test('foreground ring stays fully visible and rear prizes keep their readable scale',()=>{
 for(const market of [false,true])for(const aspect of [1,1.8,2.423,3.303]){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.02,60);composeCompactStall(camera,aspect,market);
  const geometry=new T.TorusGeometry(RING.radius,RING.tube,10,48),ring=new T.Mesh(geometry);
  positionHeldRing(ring,launchPosition,market);ring.updateMatrixWorld();
  const positions=geometry.getAttribute('position');
  for(let i=0;i<positions.count;i++){const p=new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(ring.matrixWorld).project(camera);assert(Math.abs(p.x)<1&&Math.abs(p.y)<1);}
  const sizeAt=z=>new T.Vector3(.1,.3,z).project(camera).x-new T.Vector3(-.1,.3,z).project(camera).x;
  assert(Math.abs(sizeAt(-2)-sizeAt(1.3))<1e-8,'rear product must not shrink with distance');
  geometry.dispose();ring.material.dispose();
 }
 assert.deepEqual(launchPosition,{x:0,y:.43,z:2.2},'framing must not move the physical launch');
});

test('overlay HUD adds foreground without reducing prize scale; held ring is below the carpet',()=>{
 for(const aspect of [1.8,2.1,2.7]){
  const before=new T.OrthographicCamera(-1,1,1,-1,.02,60),after=before.clone(),overlay=.11;
  const old=composeCompactStall(before,aspect/(1-overlay),true),current=composeCompactStall(after,aspect,true,overlay);assert(Math.abs(old.width-current.width)<1e-8);
  const ring=new T.Mesh(new T.TorusGeometry(RING.radius,RING.tube,10,48));positionHeldRing(ring,launchPosition,true,after);const center=ring.position.clone().project(after),edge=new T.Vector3(0,0,1.50).project(after);
  assert(center.y<edge.y-.10,'pavement must separate ring from prizes');assert(Math.abs(center.y+.85)<1e-7);ring.geometry.dispose();ring.material.dispose();
 }
});
