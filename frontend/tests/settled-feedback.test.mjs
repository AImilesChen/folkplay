import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settledFeedback} from '../.compiled/game/settled-feedback.js';
const before={id:'round',score:5,pendingShot:'shot'},award={kind:'product',total:3},settled={id:'round',score:8,lastShot:'shot',pendingShot:null,lastAward:award};
test('confirmed score delta includes the actual bonus and round total',()=>{assert.deepEqual(settledFeedback(before,settled,'shot'),{points:3,score:8});});
test('predicted catch followed by saved miss never produces +points feedback',()=>{assert.equal(settledFeedback(before,{...settled,score:5,lastAward:{kind:'miss',total:0}},'shot'),null);});
test('pending, rejected, mismatched and stale results cannot produce a catch popup',()=>{
 for(const after of [null,{...settled,pendingShot:'shot'},{...settled,lastShot:'previous'},{...settled,id:'different'},{...settled,score:7},{...settled,score:5,lastAward:{kind:'vendor',total:0}}])assert.equal(settledFeedback(before,after,'shot'),null);
 assert.equal(settledFeedback({...before,pendingShot:null},settled,'shot'),null);
});
test('a miss after a previous hit cannot repeat the previous award',()=>{assert.equal(settledFeedback({...before,pendingShot:'next'},settled,'next'),null);});
