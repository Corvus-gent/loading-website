import assert from 'node:assert/strict';
process.env.SESSION_SECRET = 'research-access-local-test';
const {parseRules, evaluate, DEFAULT_RULES, requestCode, verifyCode, createAdminHandler, RULES_KEY} = await import('../api/_research-access.js');

// Firewall-style rules.
const rules = parseRules(`# test
@corvus.gent
@*.ugent.be
ruben.verborgh@ugent.be
!intern@corvus.gent   # blocked
`).rules;
const verdict = email => evaluate(rules, email).allowed;
assert.equal(verdict('gabriel@corvus.gent'), true);
assert.equal(verdict('GABRIEL@Corvus.Gent '), true);
assert.equal(verdict('intern@corvus.gent'), false, 'block wins');
assert.equal(verdict('ruben.verborgh@ugent.be'), true);
assert.equal(verdict('someone@ugent.be'), false, '@*.ugent.be is subdomains only');
assert.equal(verdict('a@idlab.ugent.be'), true);
assert.equal(verdict('x@evilcorvus.gent'), false);
assert.equal(verdict('x@corvus.gent.evil.com'), false);
assert.deepEqual(parseRules('corvus.gent\n@@x\nhello').errors.length, 3);
const defaults = parseRules(DEFAULT_RULES);
assert.equal(defaults.errors.length, 0);
assert.equal(evaluate(defaults.rules, 'ruben.verborgh@ugent.be').allowed, true, 'built-in list has the professor (hashed)');
assert.equal(evaluate(defaults.rules, 'gabriel@corvus.gent').allowed, true);
assert.equal(evaluate(defaults.rules, 'random@gmail.com').allowed, false);
assert.ok(!DEFAULT_RULES.includes('verborgh'), 'no plaintext address in the public repo');

// One-time codes: memory store, fake mail.
const {createClient} = await import('redis');
const client = createClient({url:'redis://127.0.0.1:16380/8', socket:{reconnectStrategy:false}});
await client.connect();
assert.equal(await client.dbSize(), 0, 'empty local test DB only');
const store = args => client.sendCommand(args.map(String));
try {
const mails = [];
const send = async (to, code) => mails.push({to, code});
assert.equal(await requestCode('random@gmail.com', {store, send}), false);
assert.equal(mails.length, 0, 'unlisted: no mail');
assert.equal(await requestCode('Ruben.Verborgh@UGent.be', {store, send}), true);
assert.equal(mails[0].to, 'ruben.verborgh@ugent.be');
assert.match(mails[0].code, /^\d{6}$/);
assert.ok(!(await client.keys('*')).some(k => k.includes('ruben') || k.includes('ugent')), 'no address in key names');
assert.ok(!(await client.mGet(await client.keys('*'))).some(v => String(v).includes(mails[0].code)), 'code not stored in clear');
const wrong = mails[0].code === '000000' ? '111111' : '000000';
assert.equal(await verifyCode('ruben.verborgh@ugent.be', wrong, {store}), false);
assert.equal(await verifyCode('someone@else.be', mails[0].code, {store}), false, 'code is bound to the address');
assert.equal((await Promise.all(Array.from({length: 8}, () => verifyCode('ruben.verborgh@ugent.be', mails[0].code, {store})))).filter(Boolean).length, 1);
assert.equal(await verifyCode('ruben.verborgh@ugent.be', mails[0].code, {store}), false, 'one use');
// Five wrong tries burn the code.
await requestCode('ruben.verborgh@ugent.be', {store, send});
const code = mails.at(-1).code, other = code === '123456' ? '654321' : '123456';
for (let i = 0; i < 5; i++) await verifyCode('ruben.verborgh@ugent.be', other, {store});
assert.equal(await verifyCode('ruben.verborgh@ugent.be', code, {store}), false, 'burned after five wrong tries');
// Five mails per address per day.
for (let i = 0; i < 5; i++) await requestCode('ruben.verborgh@ugent.be', {store, send});
assert.equal(mails.length, 5);

// Admin: owner only, saves readable rules, tests addresses.
const res = () => ({headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }});
const logs = async () => [{email: 'ruben.verborgh@ugent.be', at: new Date().toISOString(), topic: 'research-unlocked'}, {email: 'x@y.be', at: new Date().toISOString()}];
let r = res(); await createAdminHandler({store, isOwner: () => false, logs})({method: 'GET', headers: {}}, r); assert.equal(r.code, 401);
const admin = createAdminHandler({store, isOwner: () => true, logs});
r = res(); await admin({method: 'GET', headers: {}}, r);
assert.equal(r.body.custom, false); assert.equal(r.body.events.length, 1, 'only research events');
const origin = {origin: 'https://corvus.gent'};
r = res(); await admin({method: 'POST', headers: origin, body: {action: 'save', rules: '@corvus.gent\nnonsense'}}, r); assert.equal(r.code, 400);
r = res(); await admin({method: 'POST', headers: origin, body: {action: 'save', rules: '@corvus.gent\n!gabriel@corvus.gent'}}, r); assert.equal(r.code, 200);
assert.match(await client.get(RULES_KEY), /^@corvus\.gent\n!sha256:[0-9a-f]{64}$/);
r = res(); await admin({method: 'POST', headers: origin, body: {action: 'test', email: 'gabriel@corvus.gent'}}, r);
assert.equal(r.body.allowed,false);assert.match(r.body.rule,/^!sha256:/);
r = res(); await admin({method: 'POST', headers: {origin: 'https://evil.test'}, body: {action: 'test', email: 'a@b.c'}}, r); assert.equal(r.code, 403);
assert.equal(await requestCode('ruben.verborgh@ugent.be', {store, send, now: Date.now() + 86400000 * 2}), false, 'saved rules replace the built-in list');
console.log('research access: firewall rules, hashed built-in list, one-time codes (bound, single use, 5 tries, 5 mails/day), owner-only admin');

} finally { await client.flushDb(); await client.disconnect(); }
