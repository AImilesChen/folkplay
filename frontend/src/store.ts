import { applyCommand, DomainError, newProgress, validProgress } from './model.js';
import type {Command,Progress} from './model.js';
import {scoreBookFor} from './score-book.js';
export interface StoragePort { read():string|null; write(value:string):void }
export const STORAGE_KEY='folkplay.local-prototype.v1';
export const BACKUP_KEY=STORAGE_KEY+'.recovery';
export type SaveStatus='ready'|'pending'|'failed'|'unknown'|'corrupt'|'conflict';
function decodeSavedProgress(raw:string):Progress {
 const parsed=JSON.parse(raw);
 // Retire an old removed mode without erasing the player's wallet or collection.
 if(parsed?.version===1&&['practice','tutorial'].includes(parsed.round?.mode))parsed.round=null;
 if(parsed?.version===1)delete parsed.tutorialDone;
 if(!validProgress(parsed))throw new Error('invalid');
 parsed.scoreBook=scoreBookFor(parsed);
 return parsed;
}
export class ProgressStore {
 state:Progress;status:SaveStatus='ready';message='';pending:{cmd:Command;id:string;time:number}|null=null;
 private tail:Promise<unknown>=Promise.resolve();
 constructor(private port:StoragePort,time=Date.now(),reduceMotion=false,private allowPreviewCredit=false){
  this.state=newProgress(time,reduceMotion);
  try{const raw=port.read();if(raw!==null)this.state=decodeSavedProgress(raw);}
  catch{this.status='corrupt';this.message='Saved progress could not be read. Keep the existing record until you choose a recovery action.';}
 }
 private read():Progress|null {const raw=this.port.read();return raw===null?null:decodeSavedProgress(raw);}
 commit(cmd:Command,id:string,time=Date.now()):Promise<Progress>{
  const run=async()=>{
   if(this.pending)throw new DomainError('pending','Check the original request before starting another action.');
   if(this.status==='corrupt')throw new DomainError('corrupt',this.message);
   let saved:Progress|null;
   try{saved=this.read();}catch{this.status='unknown';throw new DomainError('unknown','The saved record could not be checked. Try reading it again.');}
   if(saved&&saved.revision!==this.state.revision){this.state=saved;this.status='conflict';throw new DomainError('conflict','Progress changed in another tab. It has been reloaded; review it and try again.');}
   const next=applyCommand(this.state,cmd,id,time,this.allowPreviewCredit);if(next===this.state){this.status='ready';return this.state;}
   this.pending={cmd,id,time};this.status='pending';
   try{this.port.write(JSON.stringify(next));const confirmed=this.read();if(!confirmed?.receipts.some(r=>r.id===id))throw new Error('unconfirmed');this.state=confirmed;this.pending=null;this.status='ready';return confirmed;}
   catch{
    try{const observed=this.read();if(observed?.receipts.some(r=>r.id===id)){this.state=observed;this.pending=null;this.status='ready';return observed;}this.pending=null;this.status='failed';throw new DomainError('save','This action was not saved. No confirmed progress was changed. Try again.');}
    catch(error){if(error instanceof DomainError)throw error;this.status='unknown';throw new DomainError('unknown','The action result is unknown. Check the original request before trying a new action.');}
   }
  };
  const queued=async():Promise<Progress>=>{if(typeof navigator!=='undefined'&&navigator.locks)return await navigator.locks.request(STORAGE_KEY,run);return await run();};
  const result=this.tail.then(queued,queued);this.tail=result.catch(()=>undefined);return result;
 }
 query():Progress {
  let saved:Progress|null;try{saved=this.read();}catch{this.status='unknown';throw new DomainError('unknown','The original saved record is still unavailable. Keep this page open and try again.');}
  if(this.pending){const confirmed=saved?.receipts.some(r=>r.id===this.pending!.id);this.pending=null;if(confirmed&&saved){this.state=saved;this.status='ready';return saved;}this.status='failed';throw new DomainError('save','The original action was not saved. Your last confirmed progress is unchanged.');}
  if(saved)this.state=saved;this.status='ready';return this.state;
 }
 replaceFixture(s:Progress):void {if(!validProgress(s))throw new Error('Invalid fixture');this.port.write(JSON.stringify(s));this.state=s;this.pending=null;this.status='ready';}
}
