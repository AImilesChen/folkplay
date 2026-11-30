export const COUNTRY_CODES='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const countries=new Set(COUNTRY_CODES),names=new Intl.DisplayNames(['en'],{type:'region'});
export const countryName=(code:string)=>countries.has(code)?names.of(code)||code:'Not specified';
export const countryFlag=(code:string)=>countries.has(code)?String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))):'🌐';
export const validCountry=(value:unknown):value is string=>typeof value==='string'&&countries.has(value);
export const RANK_AVATARS=['bamboo-panda','fortune-pig','jade-rabbit','market-lantern'] as const;
export type RankingPeriod='total'|'daily'|'weekly';
export interface RankingProfile {frame?:string;nickname:string;country:string;avatar:string;listed:boolean}
export interface RankingEntry {frame?:string;player:string;nickname:string;country:string;avatar:string;score:number;hits:number;throws:number;hardHits:number;rank:number;state:string}
export interface RankingData {detectedCountry?:string;verifiedTotal?:number;period:RankingPeriod;day:string;week:string;country:string;entries:RankingEntry[];leaders?:RankingEntry[];players:number;offset:number;more:boolean;mine:RankingEntry|null;gap:number|null;profile:RankingProfile|null;authenticated:boolean;enabled:boolean;cutoff:number;challenge:{available:boolean;active:boolean;started:boolean;score:number;throws:number}|null}
export const weekStart=(time:number)=>{const d=new Date(time);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
export function publicNickname(value:unknown):string|null{
 if(typeof value!=='string')return null;const name=value.normalize('NFKC').trim().replace(/\s+/g,' ');
 return [...name].length>=2&&[...name].length<=20&&/^[\p{L}\p{M}\p{N} _.-]+$/u.test(name)&&!/(?:^|\s)(?:admin|support|folkplay)(?:$|\s)/i.test(name)?name:null;
}
