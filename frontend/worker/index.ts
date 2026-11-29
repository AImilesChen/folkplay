import {handleAccountCenter} from '../src/server/account-center.js';
import {handleLeaderboards} from '../src/server/leaderboards.js';
import {handleBilling} from '../src/server/billing.js';
import type {BillingEnv} from '../src/server/billing.js';
import {handleAuth,cleanAuth} from '../src/server/auth.js';
// Wrangler bundles this existing JavaScript share handler alongside the typed auth handler.
// @ts-ignore Existing worker module is tested independently in Node.
import share from './share-cards.mjs';
export default {
 async fetch(request:Request,env:BillingEnv):Promise<Response>{
  try{return await handleAccountCenter(request,env)||await handleLeaderboards(request,env)||await handleBilling(request,env)||await handleAuth(request,env)||await share.fetch(request,env);}catch{return Response.json({code:'unavailable',error:'Account service is temporarily unavailable. Please retry.'},{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});}
 },
 async scheduled(event:unknown,env:BillingEnv):Promise<void>{await cleanAuth(env);await share.scheduled(event,env);}
};
