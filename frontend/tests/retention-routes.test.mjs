import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {RingTrail} from '../.compiled/game/ring-trail.js';
import {walkRoute,walkPose} from '../.compiled/game/vendor-path.js';
import {validExperience,vendorDepth,vendorOffset} from '../.compiled/game/play-space.js';
import {SpecialSimulation} from '../.compiled/game/special-simulation.js';
import {initPhysics,decodeMeshes} from '../.compiled/game/physics.js';
const time=100000;let seq=0;const apply=(s,c)=>applyCommand(s,c,'retain-'+(++seq),time);
const pose=(scale=1)=>({position:{x:.1,y:.03,z:1.8},rotation:{x:0,y:0,z:0,w:1},scale});
for(const mode of ['magic','clear','classic'])test(mode+' keeps successive settled rings and their size through reload',()=>{
 let s=newProgress(time);s=apply(s,{type:'age',value:'accepted'});s.inventory=20;s=apply(s,{type:'start',mode});
 for(let i=0;i<3;i++){const shot='throw-'+i;s=apply(s,{type:'throw',shot,input:{x:0,power:.1,...(mode==='magic'?{ringScale:i+1}:{})}});assert.equal(s.round.landedRings?.length??0,i);s=apply(s,{type:'settle',shot,product:null,points:0,...(['magic','clear'].includes(mode)?{outcomes:[{catches:[]}]}:{}),landings:[pose(mode==='magic'?i+1:1)]});}
 const restored=JSON.parse(JSON.stringify(s));assert(validProgress(restored));assert.equal(restored.round.landedRings.length,3);const trail=new RingTrail();trail.sync(restored.round.id,restored.round.landedRings);assert.equal(trail.mesh.count,3);assert.equal(trail.mesh.geometry.getAttribute('ringShape').getX(2),mode==='magic'?3:1);trail.dispose();
});
test('a long paid round grows the history without losing the first ring',()=>{const trail=new RingTrail(),rows=Array.from({length:650},()=>pose(3));trail.sync('long',rows);assert.equal(trail.mesh.count,650);const matrix=new T.Matrix4();trail.mesh.getMatrixAt(0,matrix);assert(Math.abs(matrix.elements[12]-.1)<1e-6);trail.dispose();});
test('planned walks reach multiple depth zones and keep feet clear of all forty stools',async()=>{const m=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8'));for(let goal=0;goal<12;goal++){const route=walkRoute({x:0,z:0},()=>goal/12+.001);for(let t=0;t<35;t+=.05){const p=walkPose(route,t);for(const target of m.targets.filter(t=>t.kind!=='vendor'))assert(!(Math.abs(p.x-target.x)<.19&&Math.abs(p.z-.84-target.z)<.19),target.id+' blocks feet');}}});
test('two-dimensional motion replays with the same head collider and unchanged product colliders',async()=>{await initPhysics();const m=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8')),b=await readFile('public/assets/game/lineup-v11/collision.bin'),meshes=decodeMeshes(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),m.targets),route=walkRoute({x:0,z:0},()=>.51),input={x:.2,power:.3,experience:2,vendorMotion:{from:0,to:route.at(-1).x,route}};assert(validExperience(input));const a=new SpecialSimulation(m.targets,meshes,input,true),bSim=new SpecialSimulation(m.targets,meshes,input,true);for(let i=0;i<240;i++)a.step();bSim.replay(240);const head=a.rings[0].targets.find(t=>t.kind==='vendor'),base=m.targets.find(t=>t.kind==='vendor');assert(Math.abs(head.z-base.z-vendorDepth(input,240))<1e-6);assert(Math.abs(head.x-base.x-vendorOffset(input,240))<1e-6);assert.deepEqual(a.body.translation(),bSim.body.translation());const fixed=[];a.rings[0].world.forEachCollider(c=>{if(!c.parent())fixed.push(c.translation());});for(const t of m.targets.filter(t=>t.kind!=='vendor'))assert(fixed.some(p=>Math.abs(p.x-t.x)<1e-5&&Math.abs(p.z-t.z)<1e-5),t.id+' moved');a.dispose();bSim.dispose();});
