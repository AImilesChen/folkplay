import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gameLayout,blocksGameInput,mobileTouchDevice} from '../.compiled/game/device-layout.js';

test('phone pointer fallback does not reclassify desktop touch laptops',()=>{
 assert.equal(mobileTouchDevice(false,5,'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'),true);
 assert.equal(mobileTouchDevice(false,5,'Mozilla/5.0 (Linux; Android 15)'),true);
 assert.equal(mobileTouchDevice(false,10,'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'),false);
 assert.equal(mobileTouchDevice(false,0,'Mozilla/5.0 (iPhone)'),false);
 assert.equal(mobileTouchDevice(true,5,'Mozilla/5.0'),true);
});

test('touch phones rotate between guidance and landscape play without treating a narrow desktop as a phone',()=>{
 assert.equal(gameLayout(390,844,true),'mobile-portrait');
 assert.equal(gameLayout(844,390,true),'mobile-landscape');
 assert.equal(gameLayout(600,870,false),'desktop-narrow');
 assert.equal(gameLayout(1440,900,false),'desktop');
 assert.equal(gameLayout(768,1024,true),'mobile-portrait');
 assert.equal(gameLayout(1024,768,true),'mobile-landscape');
});

test('portrait and an open touch menu block throws; desktop menus do not pause accepted desktop gameplay',()=>{
 assert.equal(blocksGameInput('mobile-portrait',true),true);
 assert.equal(blocksGameInput('mobile-landscape',false),true);
 assert.equal(blocksGameInput('mobile-landscape',true),false);
 assert.equal(blocksGameInput('desktop',false),false);
 assert.equal(blocksGameInput('desktop-narrow',false),false);
});
