import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.SESSION_SECRET = 'ml6-test-session';
process.env.ML6_TEST_REST_API_URL = 'https://redis.test';
process.env.ML6_TEST_REST_API_TOKEN = 'local-test';
process.env.RESEND_API_KEY = 'mail-test';
process.env.ML6_PORTFOLIO_CODE_HASH = createHash('sha256').update('test-code').digest('hex');
process.env.ML6_PORTFOLIO_HTML = '<h1>Private research content</h1>';
process.env.VERCEL_ENV = 'production';

const tokens = new Set();
const counters = new Map();
const emails = [];
globalThis.fetch = async (target, options) => {
  const values = JSON.parse(options.body);
  if (new URL(target).hostname === 'api.resend.com') {
    emails.push(values);
    return Response.json({ id: 'mail-test' });
  }
  assert.equal(new URL(target).hostname, 'redis.test');
  const [command, scriptOrKey, , scriptKey] = values;
  if (command === 'SET') {
    assert.equal(values[3], 'EX');
    tokens.add(scriptOrKey);
    return Response.json({ result: 'OK' });
  }
  if (scriptOrKey.includes("redis.call('INCR'")) {
    const next = (counters.get(scriptKey) || 0) + 1;
    counters.set(scriptKey, next);
    return Response.json({ result: next });
  }
  assert.equal(command, 'EVAL');
  return Response.json({ result: Number(tokens.delete(scriptKey)) });
};

const { default: handler } = await import('../api/ml6-portfolio.js');
const { route } = await import('../api/_ml6/view.js');

async function call(method = 'GET', { body, cookie, url = route, origin = 'https://corvus.gent' } = {}) {
  const result = { headers: {} };
  const res = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.status = code; return this; },
    send(value) { result.body = value; },
    end() {},
  };
  await handler({ method, url, body, headers: { cookie, origin, host: 'corvus.gent',
    'content-type': 'application/x-www-form-urlencoded' } }, res);
  return result;
}

const guest = await call();
assert.equal(guest.status, 200);
assert.match(guest.body, /Request access/);
assert.doesNotMatch(guest.body, /Private research content/);
assert.equal(guest.headers['Cache-Control'], 'private, no-store');
assert.equal((await call('POST', { body: { action: 'code', code: 'wrong' } })).status, 401);
assert.equal((await call('POST', { body: { action: 'code', code: 'test-code' }, origin: 'https://example.test' })).status, 403);

const code = await call('POST', { body: { action: 'code', code: 'test-code' } });
assert.equal(code.status, 303);
assert.equal(code.headers.Location, route);
assert.match(code.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Lax/);
const cookie = code.headers['Set-Cookie'].split(';')[0];
assert.match((await call('GET', { cookie })).body, /Private research content/);
assert.doesNotMatch((await call('GET', { cookie: cookie + 'a' })).body, /Private research content/);

const asked = await call('POST', { body: { action: 'email', email: ' Engineer@ML6.EU ' } });
assert.match(asked.body, /Check your ML6 inbox/);
assert.deepEqual(emails[0].to, ['engineer@ml6.eu']);
const verification = emails[0].text.match(/verify=([a-f0-9]{64})/)[1];
assert.match((await call('GET', { url: route + '?verify=' + verification })).body, /Verify email and open portfolio/);
assert.equal(tokens.size, 1, 'GET must leave the token for a human to confirm');
const confirmed = await call('POST', { body: { action: 'confirm', token: verification } });
assert.equal(confirmed.status, 303);
assert.equal((await call('POST', { body: { action: 'confirm', token: verification } })).status, 401);

const manual = await call('POST', { body: { action: 'email', email: 'a@ml6.eu.example.test' } });
assert.match(manual.body, /sent to Gabriel for review/);
assert.deepEqual(emails[1].to, ['gabriel@corvus.gent']);
assert.equal(emails[1].reply_to, 'a@ml6.eu.example.test');
assert.equal(tokens.size, 0);

const logout = await call('POST', { cookie, body: { action: 'logout' } });
assert.match(logout.headers['Set-Cookie'], /Max-Age=0/);
console.log('ML6 portfolio access checks passed');
