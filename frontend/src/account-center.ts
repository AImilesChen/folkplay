import type {Progress} from './model.js';
import type {RankingEntry,RankingPeriod,RankingProfile} from './ranking.js';

export interface CoinActivity {id:string;kind:string;delta:number;balance:number|null;at:number}
export interface ChallengeHistory {id:string;day:string;score:number;hits:number;throws:number;state:string;deadline:number|null}
export interface AccountDashboard {detectedCountry?:string;verifiedClassicPoints?:number|null;
 user:{id:string;name:string;emailMasked:string};progress:Progress;updatedAt:number;
 profile:RankingProfile|null;ranks:Record<RankingPeriod,RankingEntry|null>;
 challenges:ChallengeHistory[];activity:CoinActivity[];
}
export async function loadAccountDashboard():Promise<AccountDashboard>{
 const response=await fetch('/api/account/dashboard',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000)});
 const data=await response.json() as AccountDashboard&{error?:string};
 if(!response.ok)throw new Error(data.error||'Your account could not be loaded. Please retry.');
 return data;
}
export function maskedEmail(email:string):string {
 const at=email.lastIndexOf('@');return at>0?email.slice(0,1)+'***'+email.slice(at):'Connected with Google';
}
