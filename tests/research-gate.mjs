import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
process.env.RESEARCH_INVITE_SECRET = 'research-gate-local-test';
process.env.RESEARCH_GATE_HASH = createHash('sha256').update('lab6research:local-word').digest('hex');
const {researchGate, mintInvite, inviteValid, mintLink, linkValid} = await import('../research-gate.js');
const {hasFullAccess, sendFullAccessLink} = await import('../api/_research-mail.js');
const PUBLIC_HASH = 'b9bced1d8c56354b52472c38f433d30900be6495033e0a62b4161c65facacf0e';
const req = (path, init = {}) => new Request('https://corvus.gent' + path, init);
const post = key => req('/6/research', {method: 'POST', body: new URLSearchParams({key})});
const cookieOf = r => r.headers.get('set-cookie')?.match(/lab6_research=([^;]+)/)?.[1];
const as = (cookie, path) => researchGate(req(path, {headers: {cookie: 'lab6_research=' + cookie}}));

// The /middenstrook button: a fresh, expiring code in the query, never the password.
let r = await researchGate(req('/6/research/invite'));
assert.equal(r.status, 303);
const location = r.headers.get('location');
assert.match(location, /^\/6\/research\/\?code=v1\.[0-9a-z]+\.[A-Za-z0-9_-]{22}$/);
const code = new URL(location, 'https://corvus.gent').searchParams.get('code');
assert.equal(r.headers.get('cache-control'), 'private, no-store');
assert.equal((await researchGate(req('/6/research/invite', {method: 'POST'}))).status, 405);

// The gate arrives with the field filled in and strips the code from the address bar.
r = await researchGate(req(location));
let body = await r.text();
assert.ok(body.includes(`value="${code}"`) && body.includes('Your code is filled in'));
assert.ok(body.includes('history.replaceState'));
assert.equal(r.headers.get('referrer-policy'), 'no-referrer');

// Enter with the code: the overview tier only.
r = await researchGate(post(code));
assert.equal(r.status, 303);
assert.equal(r.headers.get('location'), '/6/research/cv/');
const cv = cookieOf(r);
assert.match(cv, /^cv\./);
assert.equal(await as(cv, '/6/research/cv/'), undefined, 'overview is served');
r = await as(cv, '/6/research/');
assert.equal(r.status, 303);
assert.equal(r.headers.get('location'), '/6/research/cv/', 'full room stays closed');
assert.equal((await as(cv, '/6/research/invite')).headers.get('location'), '/6/research/cv/');

// The password opens everything; a code never downgrades a full session.
r = await researchGate(post('local-word'));
assert.equal(r.headers.get('location'), '/6/research/');
const full = cookieOf(r);
assert.match(full, /^full\./);
assert.equal(await as(full, '/6/research/'), undefined);
assert.equal(await as(full, '/6/research/cv/'), undefined);
r = await researchGate(req('/6/research', {method: 'POST', body: new URLSearchParams({key: code}), headers: {cookie: 'lab6_research=' + full}}));
assert.match(cookieOf(r), /^full\./);
assert.equal((await researchGate(post('wrong-word'))).status, 401);

// Forged cookies fail: the public hash, a re-labelled tier, a made-up signature.
for (const forged of [PUBLIC_HASH, 'full.' + cv.slice(3), 'full.' + 'A'.repeat(22)]) {
  r = await as(forged, '/6/research/');
  assert.equal(r.status, 200);
  assert.ok((await r.text()).includes('name="key"'));
}

// Forged, tampered and expired codes fail; expired links say so; nothing is reflected.
const tampered = code.slice(0, -1) + (code.at(-1) === 'A' ? 'B' : 'A');
for (const bad of [tampered, 'v1.zzzzzz.' + 'A'.repeat(22), '<script>', '']) assert.equal(await inviteValid(bad), false);
const old = await mintInvite(Date.now() - 21 * 60 * 1000);
assert.equal(await inviteValid(old), false);
assert.equal(await inviteValid(await mintInvite(Date.now() + 10 * 60 * 1000)), false, 'no codes from the future');
body = await (await researchGate(req('/6/research/?code=' + encodeURIComponent(old)))).text();
assert.ok(body.includes('expired') && !body.includes(old));
body = await (await researchGate(req('/6/research/?code=' + encodeURIComponent('"><script>alert(1)</script>')))).text();
assert.ok(!body.includes('<script>alert'));
assert.equal((await researchGate(post(old))).status, 401);

// Full access by email: only listed addresses get a link; the link opens the full room.
assert.equal(hasFullAccess('Ruben.Verborgh@UGent.be '), true);
assert.equal(hasFullAccess('someone@ugent.be'), false);
assert.equal(hasFullAccess('extra@lab.test', {RESEARCH_FULL_EMAILS: 'a@b.test, extra@lab.test'}), true);
const sent = [], counts = new Map();
const store = async ([cmd, key]) => cmd === 'INCR' ? counts.set(key, (counts.get(key) || 0) + 1).get(key) : 1;
const send = async (to, link) => sent.push([to, link]);
assert.equal(await sendFullAccessLink('someone@ugent.be', {store, send}), false);
assert.equal(await sendFullAccessLink('ruben.verborgh@ugent.be', {store, send}), true);
assert.equal(sent.length, 1);
assert.equal(sent[0][0], 'ruben.verborgh@ugent.be');
const link = new URL(sent[0][1]);
assert.equal(link.origin + link.pathname, 'https://corvus.gent/6/research/enter');
r = await researchGate(req(link.pathname + link.search));
assert.equal(r.headers.get('location'), '/6/research/');
assert.match(cookieOf(r), /^full\./);
for (let i = 0; i < 6; i++) await sendFullAccessLink('ruben.verborgh@ugent.be', {store, send});
assert.equal(sent.length, 5, 'five links per address per day');
const stale = await mintLink('ruben.verborgh@ugent.be', Date.now() - 31 * 60 * 1000);
assert.equal(await linkValid(stale), false);
r = await researchGate(req('/6/research/enter?t=' + stale));
assert.equal(r.status, 410);
assert.ok((await r.text()).includes('email link has expired'));
assert.equal(await linkValid(link.searchParams.get('t').replace(/.$/, c => c === 'A' ? 'B' : 'A')), false);

// A new secret voids every code, link and session.
process.env.RESEARCH_INVITE_SECRET = 'rotated';
assert.equal(await inviteValid(code), false);
assert.equal(await linkValid(link.searchParams.get('t')), false);
assert.equal((await as(full, '/6/research/'))?.status, 200);
console.log('research gate: expiring invite → overview tier, password or mail link → full, forged cookies/codes rejected, 5 mails/day, rotation voids all');
