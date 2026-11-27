import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {VendorActor} from '../.compiled/game/vendor-actor.js';
import {decodeMeshes} from '../.compiled/game/physics.js';

test('actual vendor mesh has normalized skin weights, planted feet and collision-safe flight pose',async()=>{
 const manifest=JSON.parse(await readFile('public/assets/game/lineup-v7/manifest.json')),bytes=await readFile('public/assets/game/lineup-v7/collision.bin'),target=manifest.targets.find(t=>t.kind==='vendor'),data=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets).get(target.id);
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(data.positions,3)),group=new T.Group();group.position.set(target.x,0,target.z);group.add(new T.Mesh(geometry,new T.MeshBasicMaterial()));
 const actor=new VendorActor(group);let mesh;group.traverse(o=>{if(o instanceof T.SkinnedMesh)mesh=o;});assert(mesh);const p=mesh.geometry.getAttribute('position'),w=mesh.geometry.getAttribute('skinWeight');
 for(let i=0;i<w.count;i++)assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6);
 const posed=i=>mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(p,i));
 actor.update(1.3,false,false,false);group.updateMatrixWorld(true);let movingHead=0,movingHand=0;
 for(let i=0;i<p.count;i++){const original=new T.Vector3().fromBufferAttribute(p,i),distance=posed(i).distanceTo(original);assert(Number.isFinite(distance));if(original.y<.4)assert(distance<1e-6,'feet must stay planted');if(original.y>1.25)movingHead=Math.max(movingHead,distance);if(original.x<-.30&&original.y>1.0)movingHand=Math.max(movingHand,distance);}
 assert(movingHead>.002);assert(movingHand>.004);
 actor.update(.1,true,false,false);group.updateMatrixWorld(true);for(let i=0;i<p.count;i++)assert(posed(i).distanceTo(new T.Vector3().fromBufferAttribute(p,i))<1e-6,'flight must match collision mesh');
 actor.speak(true);actor.react(true);actor.update(.3,false,false,false);assert(actor.pose.some(v=>Math.abs(v)>.05));actor.update(.1,false,true,false);assert(actor.pose.every(v=>v===0));
 actor.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
