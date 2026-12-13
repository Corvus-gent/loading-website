// Run in a separate process with Node 24. Both Blob and Resend are mocked.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {registerHooks} from 'node:module';

let data = null, version = 0, conflicts = 0, outage = '';
const now = Date.now();
let clock = now;
Date.now = () => clock;
const check = (name, opts) => {
  assert.equal(name, 'week/ibc-admin-v1.json');
  assert.equal(opts.access, 'private');
  assert.equal(opts.token, 'mock-private');
};
class Conflict extends Error {}
globalThis.ibcMock = {
  BlobPreconditionFailedError: Conflict,
  async get(name, opts) {
    check(name, opts);
    assert.equal(opts.useCache, false);
    assert.equal(opts.headers['Accept-Encoding'], 'identity');
    if (outage === 'read') throw Error('mock read failed');
    if (data === null) return null;
    return {stream: JSON.stringify(data), blob: {etag: outage === 'etag' ? undefined : String(version)}};
  },
  async put(name, raw, opts) {
    check(name, opts);
    assert.equal(opts.addRandomSuffix, false);
    if (outage === 'write') throw Error('mock write failed');
    if (outage === 'conflicts' || (data !== null && opts.ifMatch !== String(version))) {
      conflicts++;
      throw new Conflict();
    }
    if (data === null) assert.equal(opts.allowOverwrite, false);
    data = JSON.parse(raw);
    version++;
  },
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@vercel/blob' && context.parentURL?.endsWith('/api/_week-store.js')) {
      const fixture = 'export const {get, put, BlobPreconditionFailedError} = globalThis.ibcMock;';
      return {url: 'data:text/javascript,' + encodeURIComponent(fixture), shortCircuit: true};
    }
    return next(specifier, context);
  },
});

const email = 'admin@example.invalid';
const password = randomBytes(24).toString('hex');
const bridge = randomBytes(32).toString('base64url');
Object.assign(process.env, {
  VERCEL_ENV: 'production', IBC_ADMIN_EMAILS: email + ', manager@example.invalid',
  IBC_ADMIN_BRIDGE: bridge, ADMIN_PASSWORD: password, RESEND_API_KEY: 'mock',
  WEEK_BLOB_READ_WRITE_TOKEN: 'mock-private', REDIS_MAINTENANCE: '1',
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
const request = async () => {
  const result = await call('request', credentials);
  assert.equal(result.status, 200);
  assert.match(result.challenge, /^[A-Za-z0-9_-]{43}$/);
  return {challenge: result.challenge, code: sent.at(-1)};
};
assert.deepEqual(await call('ready'), success);
assert.equal(version, 1);
for (outage of ['read', 'write', 'etag', 'conflicts']) {
  assert.equal((await call('ready')).status, 503);
}
assert.equal(version, 1);
assert.equal(conflicts, 5);
outage = '';
conflicts = 0;
assert.equal((await call('ready', {}, {headers: {}})).status, 401);
assert.equal((await call('ready', {}, {headers: {...headers, origin: 'https://example.invalid'}})).status, 401);
assert.equal((await call('ready', {}, {method: 'GET'})).status, 405);
assert.equal((await call('ready', {}, {headers: {...headers, 'content-type': 'text/plain'}})).status, 415);
for (const [name, invalid] of Object.entries({
  VERCEL_ENV: 'preview', IBC_ADMIN_BRIDGE: 'short', IBC_ADMIN_EMAILS: '*',
  ADMIN_PASSWORD: '', RESEND_API_KEY: '', WEEK_BLOB_READ_WRITE_TOKEN: ''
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
const [stored] = data.challenges;
assert.equal(stored.until - clock, 180000);
assert.ok(!JSON.stringify(data).includes(email));
assert.ok(!JSON.stringify(data).includes(password));
assert.match(stored.otp, /^[a-f0-9]{64}$/);
assert.match(stored.owner, /^[a-f0-9]{64}$/);
assert.ok(!JSON.stringify(data).includes(first.challenge));
outage = 'write';
assert.equal((await call('verify', first)).status, 503);
assert.equal(data.sessions.length, 0);
outage = '';
const results = await Promise.all([call('verify', first), call('verify', first)]);
assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
const session = results.find(r => r.session).session;
assert.match(session, /^[A-Za-z0-9_-]{43}$/);
assert.equal(conflicts, 1);
assert.equal(data.sessions.length, 1);
assert.equal(data.challenges.length, 0);
assert.ok(!JSON.stringify(data).includes(session));
assert.equal(data.sessions[0].until - clock, 28800000);
outage = 'read';
assert.equal((await call('session', {session})).status, 503);
outage = '';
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
clock += 180000;
assert.equal((await call('verify', third)).status, 401);
assert.equal((await call('request', credentials)).status, 429);
assert.equal(sent.length, 3);

clock += 900000;
mailOnline = false;
assert.equal((await call('request', credentials)).status, 503);
assert.equal(data.challenges.length, 0);
clock += 900000;
for (let n = 0; n < 8; n++) assert.equal((await call('request', {email, password: 'wrong'})).status, 401);
assert.equal((await call('request', credentials)).status, 429);

clock += 900000;
mailOnline = true;
for (let i = 0; i < 30; i++) {
  assert.equal((await call('request', {email: i + '@example.invalid', password})).status, 401);
}
assert.equal((await call('request', credentials)).status, 429);
assert.equal(data.rates.length, 31);
clock += 900000;
const last = await request();
const finalLogin = await call('verify', last);
assert.equal(finalLogin.status, 200);
await call('ready');
assert.equal((await call('session', {session: finalLogin.session})).status, 200);
clock += 28800000;
assert.equal((await call('session', {session: finalLogin.session})).status, 401);
assert.deepEqual(await call('ready'), success);
assert.deepEqual(data, {rates: [], challenges: [], sessions: []});
console.log('PASS: private Blob CAS, concurrent OTP, isolation, expiry, logout, failure handling and rate limits.');
