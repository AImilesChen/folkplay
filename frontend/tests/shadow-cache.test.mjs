import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ShadowCache} from '../.compiled/game/shadow-cache.js';
test('static prizes reuse shadows; ring and parent movement update the next map',()=>{
 const scene=new T.Scene(),group=new T.Group(),ring=new T.Mesh(new T.TorusGeometry(),new T.MeshStandardMaterial()),cache=new ShadowCache();ring.castShadow=true;group.add(ring);scene.add(group);
 assert.equal(cache.changed(scene),true);assert.equal(cache.changed(scene),false);
 ring.position.x=.3;assert.equal(cache.changed(scene),true);assert.equal(cache.changed(scene),false);
 group.rotation.z=.4;assert.equal(cache.changed(scene),true);
 ring.geometry=new T.TorusGeometry(.2,.02);assert.equal(cache.changed(scene),true);
 group.visible=false;assert.equal(cache.changed(scene),true);assert.equal(cache.changed(scene),false);
 group.visible=true;assert.equal(cache.changed(scene),true);
 ring.material.visible=false;assert.equal(cache.changed(scene),true);ring.material.visible=true;assert.equal(cache.changed(scene),true);
 cache.clear();assert.equal(cache.changed(scene),true);
});
test('sprite motion without a casting crown does not recalculate static shadows',()=>{
 const scene=new T.Scene(),prize=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()),sprite=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial()),cache=new ShadowCache();prize.castShadow=true;scene.add(prize,sprite);cache.changed(scene);
 for(let i=0;i<20;i++){sprite.position.x=i*.02;assert.equal(cache.changed(scene),false);}
 const crown=new T.Mesh(new T.TorusGeometry(),new T.MeshStandardMaterial());crown.castShadow=true;sprite.add(crown);assert.equal(cache.changed(scene),true);sprite.position.x=.8;assert.equal(cache.changed(scene),true);scene.remove(prize);assert.equal(cache.changed(scene),true);
});
