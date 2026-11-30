import type {SaveStatus} from './store.js';
export function saveFeedback(status:SaveStatus,cloud:boolean,unavailable=false){
 if(unavailable)return {label:'Cloud save · Reconnect',kind:'error',help:'Reconnect before changing progress.'};
 if(status==='pending')return {label:cloud?'Saving to your account…':'Saving on this device…',kind:'pending',help:'Wait for confirmation before leaving.'};
 if(status==='unknown')return {label:'Save needs checking',kind:'error',help:'Check the original action before retrying.'};
 if(status==='conflict')return {label:'Progress updated on another device',kind:'error',help:'Review the latest saved record before continuing.'};
 if(status==='failed'||status==='corrupt')return {label:'Save needs attention',kind:'error',help:'Open recovery to check your saved progress.'};
 return {label:cloud?'Cloud save · Saved':'Guest progress · This browser',kind:'saved',help:cloud?'Your latest confirmed progress is saved.':'Keep using this browser or log in to save across devices.'};
}
