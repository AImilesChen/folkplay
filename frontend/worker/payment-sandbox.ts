// Only deployed using wrangler.payment-sandbox.jsonc; never imported by production.
import app from './index.js';
import {handlePaymentSandbox} from '../src/server/payment-sandbox.js';
import type {BillingEnv} from '../src/server/billing.js';
export default {fetch:(req:Request,env:BillingEnv&{SANDBOX_ONLY?:string})=>handlePaymentSandbox(req,env,(request,bindings)=>app.fetch(request,bindings))};
