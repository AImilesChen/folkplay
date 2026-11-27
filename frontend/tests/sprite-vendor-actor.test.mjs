import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SpriteVendorActor} from '../.compiled/game/sprite-vendor-actor.js';
import {mouthFrame, WALK_FRAME_COUNT} from '../.compiled/game/vendor-performance.js';
import {MOUTH_TRACKS} from '../.compiled/game/vendor-mouth-tracks.js';

test('authored animation changes frame UVs without moving feet or deforming the face plane',()=>{
 const group=new T.Group(),texture=new T.Texture(),actor=new SpriteVendorActor(group,texture,.86),vertices=Array.from(actor.mesh.geometry.attributes.position.array),at=actor.mesh.position.clone(),scale=actor.mesh.scale.clone(),frames=new Set();
 actor.react(true);for(let i=0;i<18;i++){actor.update(.1,false,false,false);frames.add(actor.pose[0]);assert.deepEqual(Array.from(actor.mesh.geometry.attributes.position.array),vertices);assert(actor.mesh.position.equals(at));assert(actor.mesh.scale.equals(scale));assert.equal(actor.mesh.material.depthWrite,true);assert.equal(actor.mesh.material.depthTest,true);}
 assert.equal(frames.size,12);assert.equal(actor.pose[0],0);assert.equal(actor.mesh.material.toneMapped,false);
 actor.speak(true);actor.update(.4,false,false,false);const before=actor.pose;actor.update(.5,false,false,true);assert.deepEqual(actor.pose,before,'modal pause freezes the current authored frame');
 actor.update(.1,true,false,false);assert.equal(actor.pose[0],0);actor.update(.1,false,true,false);assert.equal(actor.pose[0],0);actor.dispose();
});

function seededRandom(){let seed=29;return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

test('random walks visit front rear and side aisles without deforming the sprite',()=>{
 const group=new T.Group(),atlas=new T.Texture(),actor=new SpriteVendorActor(group,new T.Texture(),.86,atlas,seededRandom());
 const frames=new Set(),stops=new Set(),activities=new Set(),vertices=Array.from(actor.mesh.geometry.attributes.position.array);
 let right=0,left=0,front=0,back=0;
 for(let i=0;i<12000;i++){
  actor.update(.02,false,false,false);
  activities.add(actor.activity);
  if(actor.activity==='idle')stops.add(actor.offsetX.toFixed(3)+':'+actor.offsetZ.toFixed(3));
  right=Math.max(right,actor.offsetX);
  left=Math.min(left,actor.offsetX);
  assert(Math.abs(actor.offsetX)<=2.16);front=Math.max(front,actor.offsetZ);back=Math.min(back,actor.offsetZ);
  assert(actor.offsetZ>=-1.05&&actor.offsetZ<=2.5);
  assert.deepEqual(Array.from(actor.mesh.geometry.attributes.position.array),vertices);
  if(actor.activity==='walk'){
   frames.add(actor.pose[0]);
   assert.equal(actor.mesh.material.map,atlas);
  }
 }
 assert.equal(frames.size,WALK_FRAME_COUNT);
 assert(right>1.8&&left< -1.8);assert(front>2&&back< -.8);
 assert(stops.size>6,'destinations are not limited to three fixed patrol stops');
 assert(activities.has('greet')&&activities.has('walk')&&activities.has('idle'));
 actor.dispose();
});

test('walking freezes for a modal, returns before ring contact, and respects reduced motion',()=>{
 const group=new T.Group(),actor=new SpriteVendorActor(group,new T.Texture(),.86,new T.Texture(),seededRandom());
 for(let i=0;i<6000&&Math.abs(actor.offsetX)<.2;i++)actor.update(.02,false,false,false);
 assert(Math.abs(actor.offsetX)>=.2);
 const offset=actor.offsetX,pose=actor.pose;
 for(let i=0;i<100;i++)actor.update(.02,false,false,true);
 assert.equal(actor.offsetX,offset);assert.deepEqual(actor.pose,pose);
 for(let i=0;i<16;i++)actor.update(.02,false,false,false,true);
 assert.equal(actor.offsetX,offset,'flight alone no longer teleports the vendor to the centre');
 actor.speak(true,()=>3);
 actor.update(.02,true,false,false,true);
 assert.equal(actor.pose[0],WALK_FRAME_COUNT+3,'small mouth changes do not change the collision pose');
 actor.update(.02,false,true,false);
 assert.equal(actor.pose[0],WALK_FRAME_COUNT);
 for(let i=0;i<1000;i++)actor.update(.02,false,true,false);
 assert.equal(actor.offsetX,0);assert.equal(actor.pose[0],WALK_FRAME_COUNT);
 actor.dispose();
});

test('mouth shapes follow the actual media clock, silences and pause state',()=>{
 const track=MOUTH_TRACKS['welcome-1'],clip={currentTime:0,volume:1,paused:false,ended:false,seeking:false,muted:false};
 assert.equal(Object.keys(MOUTH_TRACKS).length,25);
 assert(new Set(track).size>=4);
 for(const pose of ['0','2','3']){
  clip.currentTime=(track.indexOf(pose)+.5)/50;
  assert.equal(mouthFrame(clip,'welcome-1'),Number(pose));
 }
 clip.paused=true;
 assert.equal(mouthFrame(clip,'welcome-1'),0);
 clip.paused=false;
 clip.currentTime=100;
 assert.equal(mouthFrame(clip,'welcome-1'),0);
});
test('continuous throwing follows the saved path and authored reactions do not deform the face',()=>{
 const group=new T.Group(),actor=new SpriteVendorActor(group,new T.Texture(),.86,new T.Texture(),seededRandom(),new T.Texture()),actions=new Set(),vertices=Array.from(actor.mesh.geometry.attributes.position.array);
 for(let i=0;i<300;i++){actor.follow(.3*Math.sin(i/80),.02);actor.update(.02,false,false,false,true);actions.add(actor.activity);}
 assert(Math.abs(actor.offsetX)>.1);assert(actions.has('walk'));
 actor.react(true);for(let i=0;i<65;i++){actor.update(.02,false,false,false,true);actions.add(actor.activity);assert.deepEqual(Array.from(actor.mesh.geometry.attributes.position.array),vertices);}
 assert(actions.has('clap'));actor.react(false);actor.update(.02,false,false,false,true);assert.equal(actor.activity,'hat');actor.dispose();
});
