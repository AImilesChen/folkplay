import {handleAuth,cleanAuth} from '../src/server/auth.js';
// Wrangler bundles this existing JavaScript share handler alongside the typed auth handler.
// @ts-ignore Existing worker module is tested independently in Node.
import share from './share-cards.mjs';
export default {
 async fetch(request:Request,env:Parameters<typeof handleAuth>[1]):Promise<Response>{
  try{return await handleAuth(request,env)||await share.fetch(request,env);}catch{return Response.json({code:'unavailable',error:'Account service is temporarily unavailable. Please retry.'},{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});}
 },
 async scheduled(event:unknown,env:Parameters<typeof handleAuth>[1]):Promise<void>{await cleanAuth(env);await share.scheduled(event,env);}
};
