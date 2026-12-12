import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from 'redis';

// The caller provides a disposable Redis database. Refuse existing data.
const url = new URL(process.env.KAOLY_TEST_REDIS_URL);
assert.equal(url.protocol, 'redis:');
assert(['localhost', '127.0.0.1'].includes(url.hostname));
assert.match(url.pathname, /^\/(?:[1-9]|1[0-5])$/);
process.env.REDIS_URL = url.href;
delete process.env.REDIS_TLS_URL;
const db = createClient({url:url.href});
await db.connect();
assert.equal(await db.dbSize(), 0, 'Use an empty, disposable Redis database');
const {default: reserve} = await import('../api/kaoly-merch.js');
const origin = 'http://localhost';
const base = {event:'reserve', variant:'A', surface:'collection', visitor:randomUUID(),
  product:'tee', size:'M', name:'Fixture', pickup:'paris', consent:'yes'};
async function request(method, body, native = false) {
  const headers = {origin, host:'localhost', 'content-type':native ? 'application/x-www-form-urlencoded' : 'application/json'};
  let status, data;
  const res = {
    setHeader() {}, status(code) { status = code; return this; },
    json(value) { data = value; }, end() {},
    redirect(code, path) { status = code; data = path; }
  };
  await reserve({method, headers, body}, res);
  return {status, data};
}
try {
  assert.equal((await request('POST', {...base, email:'bad'})).status,400);
  assert.equal((await request('POST', {...base, email:'fixture@example.test', consent:'no'})).status,400);
  const french = new URLSearchParams({...base,product:'hoodie-studio',email:'fr@example.test',language:'fr'});
  assert.deepEqual(await request('POST',french.toString(),true),{status:303,data:'/merch/shop/recu.html'});
  french.set('language','en');
  assert.deepEqual(await request('POST',french.toString(),true),{status:303,data:'/merch/shop/received-en.html'});
  const initial = await request('GET');
  assert.equal(initial.status,200);
  assert.equal(initial.data.stock['hoodie-studio'],null);
  const initialCount = initial.data.stock.tee;
  await db.hSet('kaoly:drop1:counts','used:tee',String(initialCount-1));
  const contenders = ['left@example.test','right@example.test'].map(email=>({...base,email}));
  const results = await Promise.all(contenders.map(b=>request('POST',b)));
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  assert.deepEqual(results.find(r=>r.status===409).data,{error:'sold-out'});
  const winner = contenders[results.findIndex(r=>r.status===201)];
  assert.deepEqual(await request('POST',winner),{status:200,data:{received:true}});
  assert.deepEqual(await request('POST',{...winner,size:'L'}),{status:409,data:{error:'already-requested'}});
  assert.equal((await request('GET')).data.stock.tee,0);
  assert.equal(Number(await db.hGet('kaoly:drop1:counts','used:tee')),initialCount);
  console.log('Reservation forms, consented requests, last unit, retry, conflict and stock passed.');
} finally {
  await db.quit();
}
// The handler keeps a separate process-wide Redis client alive on Vercel.
process.exit(0);
