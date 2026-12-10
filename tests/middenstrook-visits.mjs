import assert from 'node:assert/strict';
import {createClient} from 'redis';
process.env.REDIS_URL = 'redis://127.0.0.1:16380/6';
process.env.SESSION_SECRET = 'middenstrook-local-test';
const client = createClient({url: process.env.REDIS_URL, socket: {reconnectStrategy: false}});
await client.connect();
assert.equal(await client.dbSize(), 0, 'empty local test DB only');
const store = args => client.sendCommand(args.map(String));
const {createVisitsHandler, visitStats} = await import('../api/_middenstrook-visits.js');
const {countDay} = await import('../api/_visitor-counts.js');
const res = () => ({headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }, end() { return this; }});
const now = Date.now(), day = countDay(now);
const handle = createVisitsHandler({store, ready: () => true, now: () => now});
const post = (event, ip, extra = {}) => ({method: 'POST', body: {event}, headers: {origin: 'https://corvus.gent', 'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0', ...extra}});
try {
  for (const ip of ['198.51.100.1', '198.51.100.1', '198.51.100.2', '198.51.100.3']) { const r = res(); await handle(post('view', ip), r); assert.equal(r.code, 204); }
  await handle(post('research', '198.51.100.2'), res());
  await handle(post('research', '198.51.100.2'), res());
  let r = res(); await handle({method: 'GET', headers: {}}, r);
  assert.equal(r.code, 200);
  assert.deepEqual({...r.body, week: undefined}, {people: 3, today: 3, views: 4, research: {people: 1, clicks: 2}, week: undefined});
  assert.equal(r.body.week.length, 7);
  assert.deepEqual(r.body.week.at(-1), [day, 3]);
  assert.match(r.headers['Cache-Control'], /s-maxage=30/);

  // Each handler represents a different cold instance sharing only Redis.
  const codec = await import('../api/_eye-snapshot.js');
  await client.del('middenstrook:eye:v1:' + day);
  let sample, publishes = 0;
  const cold = () => createVisitsHandler({store, ready:()=>true, now:()=>now, archive:()=>true,
    save:async fields=>{ publishes++; sample=codec.encodeSnapshot(fields); }, enqueue:()=>{}});
  const replies = await Promise.all(Array.from({length:20}, async () => {
    const reply = res(); await cold()({method:'GET'}, reply); return reply;
  }));
  assert.equal(publishes,1);
  for (const reply of replies) assert.deepEqual(reply.body,r.body);
  const fields = codec.decodeSnapshot(sample);
  assert.deepEqual(codec.statsFromFields(fields),r.body);
  assert.throws(()=>codec.decodeSnapshot(sample.slice(0,-1)));
  for (const age of [59000,60000]) {
    const fallback = createVisitsHandler({ready:()=>false, now:()=>now+age,
      archive:()=>true,load:async()=>({fields})});
    const reply=res();await fallback({method:'GET'},reply);
    assert.equal(reply.code,age===59000?200:503);
    const write=res();await fallback(post('view','unknown'),write);assert.equal(write.code,503);
  }
  console.log('20 independent handlers, 1 aggregate refresh; snapshot bytes',sample.length,'public JSON bytes',Buffer.byteLength(JSON.stringify(r.body)));
  // Bots, other origins, extra fields and other methods count nothing.
  r = res(); await handle(post('view', '198.51.100.9', {'user-agent': 'Twitterbot/1.0'}), r); assert.equal(r.code, 204);
  r = res(); await handle({...post('view', '198.51.100.9'), headers: {origin: 'https://evil.test'}}, r); assert.equal(r.code, 403);
  for (const body of [{event: 'view', ip: 'x'}, {event: 'click'}, [], null]) { r = res(); await handle({...post('view', '198.51.100.9'), body}, r); assert.equal(r.code, 400); }
  r = res(); await handle({...post('view', '198.51.100.9'), method: 'PUT'}, r); assert.equal(r.code, 405);
  assert.equal((await visitStats(store, now)).views, 4);

  // No IP, hash or header is stored anywhere readable; daily keys expire.
  for (const key of await client.keys('*')) {
    assert.ok(key.startsWith('middenstrook:'));
    if (/:(?:views|people):\d{4}-/.test(key) || key.includes(':limit:')) assert.ok(await client.ttl(key) > 0, key + ' expires');
    const type = await client.type(key);
    const raw = type === 'string' ? await client.get(key) : '';
    assert.ok(!raw.includes('198.51.100'), key);
  }
  r = res(); await createVisitsHandler({store, ready: () => false})({method: 'GET', headers: {}}, r); assert.equal(r.code, 503);
  console.log('middenstrook visits: people/today/views/research counts, bot/origin/schema rejection, nothing personal stored, daily keys expire');
} finally {
  await client.flushDb();
  await client.disconnect();
}
process.exit(0);
