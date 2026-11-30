export const BILLING_CATALOG=[
 {id:'vip-monthly',name:'FolkPlay Plus',cents:499,coins:0,kind:'subscription',priceKey:'STRIPE_PRICE_VIP_MONTHLY'},
 {id:'coins-300',name:'Pocket of coins',cents:199,coins:300,kind:'payment',priceKey:'STRIPE_PRICE_COINS_300'},
 {id:'coins-900',name:'Pouch of coins',cents:499,coins:900,kind:'payment',priceKey:'STRIPE_PRICE_COINS_900'},
 {id:'coins-2000',name:'Chest of coins',cents:999,coins:2000,kind:'payment',priceKey:'STRIPE_PRICE_COINS_2000'}
] as const;
export type BillingProduct=typeof BILLING_CATALOG[number];
export const billingProduct=(id:unknown)=>BILLING_CATALOG.find(p=>p.id===id);
export const money=(cents:number)=>'$'+(cents/100).toFixed(2);
export interface Membership {active:boolean;until:number;cancelAtPeriodEnd:boolean;source?:'test-grant'}
export interface BillingStatus {mode:'disabled'|'test'|'live';enabled:boolean;user:boolean;coins:number|null;membership:Membership;testCheckoutUrl?:string;orders:{id:string;product:string;status:string;created:number;cents:number;currency:string}[]}
