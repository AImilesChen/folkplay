import type {BillingStatus} from './billing-catalog.js';
import {billingProduct} from './billing-catalog.js';
// A product selected on the live site continues only into the isolated test checkout.
export function requestedTestCheckout(url:string,status:BillingStatus|null){return status?.mode==='test'&&status.enabled?billingProduct(new URL(url).searchParams.get('product')):undefined;}
export class BillingError extends Error {constructor(message:string,public code='',public order=''){super(message);}}
export async function billingRequest(path:string,body?:unknown):Promise<Record<string,unknown>>{
 const res=await fetch('/api/billing/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json','X-FolkPlay-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000)});
 const result=await res.json() as Record<string,unknown>;if(!res.ok)throw new BillingError(String(result.error||'Billing is temporarily unavailable.'),String(result.code||''),String(result.order||''));return result;
}
export async function checkoutWithRecovery(product:string,storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>,request=billingRequest,newId=()=> 'buy-'+crypto.randomUUID()):Promise<Record<string,unknown>>{
 const key='folkplay.checkout.'+product;let id=storage.getItem(key);
 if(!id||!/^buy-[a-f0-9-]{36}$/.test(id)){id=newId();storage.setItem(key,id);}
 for(let attempt=0;attempt<2;attempt++){
  try{const result=await request('checkout',{product,id});if(typeof result.order==='string'&&/^buy-[a-f0-9-]{36}$/.test(result.order))storage.setItem(key,result.order);return result;}
  catch(error){
   if(!(error instanceof BillingError))throw error;
   if(error.code==='order-complete'&&/^buy-[a-f0-9-]{36}$/.test(error.order)){storage.removeItem(key);return {processedOrder:error.order};}
   if(!['replace-order','new-order'].includes(error.code))throw error;
   storage.removeItem(key);if(attempt===1)throw error;id=newId();storage.setItem(key,id);
  }
 }
 throw new BillingError('Checkout could not open. Please retry.');
}
export const loadBilling=async()=>await billingRequest('status') as unknown as BillingStatus;
