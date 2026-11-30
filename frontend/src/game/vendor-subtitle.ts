export interface ScreenRect {x:number;y:number;width:number;height:number}
export interface SubtitleAnchor {x:number;y:number;bodyHeight?:number}
export type TailSide='top'|'bottom'|'left'|'right';
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const overlap=(a:ScreenRect,b:ScreenRect)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));

/** Screen pixels stay readable at every camera distance; only the anchor is projected. */
export function subtitlePlacement(anchor:SubtitleAnchor,size:{width:number;height:number},view:{width:number;height:number},obstacles:readonly ScreenRect[]=[]):ScreenRect&{side:TailSide;tailX:number;tailY:number}{
 const {width,height}=size,pad=10,gap=16;
 const body:ScreenRect={x:anchor.x-Math.max(18,(anchor.bodyHeight??100)*.24),y:anchor.y,width:Math.max(36,(anchor.bodyHeight??100)*.48),height:anchor.bodyHeight??100};
 const candidates:{x:number;y:number;side:TailSide}[]=[
  {x:anchor.x-width/2,y:anchor.y-height-gap,side:'bottom'},
  {x:anchor.x-width+28,y:anchor.y-height-gap,side:'bottom'},
  {x:anchor.x-28,y:anchor.y-height-gap,side:'bottom'},
  {x:anchor.x+body.width/2+gap,y:anchor.y-height/2,side:'left'},
  {x:anchor.x-body.width/2-gap-width,y:anchor.y-height/2,side:'right'},
  {x:anchor.x+body.width/2+gap,y:anchor.y,side:'left'},
  {x:anchor.x-body.width/2-gap-width,y:anchor.y,side:'right'}
 ];
 let best=candidates[0]!,bestScore=Infinity;
 for(const [index,candidate] of candidates.entries()){
  const box={...candidate,x:clamp(candidate.x,pad,Math.max(pad,view.width-width-pad)),y:clamp(candidate.y,pad,Math.max(pad,view.height-height-pad)),width,height};
  const distance=Math.hypot(box.x+width/2-anchor.x,box.y+height/2-anchor.y);
  const score=obstacles.reduce((sum,obstacle)=>sum+overlap(box,obstacle),0)*40+overlap(box,body)*4+distance+index*.1;
  if(score<bestScore){best=box;bestScore=score;}
 }
 return {...best,width,height,tailX:clamp(anchor.x-best.x,18,Math.max(18,width-18)),tailY:clamp(anchor.y-best.y,14,Math.max(14,height-14))};
}

/** Driven by the renderer's existing frame loop. No independent animation loop or frame-time DOM reads. */
export class VendorSubtitle {
 private element:HTMLElement|null;
 private stage:HTMLElement;
 private resize:ResizeObserver;
 private mutation:MutationObserver;
 private dirty=true;private nextMeasure=0;
 private width=0;private height=0;private bubbleWidth=0;private bubbleHeight=0;
 private obstacles:ScreenRect[]=[];
 private previous='';private positioned=false;
 constructor(host:HTMLElement){
  this.stage=host.parentElement??host;this.element=this.stage.querySelector<HTMLElement>('#event-subtitle');
  this.resize=new ResizeObserver(()=>{this.dirty=true;});this.resize.observe(this.stage);if(this.element)this.resize.observe(this.element);
  this.mutation=new MutationObserver(()=>{this.dirty=true;});if(this.element)this.mutation.observe(this.element,{attributes:true,attributeFilter:['hidden'],childList:true,characterData:true,subtree:true});
 }
 get visible():boolean{return !!this.element&&!this.element.hidden&&!!this.element.textContent;}
 unanchor():void{if(this.element&&this.positioned)this.element.dataset.positioned='false';this.positioned=false;this.previous='';this.dirty=true;}
 update(head:{x:number;y:number;z:number},feetY:number,now:number):void{
  if(!this.visible||!this.element)return;
  if(!Number.isFinite(head.x+head.y+head.z)||head.z< -1||head.z>1){this.unanchor();return;}
  if(this.dirty||now>=this.nextMeasure){
   this.width=this.stage.clientWidth;this.height=this.stage.clientHeight;
   this.bubbleWidth=this.element.offsetWidth;this.bubbleHeight=this.element.offsetHeight;
   const stageBox=this.stage.getBoundingClientRect(),shell=this.stage.closest('.game-shell');
   this.obstacles=[];
   for(const control of shell?.querySelectorAll<HTMLElement>('.market-hud,.stall-menu-content,.task-panel,.special-controls')??[]){
    const box=control.getBoundingClientRect();if(box.width&&box.height)this.obstacles.push({x:box.left-stageBox.left-6,y:box.top-stageBox.top-6,width:box.width+12,height:box.height+12});
   }
   this.dirty=false;this.nextMeasure=now+300;
  }
  if(!this.width||!this.height||!this.bubbleWidth||!this.bubbleHeight)return;
  const anchor={x:(head.x+1)*this.width/2,y:(1-head.y)*this.height/2,bodyHeight:Math.abs(feetY-head.y)*this.height/2};
  const box=subtitlePlacement(anchor,{width:this.bubbleWidth,height:this.bubbleHeight},{width:this.width,height:this.height},this.obstacles);
  const rounded=(n:number)=>Math.round(n*2)/2;
  const signature=[rounded(box.x),rounded(box.y),box.side,rounded(box.tailX),rounded(box.tailY)].join(',');
  if(signature!==this.previous){
   this.element.style.transform=`translate3d(${rounded(box.x)}px,${rounded(box.y)}px,0)`;
   this.element.style.setProperty('--bubble-tail-x',`${rounded(box.tailX)}px`);this.element.style.setProperty('--bubble-tail-y',`${rounded(box.tailY)}px`);
   this.element.dataset.tail=box.side;this.previous=signature;
  }
  if(!this.positioned){this.element.dataset.positioned='true';this.positioned=true;}
 }
 dispose():void{this.resize.disconnect();this.mutation.disconnect();this.unanchor();this.element=null;}
}
