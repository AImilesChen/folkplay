import {weekStart} from '../ranking.js';
import type {RankingPeriod} from '../ranking.js';
import {utcDay} from '../model.js';
// Shared by the public board and the private account summary: identical ranking rules.
export function rankingQuery(period:RankingPeriod,day:string,country:string,now:number):{query:string;params:unknown[];week:string;end:string}{
 const week=weekStart(Date.parse(day+'T00:00:00Z')),end=utcDay(Date.parse(week+'T00:00:00Z')+7*86400000);
 const params:unknown[]=[period==='total'?'classic':'daily'];let filter='';
 if(period==='daily'){filter+=' AND r.day=?';params.push(day);}
 if(period==='weekly'){filter+=' AND r.day>=? AND r.day<?';params.push(week,end);}
 if(country){filter+=' AND p.country=?';params.push(country);}
 const attempts=period==='total'?'SUM(r.throws)':period==='daily'?'20':'140';
 const query=`WITH scores AS (SELECT p.public_id player,p.nickname,p.country,p.avatar,CASE WHEN COALESCE(json_extract(u.progress,'$.vipUntil'),0)>${now} THEN COALESCE(json_extract(u.progress,'$.avatarFrame'),'none') ELSE 'none' END frame,SUM(r.score) score,SUM(r.hits) hits,${attempts} throws,SUM(r.hard_hits) hardHits,CASE WHEN SUM(CASE WHEN r.state='active' AND (r.deadline IS NULL OR r.deadline>${now}) THEN 1 ELSE 0 END)>0 THEN 'active' ELSE 'complete' END state FROM ranking_profiles p JOIN account_users u ON u.id=p.user_id JOIN ranking_rounds r ON r.user_id=p.user_id WHERE p.listed=1 AND r.kind=? AND r.first_at IS NOT NULL AND r.state<>'unverified'${filter} GROUP BY p.user_id${period==='total'?' HAVING SUM(r.score)>0':''}), ranked AS (SELECT *,RANK() OVER (ORDER BY score DESC,CAST(hits AS REAL)/NULLIF(throws,0) DESC,hardHits DESC) rank FROM scores)`;
 return {query,params,week,end};
}
