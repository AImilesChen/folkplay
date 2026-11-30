import type {AuthEnv} from './auth.js';
import type {Membership} from '../billing-catalog.js';
export async function membership(env:AuthEnv,userId:string,time=Date.now()):Promise<Membership>{
 if(env.BILLING_READY!=='1'||!env.AUTH_DB)return {active:false,until:0,cancelAtPeriodEnd:false};
 const row=await env.AUTH_DB.prepare('SELECT paid_until until,cancel_at_period_end cancel FROM billing_subscriptions WHERE user_id=? AND revoked=0 ORDER BY paid_until DESC LIMIT 1').bind(userId).first<{until:number|null;cancel:number|null}>();
 const grant=await env.AUTH_DB.prepare('SELECT expires FROM account_membership_grants WHERE user_id=? AND revoked=0 ORDER BY expires DESC LIMIT 1').bind(userId).first<{expires:number}>();
 if(grant&&grant.expires>time&&grant.expires>(row?.until||0))return {active:true,until:grant.expires,cancelAtPeriodEnd:true,source:'test-grant'};
 const until=row?.until||0;return {active:until>time,until,cancelAtPeriodEnd:!!row?.cancel};
}
