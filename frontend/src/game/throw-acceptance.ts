/** Animation starts locally; persistence and settlement wait for the original
 * resource action. This gate never creates a second throw request. */
export class ThrowAcceptance {
 readonly result:Promise<boolean>;private resolve!:(accepted:boolean)=>void;
 constructor(){this.result=new Promise(resolve=>{this.resolve=resolve;});}
 confirm(accepted:boolean):void{this.resolve(accepted);}
 async require():Promise<void>{if(!await this.result)throw new Error('Original throw was not confirmed');}
}
