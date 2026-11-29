import {RemoteProgressError} from './store.js';
import type {RemoteProgress} from './store.js';
import type {Progress} from './model.js';
import {validProgress} from './model.js';
export interface AccountUser {id:string;name:string;email:string}
export interface AccountSession {user:AccountUser|null;progress:Progress|null}
async function request(path:string,body?:unknown):Promise<Record<string,unknown>>{
 const response=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json','X-FolkPlay-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 const result=await response.json() as Record<string,unknown>;
 if(response.status>=500)throw new Error(String(result.error||'Account service is temporarily unavailable.'));
 if(!response.ok)throw new RemoteProgressError(String(result.code||'save'),String(result.error||'Account request failed.'),validProgress(result.progress)?result.progress:undefined);
 return result;
}
export async function accountSession():Promise<AccountSession>{return await request('/api/auth/session') as unknown as AccountSession;}
export async function importAccount(progress:Progress):Promise<Progress>{const result=await request('/api/account/import',{progress});if(!validProgress(result.progress))throw new Error('Invalid cloud record.');return result.progress;}
export const accountRemote:RemoteProgress={
 async commit(command,id,revision){const result=await request('/api/account/command',{command,id,revision});if(!validProgress(result.progress))throw new Error('Invalid cloud record.');return result.progress;},
 async read(){const result=await accountSession();if(!result.user||!result.progress)throw new RemoteProgressError('auth','Your login expired. Log in again to continue.');return result.progress;}
};
export async function logoutAccount():Promise<void>{await request('/api/auth/logout',{});}
