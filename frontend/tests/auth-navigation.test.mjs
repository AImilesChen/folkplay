import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GoogleLoginFlow,loginReturnPath,rememberLoginPosition,takeLoginPosition} from '../.compiled/auth-navigation.js';
const id='00000000-0000-4000-8000-000000000001';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({blocked=false,noChannel=false,signedIn=true}={}){
 const calls=[],results=[],channels=[];let focus,expire,closed=0,probes=0;
 const flow=new GoogleLoginFlow({id:()=>id,open:(...args)=>{calls.push(args);return blocked?null:{focus(){},close(){closed++;}};},channel:name=>{if(noChannel)throw Error('unsupported');const c={name,onmessage:null,close(){}};channels.push(c);return c;},checkSession:async()=>{probes++;return signedIn;},complete:s=>results.push(s),navigate:url=>calls.push(['navigate',url]),listen:cb=>{focus=cb;return ()=>{focus=null;};},timer:cb=>{expire=cb;return ()=>{expire=null;};}});
 return {flow,calls,results,channels,focus:()=>focus?.(),expire:()=>expire?.(),closed:()=>closed,probes:()=>probes,signal:(status='signed-in',key=id)=>channels.at(-1).onmessage({data:{type:'folkplay-auth-result',flow:key,status}})};
}
test('login return paths retain the current public page, query and section but reject external or executable targets',()=>{
 for(const p of ['/how-to-play/#scoring','/pricing/?order=buy-test#membership','/collection/','/privacy'])assert.equal(loginReturnPath(p),p);
 for(const p of ['https://evil.test/','//evil.test/','/\\evil.test/','/api/auth/logout','/unknown/','/pricing/%0a','javascript:alert(1)','/pricing/\n'])assert.equal(loginReturnPath(p),'/');
 assert.equal(loginReturnPath('/pricing/?auth=failed&code=private&state=private&order=buy-test#membership'),'/pricing/?order=buy-test#membership');
});
test('popup login leaves the page in place and checks the real session before completing',async()=>{
 const f=fixture();assert.equal(f.flow.start('/how-to-play/#scoring'),'popup');assert.equal(f.calls.length,1);assert.equal(f.flow.pending,true);
 const start=new URL(f.calls[0][0],'https://folkplay.org');assert.equal(start.searchParams.get('returnTo'),'/how-to-play/#scoring');assert.equal(start.searchParams.get('popup'),'1');
 f.signal();await tick();assert.deepEqual(f.results,['signed-in']);assert.equal(f.probes(),1);assert.equal(f.flow.pending,false);assert.equal(f.closed(),1);f.signal();await tick();assert.deepEqual(f.results,['signed-in']);
});
test('foreign flow messages and unverified success cannot log in the page',async()=>{
 const f=fixture({signedIn:false});f.flow.start('/pricing/');f.signal('signed-in','another-flow');await tick();assert.equal(f.probes(),0);
 f.signal('signed-in');await tick();assert.deepEqual(f.results,['failed']);
});
test('blocked popups fall back to the same page without a popup receipt',()=>{
 const f=fixture({blocked:true});assert.equal(f.flow.start('/pricing/#coin-packs'),'redirect');const target=new URL(f.calls.at(-1)[1],'https://folkplay.org');assert.equal(target.searchParams.get('returnTo'),'/pricing/#coin-packs');assert.equal(target.searchParams.has('popup'),false);assert.equal(target.searchParams.has('flow'),false);assert.equal(f.flow.pending,false);
});
test('focus can complete login if opener or BroadcastChannel communication is unavailable',async()=>{
 const f=fixture({noChannel:true});f.flow.start('/collection/');f.focus();await tick();assert.deepEqual(f.results,['signed-in']);
});
test('cancellation, timeout and dismissing the dialog release the flow without navigating',()=>{
 for(const action of ['signal','expire','cancel']){const f=fixture();f.flow.start('/how-to-play/');if(action==='signal')f.signal('cancelled');else if(action==='expire')f.expire();else f.flow.cancel();assert.equal(f.flow.pending,false);assert.equal(f.calls.length,1);assert.deepEqual(f.results,action==='cancel'?[]:[action==='signal'?'cancelled':'expired']);}
});
test('same-tab fallback restores the original page position only once and only for that page',()=>{
 const values=new Map(),storage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)};
 rememberLoginPosition(storage,'/how-to-play/#scoring',0,1234,100);assert.deepEqual(takeLoginPosition(storage,'/how-to-play/#scoring',200),{x:0,y:1234});assert.equal(takeLoginPosition(storage,'/how-to-play/#scoring',201),null);
 rememberLoginPosition(storage,'/pricing/',0,500,100);assert.equal(takeLoginPosition(storage,'/collection/',200),null);
 rememberLoginPosition(storage,'/pricing/',0,500,100);assert.equal(takeLoginPosition(storage,'/pricing/',800000),null);
});
test('a late result from a replaced popup does not complete the next login',async()=>{
 const f=fixture();f.flow.start('/pricing/');const first=f.channels[0];f.flow.cancel();first.onmessage({data:{type:'folkplay-auth-result',flow:id,status:'signed-in'}});await tick();assert.deepEqual(f.results,[]);
});

test('a browser rejecting window.open still returns through the originating page',()=>{
 let target='';const flow=new GoogleLoginFlow({open:()=>{throw Error('popup rejected');},channel:()=>{throw Error('unsupported');},checkSession:async()=>false,complete:()=>{},navigate:url=>{target=url;},listen:()=>()=>{},timer:()=>()=>{},id:()=>id});
 assert.equal(flow.start('/how-to-play/#catches'),'redirect');assert.equal(new URL(target,'https://folkplay.org').searchParams.get('returnTo'),'/how-to-play/#catches');
});
