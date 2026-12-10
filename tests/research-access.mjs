import assert from 'node:assert/strict';
import {createClient} from 'redis';

process.env.SESSION_SECRET = 'local-research-fixture';
const target = 'redis://127.0.0.1:16380/15';
const client = createClient({url: target, socket: {reconnectStrategy: false}});
await client.connect();
assert.equal(await client.dbSize(), 0, 'Use an empty, disposable Redis DB');
const store = args => client.sendCommand(args.map(String));
const {parseRules, evaluate, requestCode, verifyCode, createAdminHandler, RULES_KEY} = await import('../api/_research-access.js');
const {recordActivity, recentActivity, labLimit} = await import('../api/_lab6-activity.js');

const guest = 'guest@example.test';
const internal = 'fixture@corvus.gent';
const outsider = 'other@example.test';
const allowed = parseRules('@*.example.test\n!blocked@child.example.test');
assert.equal(evaluate(allowed.rules, 'one@child.example.test').allowed, true);
assert.equal(evaluate(allowed.rules, 'blocked@child.example.test').allowed, false);
const messages = [];
const send = async (email, code) => messages.push({email, code});
const res = () => ({headers: {}, setHeader(k,v){this.headers[k]=v}, status(n){this.code=n;return this}, json(body){this.body=body;return this}});
const admin = createAdminHandler({store, isOwner: req => req.owner});
const get = (owner = true) => invoke({method:'GET', owner});
const action = (action, data = {}, origin = 'https://corvus.gent') =>
  invoke({method:'POST', owner:true, headers:{origin}, body:{action, ...data}});
async function invoke(req) {
  const response = res();
  await admin(req, response);
  assert.equal(response.headers['Cache-Control'],'no-store');
  return response;
}
try {
  assert.equal((await get(false)).code,401);
  assert.equal((await action('issue', {}, 'https://other.invalid')).code,403);
  assert.equal(await requestCode(guest,{store,send}),false);
  const {redeemInvite} = await import('../api/_lab6-invites.js');
  const first = (await action('issue')).body;
  assert.equal((await get()).body.invites[0].id,first.id);
  assert.equal((await get()).body.invites[0].code,undefined);
  assert.equal(await redeemInvite(first.code,store),true);
  assert.equal(await redeemInvite(first.code,store),false);
  const second = (await action('issue')).body;
  assert.equal((await action('revoke',{id:second.id})).body.removed,true);
  assert.equal(await redeemInvite(second.code,store),false);
  const third = (await action('issue')).body;
  assert.equal(await redeemInvite(third.code,store,third.expires),false);
  assert.ok(!(await store(['ZRANGE','lab6:guests','0','-1'])).includes(third.code));

  assert.equal(await requestCode(internal,{store,send,channel:'internal'}),true);
  assert.match(messages.at(-1).code,/^\d{6}$/);
  assert.equal(await verifyCode(outsider,messages.at(-1).code,{store}),false);
  assert.equal(await verifyCode(internal,messages.at(-1).code,{store}),true);
  assert.equal(await verifyCode(internal,messages.at(-1).code,{store}),false);
  assert.equal(await requestCode(internal,{store,send}),true);
  const valid = messages.at(-1).code;
  const wrong = valid === '000000' ? '111111' : '000000';
  for(let i=0;i<5;i++) assert.equal(await verifyCode(internal,wrong,{store}),false);
  assert.equal(await verifyCode(internal,valid,{store}),false);
  for(let i=0;i<3;i++) assert.equal(await requestCode(internal,{store,send}),true);
  assert.equal(await requestCode(internal,{store,send}),false);
  await action('crew',{enabled:false});
  assert.equal(await verifyCode(internal,messages.at(-1).code,{store}),false);
  assert.equal(await requestCode(internal,{store,send,channel:'internal'}),false);
  assert.equal((await action('save',{rules:guest})).code,400);
  assert.equal((await action('save',{rules:'@example.test'})).code,200);
  assert.equal(await store(['GET',RULES_KEY]),'@example.test');
  assert.equal((await action('test',{email:guest})).body.allowed,true);
  await recordActivity('opened',store);
  assert.equal((await recentActivity(store))[0].counts.opened,1);
  const keys = await store(['KEYS','lab6:*']);
  const activity = keys.find(key=> key.startsWith('lab6:activity:'));
  assert.ok(Number(await store(['TTL',activity])) > 89 * 86400);
  assert.ok(!JSON.stringify(keys).includes(guest));
  assert.equal(await labLimit('test','site',1,60,store),true);
  assert.equal(await labLimit('test','site',1,60,store),false);
  console.log('Lab 6: one-time passes, five-attempt limit, manual invite and crew controls, anonymous activity.');
} finally {
  await client.flushDb();
  await client.disconnect();
}
