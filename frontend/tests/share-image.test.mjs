import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageShareData,canShareImage} from '../.compiled/share-image.js';
import {ThreeRapierEngine} from '../.compiled/game/three-engine.js';

test('native sharing carries the actual PNG file along with the public game link',()=>{
 const file=new File(['png-content'],'folkplay-taoquan.png',{type:'image/png'}),data=imageShareData(file);
 assert.equal(data.files.length,1);assert.equal(data.files[0],file);assert.equal(data.url,'https://folkplay.org/');assert.equal(data.files[0].type,'image/png');
 let inspected;
 assert.equal(canShareImage(file,{share(){},canShare(data){inspected=data;return true;}}),true);
 assert.deepEqual(inspected,{files:[file]});
});

test('link-only support and blocked native file sharing use the image download fallback',()=>{
 const file=new File(['png-content'],'game.png',{type:'image/png'});
 assert.equal(canShareImage(file,{share(){},canShare(){return false;}}),false);
 assert.equal(canShareImage(file,{share(){},canShare(){throw new Error('Permissions policy');}}),false);
 assert.equal(canShareImage(file,{}),false);
});

test('an unready game rejects screenshot capture instead of exporting a blank loading screen',()=>{
 const engine=new ThreeRapierEngine();assert.throws(()=>engine.captureFrame(),/finish loading/);
});
