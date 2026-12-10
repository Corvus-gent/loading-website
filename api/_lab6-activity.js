import {redis, upstash} from './_redis.js';
import {Ratelimit} from '@upstash/ratelimit';

const dayKey = (date = Date.now()) => 'lab6:activity:' + new Date(date).toISOString().slice(0, 10);
const retention = 90 * 86400;
const increment = `
local n = redis.call('HINCRBY', KEYS[1], ARGV[1], 1)
if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return n`;

export function recordActivity(event, store = redis) {
  return store(['EVAL', increment, '1', dayKey(), event, String(retention)]);
}

export async function recentActivity(store = redis) {
  const events = ['pass-request', 'opened', 'invite-created', 'invite-used'];
  return Promise.all(Array.from({length: 14}, async (_, index) => {
    const key = dayKey(Date.now() - index * 86400000);
    const counts = await store(['HMGET', key, ...events]);
    return {date: key.slice(-10), counts: Object.fromEntries(events.map((event, i) => [event, Number(counts?.[i]) || 0]))};
  }));
}

const rawLimit = `
local n = redis.call('INCR', KEYS[1])
if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;
const limits = new Map();

export async function labLimit(action, identifier, max, seconds, store = redis) {
  const backend = store === redis ? upstash() : null;
  if (!backend) {
    return Number(await store(['EVAL', rawLimit, '1', `lab6:limit:${action}:${identifier}`, String(seconds)])) <= max;
  }
  if (!limits.has(action)) {
    limits.set(action, new Ratelimit({
      redis: backend,
      limiter: Ratelimit.fixedWindow(max, `${seconds} s`),
      prefix: `lab6:limit:${action}`,
      analytics: false,
      timeout: 0,
    }));
  }
  return (await limits.get(action).limit(identifier)).success;
}
