import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {accountCountry} from '../.compiled/server/account-country.js';
test('first trusted country is locked; browser values, headers and later VPN locations cannot replace it',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync('worker/auth-schema.sql','utf8'));sql.exec(readFileSync('worker/ranking-schema.sql','utf8'));
 for(const id of ['user','unknown','header-only'])sql.prepare('INSERT INTO account_users(id,google_sub,email,name,created,updated) VALUES(?,?,?,?,?,?)').run(id,id,'test@example.test','Test',1,1);
 const env={RANKING_READY:'1',AUTH_DB:{prepare(query){return {bind(...args){return {async first(){return sql.prepare(query).get(...args)||null;},async run(){return sql.prepare(query).run(...args);}};}};}}};
 const req=country=>Object.assign(new Request('https://folkplay.org/',{headers:{'CF-IPCountry':'US'}}),{cf:{country}});
 try{assert.equal(await accountCountry(req('HK'),env,'user','registration'),'HK');assert.equal(await accountCountry(req('US'),env,'user'),'HK');const row=sql.prepare('SELECT * FROM account_countries').get();assert.equal(row.source,'registration');assert.deepEqual(Object.keys(row).sort(),['country','created','source','user_id']);
 assert.equal(await accountCountry(req('XX'),env,'unknown'),'');assert.equal(await accountCountry(new Request('https://folkplay.org/',{headers:{'CF-IPCountry':'US'}}),env,'header-only'),'');assert.equal(await accountCountry(req('JP'),env,'unknown'),'JP');assert.equal(sql.prepare("SELECT source FROM account_countries WHERE user_id='unknown'").get().source,'first-observed');
 }finally{sql.close();}
});

