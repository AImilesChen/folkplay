import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {VendorFeedback} from '../.compiled/game/vendor-feedback.js';
test('all dialogue variants resolve to finite, audible PCM wave files',async()=>{
 const lines=JSON.parse(await readFile('vendor-lines.json'));let count=0;
 for(const [event,variants]of Object.entries(lines))for(let i=0;i<variants.length;i++){
  const b=await readFile(`public/assets/audio/voice-v4/${event}-${i+1}.wav`);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');let format,pcm;
  for(let offset=12;offset+8<=b.length;){const type=b.toString('ascii',offset,offset+4),length=b.readUInt32LE(offset+4);assert(offset+8+length<=b.length);if(type==='fmt ')format=b.subarray(offset+8,offset+8+length);if(type==='data')pcm=b.subarray(offset+8,offset+8+length);offset+=8+length+(length%2);}
  assert(format&&pcm);assert.equal(format.readUInt16LE(0),1);assert.equal(format.readUInt16LE(14),16);const duration=pcm.length/format.readUInt32LE(8);assert(duration>.3&&duration<12);let sum=0;for(let n=0;n<pcm.length;n+=2)sum+=(pcm.readInt16LE(n)/32768)**2;assert(Math.sqrt(sum/(pcm.length/2))>.005);count++;
 }
 assert.equal(count,25);
});
test('voice priority, cooldown, subtitles, rotation and mute use the same accepted event',async()=>{
 const originals={document:globalThis.document,window:globalThis.window,Audio:globalThis.Audio,now:Date.now};let now=100000;const el={hidden:true,textContent:''},clips=[];const settings={sound:true,volume:65,subtitles:true,quality:'auto',reduceMotion:false};
 globalThis.document={hidden:false,getElementById:()=>el};globalThis.window={setTimeout:()=>1};Date.now=()=>now;
 globalThis.Audio=class{ended=false;constructor(src){this.src=src;clips.push(this);}play(){return Promise.resolve();}pause(){this.paused=true;}};
 try{
  const speaking=[];const v=new VendorFeedback(()=>settings,active=>speaking.push(active));v.play('catch');assert.equal(clips.length,1);const firstCaption=el.textContent;assert.equal(speaking.at(-1),false);clips[0].onplaying();assert.equal(speaking.at(-1),true);
  v.play('miss');assert.equal(clips.length,1);assert.equal(el.textContent,firstCaption);
  v.play('head');assert.equal(clips.length,2);assert(clips[0].paused);assert.equal(clips[1].volume,.65);
  clips[1].onplaying();clips[1].ended=true;clips[1].onended();assert.equal(speaking.at(-1),false);now+=6000;v.play('catch');assert.equal(clips[2].src,'/assets/audio/voice-v4/catch-2.wav');
  v.configure();settings.sound=false;v.configure();assert(clips[2].paused);now+=6000;v.play('miss');assert.equal(clips.length,3);assert.equal(el.hidden,false);
  settings.subtitles=false;v.configure();assert(el.hidden);settings.sound=true;v.preview(settings);assert.equal(clips.length,4);v.dismiss();assert(clips[3].paused);
  document.hidden=true;v.play('head');assert.equal(clips.length,4);
 }finally{globalThis.document=originals.document;globalThis.window=originals.window;globalThis.Audio=originals.Audio;Date.now=originals.now;}
});
