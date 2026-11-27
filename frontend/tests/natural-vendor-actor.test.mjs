import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {NaturalVendorActor} from '../.compiled/game/natural-vendor-actor.js';
import {decodeMeshes} from '../.compiled/game/physics.js';

test('natural vendor keeps the whole face rigid through greeting, looking and reactions',async()=>{
 const manifest=JSON.parse(await readFile('public/assets/game/lineup-v8/manifest.json')),bytes=await readFile('public/assets/game/lineup-v8/collision.bin'),target=manifest.targets.find(t=>t.kind==='vendor'),data=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets).get(target.id);
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(data.positions,3)),group=new T.Group();group.position.set(target.x,0,target.z);group.add(new T.Mesh(geometry,new T.MeshBasicMaterial()));const actor=new NaturalVendorActor(group,target.height);let mesh;group.traverse(o=>{if(o instanceof T.SkinnedMesh)mesh=o;});
 const p=mesh.geometry.getAttribute('position'),w=mesh.geometry.getAttribute('skinWeight'),face=[];for(let i=0;i<p.count;i++){assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6);if(p.getY(i)>.80*target.height)face.push(i);}
 assert(face.length>100);const faceBox=new T.Box3().setFromPoints(face.map(i=>new T.Vector3().fromBufferAttribute(p,i)));assert(faceBox.getSize(new T.Vector3()).x/target.height>.20,'head must not be squeezed to fit the ring');
 const posed=i=>mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(p,i));let maximumHandMotion=0;
 for(let frame=0;frame<120;frame++){
  if(frame===40){actor.speak(true);actor.react(false);}actor.update(.075,false,false,false);group.updateMatrixWorld(true);const anchor=face[0],originalAnchor=new T.Vector3().fromBufferAttribute(p,anchor),posedAnchor=posed(anchor);
  for(let n=0;n<face.length;n+=13){const i=face[n],before=new T.Vector3().fromBufferAttribute(p,i).distanceTo(originalAnchor),after=posed(i).distanceTo(posedAnchor);assert(Math.abs(before-after)<1e-6,'face distances must remain unchanged in every pose');}
  for(let i=0;i<p.count;i+=9){const point=new T.Vector3().fromBufferAttribute(p,i),motion=posed(i).distanceTo(point);if(point.y<.4*target.height)assert(motion<1e-6);if(point.x<-.22*target.height&&point.y>.66*target.height)maximumHandMotion=Math.max(maximumHandMotion,motion);}
 }
 assert(maximumHandMotion>.005);actor.update(.1,true,false,false);group.updateMatrixWorld(true);for(let i=0;i<p.count;i+=7)assert(posed(i).distanceTo(new T.Vector3().fromBufferAttribute(p,i))<1e-6);
 actor.update(.2,false,true,false);assert(actor.pose.every(v=>v===0));actor.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
