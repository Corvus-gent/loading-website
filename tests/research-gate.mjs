import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
process.env.RESEARCH_GATE_PASSWORD = 'local-word';
process.env.RESEARCH_GATE_SESSION_SECRET = 'research-gate-local-test';
delete process.env.RESEARCH_CODE_HASH;
const {researchGate, mintSession, isSharedCode} = await import('../research-gate.js');
const SHARED = 'harbour-test-code';
process.env.RESEARCH_CODE_HASH = createHash('sha256').update('lab6code:' + SHARED).digest('hex');
const req = (path, init = {}) => new Request('https://corvus.gent' + path, init);
const form = (key, cookie, path = '/6/research') => req(path, {method: 'POST', body: new URLSearchParams({key}), headers: {'content-type': 'application/x-www-form-urlencoded', 'content-length': '40', ...(cookie ? {cookie: 'lab6_research=' + cookie} : {})}});
const cookieOf = r => r.headers.get('set-cookie')?.match(/lab6_research=([^;]+)/)?.[1];
const as = (cookie, path) => researchGate(req(path, {headers: {cookie: 'lab6_research=' + cookie}}));
const served = r => r.headers.get('x-middleware-next') === '1';

// Public links open the gate without passing a live credential.
const page = readFileSync(new URL('../public/middenstrook.html', import.meta.url), 'utf8');
assert.ok(page.includes('href="/6/research/"'));
assert.ok(!page.includes('href="/6/research/?code='));
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
assert.ok(!vercel.redirects.some(r => r.source === '/research' || r.source === '/research/'));
const manualPage = await (await researchGate(req('/research/'))).text();
assert.match(manualPage, /action="\/research"/);
assert.match(manualPage, /autocomplete="current-password"/);
const barePage = await (await researchGate(req('/6/research/'))).text();
assert.match(barePage, /href="\/research"/);
assert.doesNotMatch(barePage, /name="key"/);

// The gate reads the query, fills in the field and strips it from the address bar.
let r = await researchGate(req(`/6/research/?code=${SHARED}`));
let body = await r.text();
assert.ok(body.includes(`value="${SHARED}"`) && body.includes('Your word is ready'));
assert.match(body, /name="key" type="password"/);
assert.match(r.headers.get('content-security-policy'), /script-src 'nonce-[A-Za-z0-9+/]+' 'strict-dynamic'/);
assert.equal(r.headers.get('referrer-policy'), 'strict-origin');
assert.match(body, /readonly value=/);
assert.match(body, /data-reveal-word/);
assert.equal(r.headers.get('cache-control'), 'private, no-store');
for (const bad of ['nope', '"><script>alert(1)</script>']) {
  body = await (await researchGate(req('/6/research/?code=' + encodeURIComponent(bad)))).text();
  assert.ok(!/<input id="word"[^>]* value=/.test(body) && !body.includes('<script>alert'), 'wrong codes are never shown back');
}

// Shared code → overview only.
r = await researchGate(form(SHARED));
assert.equal(r.headers.get('location'), '/6/research/cv/');
const cv = cookieOf(r);
assert.match(cv, /^cv\.\d{10}\./);
assert.ok(served(await as(cv, '/6/research/cv/')));
r = await as(cv, '/6/research/');
assert.equal(r.status, 303);
assert.equal(r.headers.get('location'), '/6/research/cv/');

// Password → full (same cookie format as before, so live sessions survive); code never downgrades it.
assert.equal((await researchGate(form('local-word'))).status, 401);
assert.equal((await researchGate(form(SHARED, undefined, '/research'))).status, 401);
r = await researchGate(form('local-word', undefined, '/research'));
assert.equal(r.headers.get('location'), '/6/research/');
const full = cookieOf(r);
assert.match(full, /^\d{10}\.[0-9a-f]{32}\.[0-9a-f]{64}$/);
assert.ok(served(await as(full, '/6/research/')) && served(await as(full, '/6/research/cv/')));
r = await researchGate(form(SHARED, full));
assert.equal(r.headers.get('location'), '/6/research/');
assert.equal(r.headers.get('set-cookie'), null);
assert.equal((await researchGate(form('wrong-word'))).status, 401);
assert.equal((await researchGate(req('/6/research', {method: 'POST', body: 'key=local-word', headers: {'content-type': 'application/x-www-form-urlencoded', 'content-length': '14', origin: 'https://evil.test'}}))).status, 403);
assert.equal(await isSharedCode(' ' + SHARED + ' '), true);
assert.equal(await isSharedCode(SHARED.toUpperCase()), false);

// The cookie the email-code API sets opens the full room.
const api = (await mintSession('full')).match(/lab6_research=([^;]+)/)[1];
assert.ok(served(await as(api, '/6/research/')));

// Forged cookies fail: a cv cookie relabelled as full, made-up signatures, expired sessions.
const now = Math.floor(Date.now() / 1000);
for (const forged of [cv.slice(3), 'cv.' + full, `${now + 100}.${'a'.repeat(32)}.${'b'.repeat(64)}`]) {
  r = await as(forged, '/6/research/');
  assert.equal(r.status, 200);
  assert.ok((await r.text()).includes('href="/research"'));
}
const old = (await mintSession('full', undefined, now - 13 * 3600)).match(/lab6_research=([^;]+)/)[1];
assert.equal((await as(old, '/6/research/')).status, 200, '12-hour sessions end');

// A new shared code ends overview sessions only; a new secret ends everything.
process.env.RESEARCH_CODE_HASH = createHash('sha256').update('lab6code:another').digest('hex');
assert.equal((await as(cv, '/6/research/cv/')).status, 200);
assert.ok(served(await as(full, '/6/research/')));
delete process.env.RESEARCH_CODE_HASH;
assert.equal((await researchGate(form(SHARED))).status, 401);
process.env.RESEARCH_GATE_SESSION_SECRET = 'rotated';
assert.equal((await as(full, '/6/research/')).status, 200);
delete process.env.RESEARCH_GATE_SESSION_SECRET; delete process.env.REDIS_IDENTITY_SEED;
assert.equal((await researchGate(form(SHARED))).status, 503, 'no secret: closed, not open');
console.log('research gate: ?code fills the field, shared code → overview, password or email code → full, forged/expired cookies rejected, rotation ends sessions');
