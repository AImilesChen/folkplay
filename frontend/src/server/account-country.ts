import {validCountry} from '../ranking.js';
import type {AuthEnv} from './auth.js';
/** Country code only: never store the IP or trust a browser-supplied country. */
export async function accountCountry(req:Request,env:AuthEnv,user:string,source='first-observed'):Promise<string>{
 if(env.RANKING_READY!=='1'||!env.AUTH_DB)return '';
 const db=env.AUTH_DB,stored=await db.prepare('SELECT country FROM account_countries WHERE user_id=?').bind(user).first<{country:string}>();
 if(stored)return stored.country;
 const country=(req as Request&{cf?:{country?:unknown}}).cf?.country;
 if(!validCountry(country))return '';
 await db.prepare('INSERT OR IGNORE INTO account_countries(user_id,country,source,created) VALUES(?,?,?,?)').bind(user,country,source,Date.now()).run();
 const saved=await db.prepare('SELECT country FROM account_countries WHERE user_id=?').bind(user).first<{country:string}>();
 if(saved)await db.prepare('UPDATE ranking_profiles SET country=? WHERE user_id=? AND country<>?').bind(saved.country,user,saved.country).run();
 return saved?.country??'';
}
