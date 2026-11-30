import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FlightCheckpoints} from '../.compiled/game/flight-checkpoints.js';
import {SimulationCache} from '../.compiled/game/simulation-cache.js';
import {initPhysics,decodeMeshes,TossSimulation} from '../.compiled/game/physics.js';
import {SpecialSimulation} from '../.compiled/game/special-simulation.js';
import {boothTargets} from '../.compiled/game/booth-layout.js';
import {ProgressStore} from '../.compiled/store.js';
import {newProgress,applyCommand} from '../.compiled/model.js';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('slow checkpoints do not block steps; saves coalesce and settlement waits for the last save',async()=>{
 const calls=[],releases=[];let concurrent=0,maxConcurrent=0,failed=0;
 const queue=new FlightCheckpoints(step=>{calls.push(step);maxConcurrent=Math.max(maxConcurrent,++concurrent);return new Promise(resolve=>releases.push(()=>{concurrent--;resolve();}));},()=>failed++);
 queue.request(60);await turn();
 let simulated=60;for(;simulated<360;simulated++)if(simulated%60===0)queue.request(simulated);
 queue.request(360);assert.equal(simulated,360);assert.deepEqual(calls,[60]);
 let finished=false;const done=queue.finish().then(()=>{finished=true;});await turn();assert.equal(finished,false);
 releases.shift()();await turn();assert.deepEqual(calls,[60,360]);assert.equal(finished,false);
 releases.shift()();await done;assert.equal(maxConcurrent,1);assert.equal(failed,0);
});
test('a failed save rejects completion once, drops queued saves and permits no late settlement',async()=>{
 const calls=[];let rejectSave,failures=0;const failure=new Error('offline');
 const queue=new FlightCheckpoints(step=>{calls.push(step);return new Promise((_,reject)=>{rejectSave=reject;});},()=>failures++);
 queue.request(60);await turn();queue.request(240);const done=queue.finish();rejectSave(failure);
 await assert.rejects(done,/offline/);queue.request(300);await turn();assert.deepEqual(calls,[60]);assert.equal(failures,1);
});
test('cancelling a view does not send the coalesced checkpoint for its next flight',async()=>{
 const calls=[];let release;const queue=new FlightCheckpoints(step=>{calls.push(step);return new Promise(resolve=>{release=resolve;});},()=>{});
 queue.request(60);await turn();queue.request(120);queue.cancel();release();await assert.rejects(queue.finish(),/Original throw/);assert.deepEqual(calls,[60]);
});
test('cancelling before the save starts sends no obsolete request',async()=>{
 let calls=0;const queue=new FlightCheckpoints(async()=>{calls++;},()=>{});queue.request(60);queue.cancel();await assert.rejects(queue.finish(),/Original throw/);assert.equal(calls,0);
});
test('unknown cloud save reconciles and resumes the same shot with one charge and one score',async()=>{
 const now=Date.now();let server=newProgress(now),seq=0,raw=null;
 for(const command of [{type:'age',value:'accepted'},{type:'exchange',pack:'rings-20'},{type:'start',mode:'classic'},{type:'throw',shot:'slow-shot',input:{x:0,power:.2}}])server=applyCommand(server,command,'setup-'+seq++,now);
 const charged=server.round.ringsLeft;
 const store=new ProgressStore({read:()=>raw,write:value=>{raw=value;}},now);let loseResponse=true;
 store.attachRemote({read:async()=>structuredClone(server),commit:async(cmd,id,revision)=>{assert.equal(revision,server.revision);server=applyCommand(server,cmd,id,now);if(loseResponse){loseResponse=false;throw new Error('response lost');}return structuredClone(server);}},structuredClone(server));
 const queue=new FlightCheckpoints(step=>store.commit({type:'checkpoint',shot:'slow-shot',step},'cp-'+step).then(()=>{}),()=>{});
 queue.request(60);await assert.rejects(queue.finish(),/unknown/);assert.equal(store.status,'unknown');await store.queryRemote();
 assert.equal(store.state.round.pendingThrow.step,60);assert.equal(store.state.round.ringsLeft,charged);
 const resumed=new FlightCheckpoints(step=>store.commit({type:'checkpoint',shot:'slow-shot',step},'cp-'+step).then(()=>{}),()=>{});
 resumed.request(180);await resumed.finish();
 const settle={type:'settle',shot:'slow-shot',product:null,points:0};await store.commit(settle,'settle-once');const revision=server.revision;await store.commit(settle,'settle-once');
 assert.equal(server.revision,revision);assert.equal(server.round.ringsLeft,charged);assert.equal(server.round.pendingShot,null);
});
test('bounded cached worlds match fresh worlds across refreshed booths, vendor routes, scales and all special modes',async()=>{
 await initPhysics();const manifest=JSON.parse(await readFile('public/assets/game/lineup-v11/manifest.json','utf8')),bytes=await readFile('public/assets/game/lineup-v11/collision.bin');
 const meshes=decodeMeshes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),manifest.targets),cache=new SimulationCache();
 const finish=sim=>{try{let result;while(!(result=sim.step())){}return result;}finally{sim.dispose();}};
 for(const seed of [0,125])for(let i=0;i<4;i++){
  const input={x:(i-1)*.15,power:i*.12,experience:2,catchRule:3,vendorMotion:{from:i*.06,to:-.18,route:[{x:i*.06,z:.12},{x:-.18,z:-.1}]}};
  assert.deepEqual(finish(cache.create(boothTargets(manifest.targets,seed),meshes,input)),finish(new TossSimulation(boothTargets(manifest.targets,seed),meshes,input)),`classic seed ${seed} input ${i}`);
 }
 for(const [mode,scale,pattern] of [['clear',1,2],['clear',1,2],['magic',1.8,2],['magic',1.8,2],['shower',1,1],['shower',1,2],['shower',1,3]]){
  const input={x:-.1,power:.12,ringScale:scale,showerPattern:pattern,experience:2,catchRule:3,vendorMotion:{from:.2,to:-.2}};
  const targets=boothTargets(manifest.targets,75).filter(t=>mode!=='clear'||t.id!==manifest.targets[0].id);
  assert.deepEqual(finish(new SpecialSimulation(targets,meshes,input,mode==='shower',mode==='magic',boothTargets(manifest.targets,75),cache)),finish(new SpecialSimulation(targets,meshes,input,mode==='shower',mode==='magic',boothTargets(manifest.targets,75))),mode+' pattern '+pattern);
 }
 cache.clear();
});
