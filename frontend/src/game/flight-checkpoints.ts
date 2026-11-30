/** One save in flight, one coalesced successor. Rendering never awaits either. */
export class FlightCheckpoints {
 private latest=0;private saved=0;private pending:Promise<void>|null=null;
 private error:unknown;private stopped=false;
 constructor(private save:(step:number)=>Promise<void>,private failed:(error:unknown)=>void){}
 request(step:number):void{
  if(this.stopped||this.error)return;
  this.latest=Math.max(this.latest,step);this.pump();
 }
 private pump():void{
  if(this.pending||this.stopped||this.error||this.latest<=this.saved)return;
  const step=this.latest;
  this.pending=Promise.resolve().then(()=>{if(!this.stopped)return this.save(step);}).then(()=>{this.saved=step;},error=>{
   this.error=error instanceof Error?error:new Error('Checkpoint save failed');
   if(!this.stopped)this.failed(this.error);
  }).finally(()=>{this.pending=null;this.pump();});
 }
 async finish():Promise<void>{
  while(this.pending)await this.pending;
  if(this.error)throw this.error;
  if(this.stopped)throw new Error('Original throw remains saved');
 }
 cancel():void{this.stopped=true;}
}
