import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {RingTrail,RING_COLORS,ringColor} from '../.compiled/game/ring-trail.js';
import {newProgress,applyCommand} from '../.compiled/model.js';
import {ProgressStore} from '../.compiled/store.js';
const landing=i=>({position:{x:(i%10)*.1,y:.02,z:(Math.floor(i/10)%10)*.1},rotation:{x:0,y:0,z:0,w:1}});
test('landed shower rings accumulate across all thirty batches and restore without another ring charge',()=>{
 let seq=0,s=newProgress(100000);const apply=c=>{s=applyCommand(s,c,'operation-'+(++seq),100000);};
 apply({type:'age',value:'accepted'});apply({type:'start',mode:'shower'});
 let first;
 for(let batch=0;batch<30;batch++){
  const shot='shot-'+batch;apply({type:'throw',shot});assert.equal(s.round.pendingThrow.showerPattern,3);
  if(batch===1)assert.deepEqual(s.round.landedRings,first,'starting another throw preserves the first ten poses');
  const cmd={type:'settle',shot,product:null,points:0,outcomes:Array.from({length:10},()=>({catches:[]})),landings:Array.from({length:10},(_,i)=>landing(batch*10+i))};
  apply(cmd);assert.equal(s.round.landedRings.length,(batch+1)*10);
  if(batch===0)first=structuredClone(s.round.landedRings);
 }
 assert.equal(s.round.status,'complete');assert.equal(s.round.landedRings.length,300);
 const saved=JSON.stringify(s),store=new ProgressStore({read:()=>saved,write:()=>{}},100001);
 assert.equal(store.status,'ready');assert.deepEqual(store.state.round.landedRings,s.round.landedRings);assert.equal(store.state.coins,0);
});
test('retained rings keep exact poses, use several colors and require one instanced mesh',()=>{
 const trail=new RingTrail(),first=Array.from({length:10},(_,i)=>landing(i));
 trail.sync('round-1',first);const initial=new T.Matrix4();trail.mesh.getMatrixAt(0,initial);
 trail.sync('round-1',[...first,...Array.from({length:10},(_,i)=>landing(i+10))]);
 const next=new T.Matrix4();trail.mesh.getMatrixAt(0,next);assert.deepEqual(next.elements,initial.elements);
 assert.equal(trail.mesh.count,20);assert.equal(trail.mesh.isInstancedMesh,true);
 const colors=new Set();for(let i=0;i<20;i++){const color=new T.Color();trail.mesh.getColorAt(i,color);colors.add(color.getHex());assert.equal(color.getHex(),ringColor(i));}
 assert.equal(colors.size,RING_COLORS.length);
 trail.sync('round-1',Array.from({length:300},(_,i)=>landing(i)));assert.equal(trail.mesh.count,300);
 trail.sync('round-2',[]);assert.equal(trail.mesh.count,0);trail.dispose();
});
