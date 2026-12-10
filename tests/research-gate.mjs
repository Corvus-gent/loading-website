import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
process.env.RESEARCH_INVITE_SECRET = 'research-gate-local-test';
process.env.RESEARCH_GATE_HASH = createHash('sha256').update('lab6research:local-word').digest('hex');
delete process.env.RESEARCH_CODE_HASH;
const {researchGate, cookieFor, isSharedCode} = await import('../research-gate.js');
const PUBLIC_HASH = 'b9bced1d8c56354b52472c38f433d30900be6495033e0a62b4161c65facacf0e';
const SHARED = 'genghis6gabe';
const req = (path, init = {}) => new Request('https://corvus.gent' + path, init);
const post = (key, cookie) => req('/6/research', {method: 'POST', body: new URLSearchParams({key}), headers: cookie ? {cookie: 'lab6_research=' + cookie} : {}});
const cookieOf = r => r.headers.get('set-cookie')?.match(/lab6_research=([^;]+)/)?.[1];
const as = (cookie, path) => researchGate(req(path, {headers: {cookie: 'lab6_research=' + cookie}}));

// The /middenstrook button: /6/research/?code=genghis6gabe fills in the field.
const button = (await import('node:fs')).readFileSync(new URL('../public/middenstrook.html', import.meta.url), 'utf8');
assert.ok(button.includes(`href="/6/research/?code=${SHARED}"`), 'button carries the code in its URL');
let r = await researchGate(req(`/6/research/?code=${SHARED}`));
let body = await r.text();
assert.ok(body.includes(`value="${SHARED}"`) && body.includes('Your code is filled in'));
assert.ok(body.includes('history.replaceState'), 'code leaves the address bar');
assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
assert.equal(r.headers.get('cache-control'), 'private, no-store');
// A wrong code in the URL is never shown back.
for (const bad of ['nope', '"><script>alert(1)</script>']) {
  body = await (await researchGate(req('/6/research/?code=' + encodeURIComponent(bad)))).text();
  assert.ok(!body.includes('value="') && !body.includes('<script>alert'));
}

// Shared code → overview tier only.
r = await researchGate(post(SHARED));
assert.equal(r.status, 303);
assert.equal(r.headers.get('location'), '/6/research/cv/');
const cv = cookieOf(r);
assert.match(cv, /^cv\./);
assert.equal(await as(cv, '/6/research/cv/'), undefined, 'overview is served');
r = await as(cv, '/6/research/');
assert.equal(r.status, 303);
assert.equal(r.headers.get('location'), '/6/research/cv/', 'full room stays closed');

// Password → full; the shared code never downgrades a full session.
r = await researchGate(post('local-word'));
assert.equal(r.headers.get('location'), '/6/research/');
const full = cookieOf(r);
assert.match(full, /^full\./);
assert.equal(await as(full, '/6/research/'), undefined);
assert.equal(await as(full, '/6/research/cv/'), undefined);
assert.match(cookieOf(await researchGate(post(SHARED, full))), /^full\./);
assert.equal((await researchGate(post('wrong-word'))).status, 401);
assert.equal(await isSharedCode(' genghis6gabe '), true);
assert.equal(await isSharedCode('Genghis6gabe'), false);

// The cookie the email-code API sets opens the full room.
const apiCookie = (await cookieFor('full')).match(/lab6_research=([^;]+)/)[1];
assert.equal(await as(apiCookie, '/6/research/'), undefined);
assert.match(await cookieFor('full'), /Path=\/6\/research; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax/);

// Forged cookies fail: the public hash, a re-labelled tier, a made-up signature.
for (const forged of [PUBLIC_HASH, 'full.' + cv.slice(3), 'full.' + 'A'.repeat(22), 'cv.' + 'A'.repeat(22)]) {
  r = await as(forged, '/6/research/');
  assert.equal(r.status, 200);
  assert.ok((await r.text()).includes('name="key"'));
}

// A new shared code ends old overview sessions; a new secret ends everything.
process.env.RESEARCH_CODE_HASH = createHash('sha256').update('lab6code:another').digest('hex');
assert.equal((await as(cv, '/6/research/cv/'))?.status, 200);
assert.equal(await as(full, '/6/research/'), undefined, 'full sessions survive a code change');
delete process.env.RESEARCH_CODE_HASH;
process.env.RESEARCH_INVITE_SECRET = 'rotated';
assert.equal((await as(full, '/6/research/'))?.status, 200);
delete process.env.RESEARCH_INVITE_SECRET; delete process.env.REDIS_PRIVACY_SEED;
assert.equal((await researchGate(post(SHARED))).status, 503, 'no secret: closed, not open');
console.log('research gate: ?code fills the field, shared code → overview, password → full, forged cookies rejected, code change and secret rotation end sessions');
