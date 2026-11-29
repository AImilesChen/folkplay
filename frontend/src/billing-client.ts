import type {BillingStatus} from './billing-catalog.js';
import {billingProduct} from './billing-catalog.js';
// A product selected on the live site continues only into the isolated test checkout.
export function requestedTestCheckout(url:string,status:BillingStatus|null){return status?.mode==='test'&&status.enabled?billingProduct(new URL(url).searchParams.get('product')):undefined;}
export class BillingError extends Error {constructor(message:string,public code=''){super(message);}}
export async function billingRequest(path:string,body?:unknown):Promise<Record<string,unknown>>{
 const res=await fetch('/api/billing/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json','X-FolkPlay-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000)});
 const result=await res.json() as Record<string,unknown>;if(!res.ok)throw new BillingError(String(result.error||'Billing is temporarily unavailable.'),String(result.code||''));return result;
}
export const loadBilling=async()=>await billingRequest('status') as unknown as BillingStatus;
