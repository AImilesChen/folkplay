import {mouthFrame, PERFORMANCE_ATLAS, performanceCell, walkFrame, WALK_FRAME_COUNT, WALK_LIMIT, WALK_SPEED} from './game/vendor-performance.js';

const canvas=document.querySelector<HTMLCanvasElement>('#vendor-motion')!;
const drawing=canvas.getContext('2d')!;
const status=document.getElementById('motion-status')!;
const toggle=document.querySelector<HTMLButtonElement>('#motion-toggle')!;
const line=document.querySelector<HTMLSelectElement>('#voice-line')!;
const clip=document.querySelector<HTMLAudioElement>('#voice-sample')!;
const greeting=new Image();
greeting.src='/assets/game/vendor-sprite-v1/greeting.webp';
const performance=new Image();
performance.src=PERFORMANCE_ATLAS;
let mode:'walk'|'greet'|'speak'='walk';
let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let elapsed=0,previous=0;
let playingLine='';

function playVoice():void{
 mode='speak';
 playing=true;
 playingLine=line.value;
 const url=new URL(`/assets/audio/voice-v4/${playingLine}.wav`,location.href).href;
 if(clip.src!==url)clip.src=url;
 else clip.currentTime=0;
 void clip.play().catch(()=>{
  playing=false;
  status.textContent='语音无法播放，请重试。';
 });
}

function playMotion(next:'walk'|'greet'):void{
 clip.pause();
 mode=next;
 elapsed=0;
 playing=true;
}

toggle.addEventListener('click',()=>{
 if(mode==='speak'){
  if(clip.paused){
   if(clip.ended||!clip.src)playVoice();
   else void clip.play().catch(()=>{status.textContent='语音无法播放，请重试。';});
  }else clip.pause();
 }else playing=!playing;
});
document.getElementById('motion-replay')!.addEventListener('click',()=>{
 if(mode==='speak')playVoice();
 else playMotion(mode);
});
document.getElementById('motion-walk')!.addEventListener('click',()=>playMotion('walk'));
document.getElementById('motion-greet')!.addEventListener('click',()=>playMotion('greet'));
document.getElementById('motion-speak')!.addEventListener('click',playVoice);
document.addEventListener('visibilitychange',()=>{previous=0;if(document.hidden)clip.pause();});

function tick(now:number):void{
 if(playing&&!document.hidden&&previous)elapsed+=Math.min((now-previous)/1000,.1);
 previous=now;
 let frame=0,offset=0,direction=1,atlas=greeting;
 if(mode==='speak'){
  atlas=performance;
  frame=WALK_FRAME_COUNT+mouthFrame(clip,playingLine);
 }else if(mode==='greet'){
  const phase=elapsed%3;
  frame=phase<1.2?Math.min(11,Math.floor(phase*10)):0;
 }else{
  const legDuration=2*WALK_LIMIT/WALK_SPEED;
  const lap=elapsed%(2*legDuration+.8);
  const outbound=lap<legDuration;
  const moving=outbound||(lap>=legDuration+.4&&lap<2*legDuration+.4);
  const distance=Math.min(2*WALK_LIMIT,WALK_SPEED*(outbound?lap:Math.max(0,lap-legDuration-.4)));
  offset=(outbound?-WALK_LIMIT+distance:WALK_LIMIT-distance)*250;
  if(moving){
   atlas=performance;
   frame=walkFrame(distance);
   direction=outbound?1:-1;
  }
 }
 const {column,row}=performanceCell(frame);
 if(atlas.complete&&atlas.naturalWidth){
  drawing.clearRect(0,0,canvas.width,canvas.height);
  drawing.save();
  drawing.translate(canvas.width/2+offset,0);
  drawing.scale(direction,1);
  drawing.drawImage(atlas,column*256,row*384,256,384,-128,0,256,384);
  drawing.restore();
 }
 canvas.dataset.mode=mode;
 canvas.dataset.frame=String(frame);
 canvas.dataset.offset=offset.toFixed(1);
 const running=mode==='speak'?(!clip.paused&&!clip.ended):playing;
 const label=running?'暂停动作':'播放动作';
 if(toggle.textContent!==label)toggle.textContent=label;
 const description=`${mode==='walk'?'往返走动':mode==='greet'?'抬手招呼':'随配音切换口型'} · ${running?'播放中':'已暂停'}`;
 if(status.textContent!==description&&!clip.error)status.textContent=description;
 requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
