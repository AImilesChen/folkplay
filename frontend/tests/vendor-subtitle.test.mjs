import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subtitlePlacement,VendorSubtitle} from '../.compiled/game/vendor-subtitle.js';
const overlaps=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;

test('captions follow the head in screen pixels and stay above the speaker in open space',()=>{
 const first=subtitlePlacement({x:500,y:240,bodyHeight:180},{width:280,height:60},{width:1000,height:700});
 const moved=subtitlePlacement({x:640,y:240,bodyHeight:180},{width:280,height:60},{width:1000,height:700});
 assert.equal(first.side,'bottom');assert(first.y+first.height<240);assert.equal(moved.x-first.x,140);assert.equal(moved.width,first.width);assert.equal(first.tailX,140);
});
test('desktop edges and narrow phone surfaces keep the complete caption inside the viewport',()=>{
 for(const view of [{width:390,height:844},{width:844,height:390},{width:1920,height:900}])for(const x of [4,view.width/2,view.width-4]){
  const box=subtitlePlacement({x,y:100,bodyHeight:140},{width:260,height:68},view);
  assert(box.x>=10&&box.y>=10);assert(box.x+box.width<=view.width-10);assert(box.y+box.height<=view.height-10);assert(box.tailX>=18&&box.tailX<=box.width-18);
 }
});
test('a HUD or task panel can move a caption to the side without covering the speaker',()=>{
 const obstacle={x:350,y:60,width:300,height:110};
 const box=subtitlePlacement({x:500,y:180,bodyHeight:180},{width:240,height:60},{width:1000,height:600},[obstacle]);
 assert(!overlaps(box,obstacle));assert(['left','right'].includes(box.side));
});
test('following animation reuses measured sizes and skips all layout work while subtitles are hidden',t=>{
 const previous={ResizeObserver:globalThis.ResizeObserver,MutationObserver:globalThis.MutationObserver};const observers=[];let reads=0;
 class Observer{constructor(callback){this.callback=callback;observers.push(this);}observe(){}disconnect(){this.disconnected=true;}}
 globalThis.ResizeObserver=globalThis.MutationObserver=Observer;t.after(()=>Object.assign(globalThis,previous));
 const element={hidden:false,textContent:'Come on over.',dataset:{positioned:'false'},style:{setProperty(){}},get offsetWidth(){reads++;return 240;},get offsetHeight(){reads++;return 60;}};
 const stage={clientWidth:1000,clientHeight:700,querySelector(){return element;},closest(){return {querySelectorAll(){return [];}};},getBoundingClientRect(){reads++;return {left:0,top:0};}};
 const caption=new VendorSubtitle({parentElement:stage});caption.update({x:0,y:.2,z:0},-.4,0);const firstReads=reads,initial=element.style.transform;
 for(let i=1;i<30;i++)caption.update({x:i/100,y:.2,z:0},-.4,i*8);
 assert.equal(reads,firstReads);assert.notEqual(element.style.transform,initial);assert.equal(element.dataset.positioned,'true');
 element.hidden=true;caption.update({x:0,y:0,z:0},-.4,600);assert.equal(reads,firstReads);
 element.hidden=false;observers[1].callback();caption.update({x:0,y:0,z:0},-.4,601);assert(reads>firstReads);
 caption.dispose();assert(observers.every(o=>o.disconnected));assert.equal(element.dataset.positioned,'false');
});
