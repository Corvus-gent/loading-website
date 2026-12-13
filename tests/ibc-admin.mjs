// Run with node tests/ibc-admin.mjs. REDIS_SERVER may point to a local redis-server binary.
// A short-lived loopback Redis and a fetch stub keep tests away from real storage and email.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';

const local = createServer().listen(0, '127.0.0.1');
await once(local, 'listening');
const {port} = local.address();
await new Promise(resolve => local.close(resolve));
const server = spawn(process.env.REDIS_SERVER || 'redis-server', [
  '--bind', '127.0.0.1', '--port', String(port), '--save', '', '--appendonly', 'no',
  '--dir', tmpdir(), '--loglevel', 'notice'
], {stdio: ['ignore', 'pipe', 'ignore']});
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', () => reject(Error('test redis exited')));
    server.stdout.on('data', data => { if (data.toString().includes('Ready to accept connections')) resolve(); });
  });
  const email = 'admin@example.invalid';
  const password = randomBytes(24).toString('hex');
  const bridge = randomBytes(32).toString('base64url');
  Object.assign(process.env, {
    VERCEL_ENV: 'production', IBC_ADMIN_EMAILS: email + ', manager@example.invalid',
    IBC_ADMIN_BRIDGE: bridge, ADMIN_PASSWORD: password, RESEND_API_KEY: 'mock',
    REDIS_URL: 'redis://127.0.0.1:' + port, REDIS_TLS_URL: '', REDIS_MAINTENANCE: '0',
  });
  const sent = [];
  let mailOnline = true;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const mail = JSON.parse(opts.body);
    assert.deepEqual(mail.to, [email]);
    const match = mail.text.match(/^Your code: (\d{6})\n/);
    assert.ok(match);
    sent.push(match[1]);
    return {ok: mailOnline};
  };

  const {default: handler} = await import('../api/auth.js');
  const {redis} = await import('../api/_redis.js');
  const headers = {authorization: 'Bearer ' + bridge, 'content-type': 'application/json; charset=utf-8'};
  async function call(action, data = {}, overrides = {}) {
    const req = {method: 'POST', query: {scope: 'ibc-admin'}, headers, body: {action, ...data}, ...overrides};
    const res = {
      setHeader(name, value) { assert.notEqual(name.toLowerCase(), 'set-cookie'); this.cache = value; },
      status(status) { this.code = status; return this; },
      json(body) { this.body = body; }
    };
    await handler(req, res);
    assert.match(res.cache, /no-store/);
    if (res.code !== 200) assert.deepEqual(res.body, {ok: false});
    return {status: res.code, ...res.body};
  }
  const credentials = {email: email.toUpperCase(), password};
  const success = {status: 200, ok: true};
  const keys = type => redis(['KEYS', 'ibc-admin:v1:' + type + ':*']);
  const ttl = key => redis(['TTL', key]);
  const expire = key => redis(['DEL', key]);
  const clearRates = async () => { for (const key of await keys('rate')) await expire(key); };
  const request = async () => {
    const result = await call('request', credentials);
    assert.equal(result.status, 200);
    assert.match(result.challenge, /^[A-Za-z0-9_-]{43}$/);
    return {challenge: result.challenge, code: sent.at(-1)};
  };
  assert.deepEqual(await call('ready'), success);
  assert.equal((await call('ready', {}, {headers: {}})).status, 401);
  assert.equal((await call('ready', {}, {headers: {...headers, origin: 'https://example.invalid'}})).status, 401);
  assert.equal((await call('ready', {}, {method: 'GET'})).status, 405);
  assert.equal((await call('ready', {}, {headers: {...headers, 'content-type': 'text/plain'}})).status, 415);
  for (const [name, invalid] of Object.entries({
    VERCEL_ENV: 'preview', IBC_ADMIN_BRIDGE: 'short', IBC_ADMIN_EMAILS: '*',
    ADMIN_PASSWORD: '', RESEND_API_KEY: '', REDIS_MAINTENANCE: '1'
  })) {
    const original = process.env[name];
    process.env[name] = invalid;
    assert.equal((await call('ready')).status, 503);
    process.env[name] = original;
  }
  assert.equal((await call('request', {email, password: 'wrong'})).status, 401);
  assert.equal((await call('request', {email: 'other@example.invalid', password})).status, 401);
  assert.equal(sent.length, 0);

  const first = await request();
  const [key] = await keys('challenge');
  assert.ok(await ttl(key) > 170 && await ttl(key) <= 180);
  const stored = JSON.parse(await redis(['GET', key]));
  assert.match(stored.otp, /^[a-f0-9]{64}$/);
  assert.match(stored.owner, /^[a-f0-9]{64}$/);
  assert.ok(!key.includes(first.challenge));
  const results = await Promise.all([call('verify', first), call('verify', first)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  const session = results.find(r => r.session).session;
  assert.match(session, /^[A-Za-z0-9_-]{43}$/);
  const [sessionKey] = await keys('session');
  assert.ok(!sessionKey.includes(session));
  assert.ok(await ttl(sessionKey) > 28790 && await ttl(sessionKey) <= 28800);
  assert.equal((await call('session', {session: first.challenge})).status, 401);
  assert.deepEqual(await call('session', {session}), success);
  process.env.IBC_ADMIN_EMAILS = 'manager@example.invalid';
  assert.equal((await call('session', {session})).status, 401);
  process.env.IBC_ADMIN_EMAILS = email;
  process.env.ADMIN_PASSWORD = password + 'changed';
  assert.equal((await call('session', {session})).status, 401);
  process.env.ADMIN_PASSWORD = password;
  assert.deepEqual(await call('logout', {session}), success);
  assert.equal((await call('session', {session})).status, 401);

  const second = await request();
  const wrong = second.code === '000000' ? '999999' : '000000';
  for (const status of [401, 401, 429]) {
    assert.equal((await call('verify', {...second, code: wrong})).status, status);
  }
  assert.equal((await call('verify', second)).status, 401);
  const third = await request();
  await expire((await keys('challenge'))[0]);
  assert.equal((await call('verify', third)).status, 401);
  assert.equal((await call('request', credentials)).status, 429);
  assert.equal(sent.length, 3);

  await clearRates();
  mailOnline = false;
  assert.equal((await call('request', credentials)).status, 503);
  assert.equal((await keys('challenge')).length, 0);
  await clearRates();
  for (let n = 0; n < 8; n++) assert.equal((await call('request', {email, password: 'wrong'})).status, 401);
  assert.equal((await call('request', credentials)).status, 429);
  console.log('PASS: IBC bridge, configuration, credential checks, isolated mail, OTP limits and replay, TTL, revocation and failures.');
} finally {
  server.kill();
}
