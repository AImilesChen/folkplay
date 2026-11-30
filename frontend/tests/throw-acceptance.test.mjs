import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ThrowAcceptance} from '../.compiled/game/throw-acceptance.js';
import {FlightCheckpoints} from '../.compiled/game/flight-checkpoints.js';
import {newProgress,applyCommand} from '../.compiled/model.js';
const turn=()=>new Promise(r=>setImmediate(r));
test('flight advances immediately while checkpoint and settlement wait for acceptance',async()=>{
 const acceptance=new ThrowAcceptance(),saved=[];let step=0,settled=false;
 const checkpoints=new FlightCheckpoints(async n=>{await acceptance.require();saved.push(n);},()=>{});
 for(;step<240;step++)if(step&&step%60===0)checkpoints.request(step);
 const finish=(async()=>{await checkpoints.finish();await acceptance.require();settled=true;})();await turn();assert.equal(step,240);assert.deepEqual(saved,[]);assert.equal(settled,false);
 acceptance.confirm(true);await finish;assert.equal(settled,true);assert.deepEqual(saved,[60,180]);
});
test('rejected or unknown throw cannot save a checkpoint or settle its preview',async()=>{
 const acceptance=new ThrowAcceptance();let writes=0;const checkpoints=new FlightCheckpoints(async()=>{await acceptance.require();writes++;},()=>{});checkpoints.request(60);await turn();acceptance.confirm(false);await assert.rejects(checkpoints.finish(),/not confirmed/);assert.equal(writes,0);await assert.rejects(acceptance.require(),/not confirmed/);
});
test('preview normalizes all modes exactly like the resource command, without changing saved wallet or score',()=>{
 const now=Date.now();for(const mode of ['classic','shower','magic','clear']){
  let saved=newProgress(now);for(const [i,cmd] of [{type:'age',value:'accepted'},{type:'exchange',pack:'rings-100'},{type:'start',mode}].entries()){
   if(mode!=='classic'&&cmd.type==='start')saved.coins=500;
   saved=applyCommand(saved,cmd,'setup'+i,now);
  }
  const original=structuredClone(saved),command={type:'throw',shot:'same-shot',input:{x:.1,power:.3,experience:2,catchRule:3,...(mode==='magic'?{ringScale:1.5}:{})}};
  const preview=applyCommand(saved,command,'preview',now),confirmed=applyCommand(saved,command,'accepted',now+1000);
  assert.deepEqual(preview.round.pendingThrow,confirmed.round.pendingThrow);assert.deepEqual(saved,original);assert.equal(preview.round.score,saved.round.score);
 }
});
