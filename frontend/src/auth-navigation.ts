export const AUTH_RESULTS=['signed-in','cancelled','expired','invalid','failed'] as const;
export type AuthResult=typeof AUTH_RESULTS[number];
export const isAuthResult=(value:unknown):value is AuthResult=>typeof value==='string'&&(AUTH_RESULTS as readonly string[]).includes(value);
export const validLoginFlow=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const pages=new Set(['/account/','/leaderboard/','/daily-challenge/','/','/how-to-play/','/pricing/','/collection/','/privacy','/terms','/contact','/games/ring-toss/']);
// Return only to a published local page, retaining its query and section anchor.
export function loginReturnPath(value:unknown):string{
 if(typeof value!=='string'||value.length>1800||!value.startsWith('/')||value.startsWith('//')||/[\\\u0000-\u001f\u007f]/.test(value))return '/';
 try{
  const url=new URL(value,'https://folkplay.invalid');
  if(url.origin!=='https://folkplay.invalid'||!pages.has(url.pathname))return '/';
  for(const key of ['auth','code','state'])url.searchParams.delete(key);
  return url.pathname+url.search+url.hash;
 }catch{return '/';}
}
export const authChannel=(flow:string)=>'folkplay.google-login.'+flow;

interface Popup {focus():void;close():void}
interface Channel {onmessage:((event:MessageEvent)=>void)|null;close():void}
export interface LoginFlowOptions {
 open(url:string,name:string,features:string):Popup|null;
 channel(name:string):Channel;
 checkSession():Promise<boolean>;
 complete(status:AuthResult):void;
 navigate(url:string):void;
 listen(check:()=>void):()=>void;
 timer(expire:()=>void):()=>void;
 id():string;
}
export class GoogleLoginFlow {
 private popup:Popup|null=null;
 private channel:Channel|null=null;
 private flow='';
 private stopListening=()=>{};
 private stopTimer=()=>{};
 private checking='';
 constructor(private options:LoginFlowOptions){}
 get pending():boolean{return !!this.flow;}
 start(returnTo:string):'popup'|'redirect'{
  this.cancel();
  const flow=this.flow=this.options.id();
  const params=new URLSearchParams({returnTo:loginReturnPath(returnTo),popup:'1',flow});
  try{this.channel=this.options.channel(authChannel(flow));this.channel.onmessage=event=>{
   const data=event.data;
   if(data?.type!=='folkplay-auth-result'||data.flow!==flow||!isAuthResult(data.status)||this.flow!==flow)return;
   if(data.status==='signed-in')void this.check(flow,true);else this.finish(data.status);
  };}catch{/* Focus/session verification also works without BroadcastChannel. */}
  try{this.popup=this.options.open('/api/auth/google/start?'+params,'folkplay-google-'+flow,'popup,width=520,height=680');}catch{this.popup=null;}
  if(!this.popup){
   this.cancel();params.delete('popup');params.delete('flow');
   this.options.navigate('/api/auth/google/start?'+params);return 'redirect';
  }
  this.stopListening=this.options.listen(()=>{void this.check(flow,false);});
  this.stopTimer=this.options.timer(()=>{if(this.flow===flow)this.finish('expired');});
  return 'popup';
 }
 focus():void{try{this.popup?.focus();}catch{}}
 cancel():void{
  this.flow='';this.checking='';this.channel?.close();this.channel=null;this.stopListening();this.stopTimer();
  this.stopListening=()=>{};this.stopTimer=()=>{};
  try{this.popup?.close();}catch{}this.popup=null;
 }
 private async check(flow:string,definitive:boolean):Promise<void>{
  if(this.flow!==flow||this.checking===flow&&!definitive)return;this.checking=flow;
  try{const signedIn=await this.options.checkSession();if(this.flow===flow&&(signedIn||definitive))this.finish(signedIn?'signed-in':'failed');}
  catch{if(this.flow===flow&&definitive)this.finish('failed');}
  finally{if(this.checking===flow)this.checking='';}
 }
 private finish(status:AuthResult):void{this.cancel();this.options.complete(status);}
}

const positionKey='folkplay.login-position';
export function rememberLoginPosition(storage:Pick<Storage,'setItem'>,path:string,x:number,y:number,time=Date.now()):void{
 try{storage.setItem(positionKey,JSON.stringify({path:loginReturnPath(path),x,y,time}));}catch{}
}
export function takeLoginPosition(storage:Pick<Storage,'getItem'|'removeItem'>,path:string,time=Date.now()):{x:number;y:number}|null{
 try{
  const raw=storage.getItem(positionKey);storage.removeItem(positionKey);if(!raw)return null;
  const p=JSON.parse(raw);
  return p.path===loginReturnPath(path)&&time>=p.time&&time-p.time<720000&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0?{x:p.x,y:p.y}:null;
 }catch{return null;}
}
