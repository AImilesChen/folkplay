import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ThreeRapierEngine} from '../.compiled/game/three-engine.js';
import {RingTrail} from '../.compiled/game/ring-trail.js';
import {PHYSICS_VERSION} from '../.compiled/game/types.js';
const landing=i=>({position:{x:i*.1,y:.02,z:0},rotation:{x:0,y:0,z:0,w:1}});
function fixture(){
 const engine=new ThreeRapierEngine();engine.version=PHYSICS_VERSION;engine.host={dataset:{}};engine.ringTrail=new RingTrail();
 engine.ring=new T.Mesh();engine.extraRings=[new T.Mesh(),new T.Mesh()];
 const prize=new T.Group(),vendor=new T.Group();prize.userData.baseY=vendor.userData.baseY=0;
 engine.productGroups=new Map([['prize',prize],['vendor-head',vendor]]);engine.vendor=vendor;
 engine.targets=[{id:'vendor-head',kind:'vendor',x:0,z:0,height:1,top:0}];
 return engine;
}
function round(){return {id:'paid-round',mode:'magic',status:'active',physicsVersion:PHYSICS_VERSION,throws:2,pendingShot:null,landedRings:[landing(0),landing(1)],cleared:['prize'],vendorHits:5,score:8,catches:['gold-ingot']};}
for(const status of ['complete','abandoned','expired'])test(status+' round clears rendered rings and restores the booth without altering saved results',()=>{
 const engine=fixture(),active=round();engine.configureRound(active);
 assert.equal(engine.ringTrail.mesh.count,2);assert.equal(engine.crown.children.length,5);
 assert.equal(engine.productGroups.get('prize').visible,false);assert.equal(engine.productGroups.get('vendor-head').visible,false);
 engine.ring.visible=true;engine.extraRings.forEach(r=>{r.visible=true;});
 const ended={...active,status},saved=structuredClone(ended);engine.configureRound(ended);
 assert.equal(engine.ringTrail.mesh.count,0);assert.equal(engine.crown.children.length,0);
 assert.equal(engine.ring.visible,false);assert(engine.extraRings.every(r=>!r.visible));
 assert.equal(engine.productGroups.get('prize').visible,true);assert.equal(engine.productGroups.get('vendor-head').visible,true);
 assert.equal(engine.host.dataset.retainedRings,'0');assert.equal(engine.host.dataset.clearedCount,'0');assert.deepEqual(ended,saved);
 const restored=fixture();restored.configureRound(ended);assert.equal(restored.ringTrail.mesh.count,0,'reload must not resurrect closed-round rings');
 engine.ringTrail.dispose();restored.ringTrail.dispose();
});
test('another throw in the same active round retains all earlier rings; a new round starts clean',()=>{
 const engine=fixture(),active=round();engine.configureRound(active);
 engine.configureRound({...active,throws:3,landedRings:[...active.landedRings,landing(2)]});assert.equal(engine.ringTrail.mesh.count,3);
 engine.configureRound({...active,id:'next-paid-round',throws:0,landedRings:[],cleared:[],vendorHits:0});assert.equal(engine.ringTrail.mesh.count,0);assert.equal(engine.crown.children.length,0);assert.equal(engine.productGroups.get('prize').visible,true);
 engine.ringTrail.dispose();
});
