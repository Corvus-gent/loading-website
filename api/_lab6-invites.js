import {createHmac, randomBytes} from 'node:crypto';
import {redis} from './_redis.js';
import {serverSecret} from './_privacy.js';

const key = 'lab6:guests';
const lifetime = 48 * 3600000;
const idPattern = /^[a-f0-9]{24}$/;
const format = /^l6_([a-f0-9]{24})_([A-Za-z0-9_-]{24})$/;
const verifier = invite => createHmac('sha256', serverSecret()).update('lab6:manual-invite:' + invite).digest('hex');

const issue = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if redis.call('ZCARD', KEYS[1]) >= 100 then return 0 end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('PEXPIREAT', KEYS[1], ARGV[2])
return 1`;

const consume = `
local expires = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expires or tonumber(expires) <= tonumber(ARGV[2]) then return 0 end
return redis.call('ZREM', KEYS[1], ARGV[1])`;

export async function createInvite(store = redis, now = Date.now()) {
  const id = randomBytes(12).toString('hex');
  const code = 'l6_' + id + '_' + randomBytes(18).toString('base64url');
  const expires = now + lifetime;
  const added = await store(['EVAL', issue, '1', key, now, expires, id + ':' + verifier(code)]);
  return Number(added) === 1 ? {id, code, expires} : null;
}

export async function currentInvites(store = redis, now = Date.now()) {
  const values = await store(['ZRANGEBYSCORE', key, '(' + now, '+inf', 'WITHSCORES']);
  const list = [];
  for (let i = 0; i < (values ?? []).length; i += 2) {
    list.push({id: values[i].split(':', 1)[0], expires: Number(values[i+1])});
  }
  return list;
}

export async function revokeInvite(id, store = redis) {
  if (typeof id !== 'string' || !idPattern.test(id)) return false;
  const entries = await store(['ZRANGE', key, '0', '-1']);
  const match = entries?.find(entry => entry.startsWith(id + ':'));
  return match ? Number(await store(['ZREM', key, match])) === 1 : false;
}

export async function redeemInvite(code, store = redis, now = Date.now()) {
  const match = typeof code === 'string' && format.exec(code);
  if (!match) return false;
  return Number(await store(['EVAL', consume, '1', key, match[1] + ':' + verifier(code), now])) === 1;
}
