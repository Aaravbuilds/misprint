import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHandler} from '../lib/server/handler.mjs';
import {sqliteStore} from '../lib/server/sqlite-store.mjs';
function harness(){const store=sqliteStore(':memory:');let time=Date.now();const handler=createHandler(()=>store,{clock:()=>time});
function client(){let cookie='';let count=0;return {async call(action,data={},expected=200){const res=await handler(new Request('http://localhost:3000/api/game',{method:'POST',headers:{Origin:'http://localhost:3000','Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({action,requestId:`request_${++count}_${crypto.randomUUID()}`,...data})}));if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];const json=await res.json();assert.equal(res.status,expected,JSON.stringify(json));return json},get cookie(){return cookie}}}
return {store,handler,client,advance(ms){time+=ms}}}
for(const mode of ['classic','friends'])for(const n of [3,6,12])test(`${n}-player ${mode}: persistent sessions, simultaneous actions and complete match`,async()=>{
 const h=harness(),clients=Array.from({length:n},h.client);let g=await clients[0].call('create',{name:'P0',mode,capacity:n,timer:20});const code=g.code;
 const results=await Promise.all(clients.slice(1).map((c,i)=>c.call('join',{code,name:`P${i+1}`,avatar:i%8})));const ids=[g.me,...results.map(v=>v.me)];assert.equal(new Set(ids).size,n);
 g=await clients[0].call('start',{code});assert.equal(g.total,n);
 await h.client().call('join',{code,name:'Late'},400);
 const story=i=>({code,texts:[`P${i} likes tea`,`P${i} plays tennis`,`P${i} lives on Mars`],lie:2});
 if(mode==='friends')await Promise.all(clients.map((c,i)=>c.call('story',story(i))));
 for(let round=0;round<n;round++){
  g=await clients[0].call('poll',{code});let author;
  if(mode==='classic'){author=ids.indexOf(g.author);g=await clients[author].call('story',story(author))}else author=Number(g.texts[0].match(/^P(\d+)/)[1]);
  for(const c of clients){const v=await c.call('poll',{code});assert.equal(v.round,round);assert.equal(v.result,undefined);if(mode==='friends'){for(const field of ['author','canWrite','votes','stories','order','receipts'])assert.equal(v[field],undefined);assert(v.players.every(p=>p.score===undefined));assert.equal(v.ownScore,null)}}
  if(mode==='friends')await clients[author].call('vote',{code,choice:0});
  const voters=clients.filter((_,i)=>i!==author);
  await Promise.all(voters.map((c,i)=>c.call('vote',{code,choice:i%2?0:2})));
  g=await clients[0].call('poll',{code});assert.equal(g.phase,'reveal');assert.equal(g.result.counts.reduce((a,b)=>a+b,0),n-1);
  await voters[0].call('vote',{code,choice:1},400);
  h.advance(5001);g=await clients[0].call('next',{code});
 }
 assert.equal(g.phase,'finished');assert.equal(g.players.reduce((sum,p)=>sum+p.score,0),n*(n-1)*100);
 g=await clients[0].call('lobby',{code});assert.equal(g.players.length,n);assert(JSON.parse((await h.store.get(code)).data).players.every(p=>p.score===0));assert.equal(g.submissionCount,0);h.store.close();
});
test('setup validation, nickname uniqueness, seat limits, host-only configuration',async()=>{
 const h=harness(),host=h.client(),guest=h.client();await host.call('create',{name:'Host',mode:'classic',capacity:20,timer:45},400);let g=await host.call('create',{name:'Host',mode:'classic',capacity:3,timer:45});const code=g.code;
 await guest.call('join',{code,name:'host'},400);await guest.call('join',{code,name:'Guest'});await h.client().call('join',{code,name:'Third'});await h.client().call('join',{code,name:'Fourth'},400);
 await guest.call('configure',{code,mode:'friends',capacity:6,timer:90},403);g=await host.call('configure',{code,mode:'friends',capacity:12,timer:90});assert.equal(g.capacity,12);assert.equal(g.timer,90);assert.equal(g.mode,'friends');h.store.close();
});
test('idempotent creation and mutations; stale round and match protection',async()=>{
 const h=harness(),c=Array.from({length:3},h.client);const body={name:'Host',mode:'classic',capacity:3,timer:20,requestId:'fixed_create_request'};
 let g=await c[0].call('create',body),again=await c[0].call('create',body);assert.equal(g.code,again.code);const code=g.code;
 await c[1].call('join',{code,name:'B'});await c[2].call('join',{code,name:'C'});g=await c[0].call('start',{code,requestId:'fixed_start_request'});const match=g.matchId;
 assert.equal((await c[0].call('start',{code,requestId:'fixed_start_request'})).matchId,match);
 await c[0].call('skip',{code,expectedRound:1},409);await c[0].call('skip',{code,matchId:'old-match'},409);
 await c[0].call('skip',{code,requestId:'fixed_skip_request'});h.advance(1001);await c[0].call('next',{code,requestId:'fixed_next_request'});g=await c[0].call('next',{code,requestId:'fixed_next_request'});assert.equal(g.round,1);h.store.close();
});
test('request boundary: CSRF, malformed body, oversized body, anonymous access, safe internal errors',async()=>{
 const h=harness();const req=(body,origin='https://evil.example')=>new Request('http://localhost:3000/api/game',{method:'POST',headers:{Origin:origin},body});
 assert.equal((await h.handler(req('{}'))).status,403);assert.equal((await h.handler(req('{broken','http://localhost:3000'))).status,400);assert.equal((await h.handler(req('x'.repeat(4097),'http://localhost:3000'))).status,413);
 const g=await h.client().call('create',{name:'A',mode:'friends',capacity:3,timer:45});await h.client().call('poll',{code:g.code},401);
 const fail=createHandler(()=>{throw Error('SECRET DATABASE TOKEN')});const r=await fail(req('{"action":"poll"}','http://localhost:3000'));assert.equal(r.status,503);assert(!(await r.text()).includes('SECRET'));h.store.close();
});
test('SQLite persists across process-style reopening and CAS rejects stale writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'misprint-'));const file=join(dir,'room.sqlite');const s=sqliteStore(file);assert(await s.create('ABC234','{}',Date.now()));const row=await s.get('ABC234');assert(await s.cas('ABC234',row.version,'{"phase":"voting"}',Date.now()));assert.equal(await s.cas('ABC234',row.version,'bad',Date.now()),false);s.close();const s2=sqliteStore(file);assert.equal(JSON.parse((await s2.get('ABC234')).data).phase,'voting');s2.close();rmSync(dir,{recursive:true});
});
test('expired rooms are inaccessible; create rate limits are enforced',async()=>{
 const h=harness(),c=h.client();const g=await c.call('create',{name:'A',mode:'classic',capacity:3,timer:45});h.advance(86400001);await c.call('poll',{code:g.code},404);for(let i=0;i<20;i++)await c.call('create',{name:'A',mode:'classic',capacity:3,timer:45});await c.call('create',{name:'A',mode:'classic',capacity:3,timer:45},429);h.store.close();
});
