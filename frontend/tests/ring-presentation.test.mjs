import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WebGLRenderList} from 'three/src/renderers/webgl/WebGLRenderLists.js';
import {setRingOverlay} from '../.compiled/game/ring-presentation.js';

test('fading pavement cannot paint over the held ring in the actual Three render queues',()=>{
 const ring=new T.Mesh(new T.TorusGeometry(.18,.012),new T.MeshStandardMaterial());
 const floor=new T.Mesh(new T.PlaneGeometry(24,10),new T.MeshStandardMaterial({transparent:true}));
 const camera=new T.OrthographicCamera(),list=new WebGLRenderList();
 setRingOverlay(ring,true);
 list.init();
 // Neither insertion order nor projected depth may let the transparent floor cover the UI prop.
 for(const order of [[ring,floor],[floor,ring]]){
  for(const depth of [-.9,.9]){
   list.init();
   for(const mesh of order)list.push(mesh,mesh.geometry,mesh.material,0,mesh===ring?depth:0,null,camera);
   list.sort();
   assert.equal([...list.opaque,...list.transmissive,...list.transparent].at(-1).object,ring);
  }
 }
 assert.equal(ring.material.depthTest,false);
 assert.equal(ring.material.depthWrite,false);
 ring.geometry.dispose();ring.material.dispose();floor.geometry.dispose();floor.material.dispose();
});

test('a launched ring returns to world depth so prizes can occlude its flight',()=>{
 const ring=new T.Mesh(new T.TorusGeometry(.18,.012),new T.MeshStandardMaterial());
 setRingOverlay(ring,true);
 setRingOverlay(ring,false);
 const list=new WebGLRenderList();list.init();list.push(ring,ring.geometry,ring.material,0,0,null,new T.OrthographicCamera());
 assert.equal(list.opaque[0].object,ring);
 assert.equal(ring.material.depthTest,true);
 assert.equal(ring.material.depthWrite,true);
 assert.equal(ring.renderOrder,0);
 assert.equal(ring.castShadow,true);
 ring.geometry.dispose();ring.material.dispose();
});
