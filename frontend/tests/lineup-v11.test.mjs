import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initPhysics,decodeMeshes,TossSimulation} from '../.compiled/game/physics.js';
import {newProgress,applyCommand,validProgress} from '../.compiled/model.js';
import {renderPage} from '../.compiled/components.js';

const base='public/assets/game/lineup-v11/';
const manifest=JSON.parse(await readFile(base+'manifest.json'));
const bin=await readFile(base+'collision.bin');
const {found}=JSON.parse(await readFile('evidence/calibrated-lineup-v11.json'));
const meshes=decodeMeshes(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),manifest.targets);
await initPhysics();

test('all forty repositioned prizes and the stallholder remain reachable from the same launch point',()=>{
 assert.equal(manifest.targets.length,41);
 for(const target of manifest.targets){
  const calibration=found[target.id];
  assert.ok(calibration,`Missing calibrated input for ${target.id}`);
  const simulation=new TossSimulation(manifest.targets,meshes,calibration.input);
  try{
   let result;
   while(!result)result=simulation.step();
   assert.equal(result.instance??result.target,target.id);
   assert.equal(result.reason,'catch');
   assert.equal(result.points,target.points);
  }finally{
   simulation.dispose();
  }
 }
});

test('both exchange tickets stay available during a round while older physics is preserved',()=>{
 const time=100000;
 let state=newProgress(time);
 let page=renderPage('/__dev/game/v11/',state);
 assert.match(page,/data-action="quick-pack:rings-20"/);
 assert.match(page,/data-action="quick-pack:rings-100"/);
 assert.match(page,/data-action="special:clear"/);
 assert.match(page,/data-action="toggle-menu" aria-expanded="true"/);
 state=applyCommand(state,{type:'age',value:'accepted'},'age',time);
 state=applyCommand(state,{type:'exchange',pack:'rings-100'},'pack',time);
 state=applyCommand(state,{type:'start',mode:'classic'},'round',time);
 assert.equal(state.inventory,80);
 assert.equal(state.coins,40);
 assert.equal(state.round.physicsVersion,'rapier-0.21-v11');
 state.round.physicsVersion='rapier-0.21-v10';
 state=applyCommand(state,{type:'throw',shot:'saved'},'throw',time);
 assert.equal(state.round.pendingThrow.physicsVersion,'rapier-0.21-v10');
 assert(validProgress(state));
 page=renderPage('/__dev/game/v11/',state);
 assert.doesNotMatch(page,/data-action="classic-intro"/);
 assert.match(page,/aria-label="Pause game"/);
 assert.match(page,/id="throw-power"/);
 assert.match(page,/data-action="quick-pack:rings-20"/);
 assert.match(page,/data-action="quick-pack:rings-100"/);
 assert.match(page,/data-stat="inventory">80</);
});
