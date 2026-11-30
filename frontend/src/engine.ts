import type {Mode,Settings,Round,Award} from './model.js';
import type {PendingThrow,LaunchInput,CatchResult,RingOutcome,RingLanding} from './game/types.js';
import {PHYSICS_VERSION} from './game/types.js';
import {WorldAssets} from './game/world-assets.js';
export interface ThrowInput extends LaunchInput {}
export interface ThrowResult extends CatchResult {outcomes?:RingOutcome[];landings?:RingLanding[];position?:{x:number;y:number;z:number} }
export interface CatchConfirmation {shot:string;index:number;catches:CatchResult[]}
/** The actual Three.js/Rapier engine must implement this port, with one confirmed result per shot. */
export interface GameEngine {
 readonly available:boolean;
 configure(settings:Settings):void;
 onInterruption(listener:()=>void):()=>void;
 mount?(host:HTMLElement):Promise<void>;
 aim?(input:ThrowInput):void;
 canGrabRing?(x:number,y:number):boolean;
 captureInput?(input:ThrowInput):ThrowInput;
 captureFrame?():HTMLCanvasElement;
 onCatch?(listener:(event:CatchConfirmation)=>void):()=>void;
 setSpeaking?(active:boolean,readMouth?:()=>number):void;
 setPaused?(paused:boolean):void;
 setThrowPending?(pending:boolean):void;
 configureRound?(round:Round|null):void;
 configureBooth?(seed:number):void;
 feedback?(result:ThrowResult,award:Award):void;
 dismissFeedback?():void;
 debugContext?(lost:boolean):void;
 prepare(mode:Mode,roundId:string):Promise<void>;
 throw(input:ThrowInput,signal:AbortSignal,resume?:PendingThrow,checkpoint?:(step:number)=>Promise<void>):Promise<ThrowResult>;
 dispose():void;
}
/** Loads the GPU/physics code only on a game route, never for reading/policy pages. */
export class LiveGameEngine implements GameEngine {
 readonly available=true;
 private boothSeed=0;private actual:GameEngine|null=null;private loading:Promise<void>|null=null;private settings:Settings|null=null;private interrupted:()=>void=()=>{};private round:Round|null=null;private paused=false;
 private speech:{active:boolean;readMouth?:()=>number}={active:false};
 private catchListener:(event:CatchConfirmation)=>void=()=>{};
 mount(host:HTMLElement):Promise<void>{if(this.loading)return this.loading;const assets=new WorldAssets(this.round?.status==='active'?(this.round.physicsVersion??'rapier-0.21-v1'):PHYSICS_VERSION,location.origin);return this.loading=import('./game/three-engine.js').then(async({ThreeRapierEngine})=>{this.actual=new ThreeRapierEngine(assets);this.actual.onInterruption(()=>this.interrupted());this.actual.onCatch?.(this.catchListener);if(this.settings)this.actual.configure(this.settings);this.actual.configureBooth?.(this.boothSeed);this.actual.configureRound?.(this.round);this.actual.setPaused?.(this.paused);this.actual.setSpeaking?.(this.speech.active,this.speech.readMouth);await this.actual.mount!(host);}).catch(error=>{this.actual?.dispose();this.actual=null;this.loading=null;throw error;});}
 configure(s:Settings):void{this.settings=s;this.actual?.configure(s);}
 onInterruption(listener:()=>void):()=>void{this.interrupted=listener;return ()=>{this.interrupted=()=>{};};}
 aim(input:ThrowInput):void{this.actual?.aim?.(input);}
 canGrabRing(x:number,y:number):boolean{return this.actual?.canGrabRing?.(x,y)??true;}
 captureInput(input:ThrowInput):ThrowInput{return this.actual?.captureInput?.(input)??input;}
 captureFrame():HTMLCanvasElement{if(!this.actual?.captureFrame)throw new Error('Wait for the game to finish loading, then retry.');return this.actual.captureFrame();}
 onCatch(listener:(event:CatchConfirmation)=>void):()=>void{this.catchListener=listener;this.actual?.onCatch?.(listener);return ()=>{this.catchListener=()=>{};this.actual?.onCatch?.(()=>{});};}
 setSpeaking(active:boolean,readMouth?:()=>number):void{this.speech={active,readMouth};this.actual?.setSpeaking?.(active,readMouth);}
 setPaused(paused:boolean):void{this.paused=paused;this.actual?.setPaused?.(paused);}
 setThrowPending(pending:boolean):void{this.actual?.setThrowPending?.(pending);}
 configureBooth(seed:number):void{this.boothSeed=seed;this.actual?.configureBooth?.(seed);}
 configureRound(round:Round|null):void{this.round=round;this.actual?.configureRound?.(round);}
 feedback(result:ThrowResult,award:Award):void{this.actual?.feedback?.(result,award);}
 dismissFeedback():void{this.actual?.dismissFeedback?.();}
 debugContext(lost:boolean):void{this.actual?.debugContext?.(lost);}
 async prepare(mode:Mode,round:string):Promise<void>{if(!this.loading)throw new Error('The 3D view is not mounted.');await this.loading;await this.actual!.prepare(mode,round);}
 async throw(input:ThrowInput,signal:AbortSignal,resume?:PendingThrow,checkpoint?:(step:number)=>Promise<void>):Promise<ThrowResult>{if(!this.actual)throw new Error('The 3D view is not ready.');return this.actual.throw(input,signal,resume,checkpoint);}
 dispose():void{this.actual?.dispose();}
}
export class UnconnectedEngine implements GameEngine {
 readonly available=false;
 configure(_settings:Settings):void{}
 onInterruption(_listener:()=>void):()=>void{return ()=>{};}
 async prepare(_mode:Mode,_roundId:string):Promise<void>{}
 async throw(_input:ThrowInput,_signal:AbortSignal):Promise<ThrowResult>{throw new Error('3D gameplay is not connected in this frontend preview.');}
 dispose():void{}
}
/** Explicit internal UI fixture: manual results only, never loaded by the normal game route. */
export class ManualFixtureEngine implements GameEngine {
 readonly available=true;
 next:ThrowResult={product:null,points:0};
 private interruption:()=>void=()=>{};
 configure(_settings:Settings):void{}
 onInterruption(listener:()=>void):()=>void{this.interruption=listener;return ()=>{this.interruption=()=>{};};}
 interrupt():void{this.interruption();}
 async prepare(_mode:Mode,_roundId:string):Promise<void>{}
 async throw(_input:ThrowInput,signal:AbortSignal):Promise<ThrowResult>{if(signal.aborted)throw new Error('Cancelled');return {...this.next};}
 dispose():void{}
}
