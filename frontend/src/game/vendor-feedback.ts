import type {Settings} from '../model.js';
import LINES from '../runtime-voice-lines.js';
import {mouthFrame} from './vendor-performance.js';
export type VendorEvent=keyof typeof LINES;
/** Original colloquial dialogue, local character voice files; no runtime TTS requests. */
export class VendorFeedback {
 private shot='';private shotCaught=false;
 beginShot(shot:string):void{if(shot===this.shot)return;this.dismiss();this.shot=shot;this.shotCaught=false;}
 playForShot(shot:string,event:VendorEvent):void{if(shot!==this.shot)return;const hit=['catch','head','repeat-head','crown','new-collection','rare-catch'].includes(event);if(event.startsWith('miss')&&this.shotCaught)return;if(hit)this.shotCaught=true;this.play(event);}
 private cache=new Map<string,HTMLAudioElement>();
 warm():void{if(!this.settings().sound)return;for(const event of ['catch','head','rare-catch'] as VendorEvent[])for(let i=0;i<LINES[event].length;i++){const url=`/assets/audio/voice-v4/${event}-${i+1}.wav`;if(!this.cache.has(url)){const clip=new Audio(url);clip.preload='auto';clip.load?.();this.cache.set(url,clip);}}}
 private audio:HTMLAudioElement|null=null;private timer=0;private lastSpoken=0;private lastWelcome=0;private priority=0;private turns:Partial<Record<VendorEvent,number>>={};
 constructor(private settings:()=>Settings,private onSpeaking:(active:boolean, readMouth?:()=>number)=>void=()=>{}){}
 play(event:VendorEvent,extra=''):void {
  this.speak(event,extra,this.settings(),false);
 }
 preview(settings:Settings):void{this.speak('welcome','',settings,true);}
 private speak(event:VendorEvent,extra:string,s:Settings,preview:boolean):void {
  if(document.hidden)return;
  const now=Date.now();if(!preview&&event==='welcome'&&now-this.lastWelcome<45000)return;
  const priority=event==='head'||event==='repeat-head'||event==='crown'?3:event==='catch'||event==='new-collection'||event==='rare-catch'?2:event==='throw'?0:1;
  if(!preview){
   if(event==='throw'&&now-this.lastSpoken<15000)return;
   if(s.sound&&this.audio&&!this.audio.ended&&priority<=this.priority)return;
   if(priority<2&&now-this.lastSpoken<5000)return;
  }
  if(event==='welcome')this.lastWelcome=now;
  const options=LINES[event],index=(this.turns[event]??0)%options.length,line=options[index]!;this.turns[event]=(this.turns[event]??0)+1;
  const subtitle=document.getElementById('event-subtitle');if(subtitle){subtitle.textContent=line[1]+(extra?' '+extra:'');subtitle.hidden=!s.subtitles;clearTimeout(this.timer);this.timer=window.setTimeout(()=>{subtitle.hidden=true;},4000);}
  this.lastSpoken=now;
  if(!s.sound||s.volume===0){this.stopAudio();return;}
  this.stopAudio();this.priority=priority;
  const url=`/assets/audio/voice-v4/${event}-${index+1}.wav`,clip=this.cache.get(url)??new Audio(url);this.audio=clip;clip.currentTime=0;clip.volume=s.volume/100;clip.preload='auto';
  clip.onloadedmetadata=()=>{if(subtitle&&Number.isFinite(clip.duration)){clearTimeout(this.timer);this.timer=window.setTimeout(()=>{subtitle.hidden=true;},Math.min(10000,clip.duration*1000+400));}};
  const release=()=>{if(this.audio===clip){this.audio=null;this.onSpeaking(false);}};
  clip.onplaying=()=>{
   if(this.audio===clip)this.onSpeaking(true,()=>mouthFrame(clip,`${event}-${index+1}`));
  };
  clip.onended=release;
  clip.onerror=release;
  void clip.play().catch(release);
 }
 configure():void{const settings=this.settings();if(this.audio){this.audio.volume=settings.volume/100;if(!settings.sound||settings.volume===0)this.stopAudio();}if(!settings.subtitles){const el=document.getElementById('event-subtitle');if(el)el.hidden=true;}}
 stopAudio():void{if(this.audio){this.audio.onplaying=null;this.audio.onended=null;this.audio.onerror=null;this.audio.onloadedmetadata=null;this.audio.pause();}this.audio=null;this.onSpeaking(false);}
 dismiss():void{clearTimeout(this.timer);this.stopAudio();const el=document.getElementById('event-subtitle');if(el)el.hidden=true;}
 dispose():void{this.dismiss();}
}
