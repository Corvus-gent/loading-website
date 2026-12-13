// Server-to-server only. No dashboard cookie or ordinary Corvus login grants IBC access.
import {createHash, createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto';
import {connected, redis} from './_redis.js';
import {sendCode} from './_login-mail.js';

const namespace = 'ibc-admin:v1:';
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const sha = value => createHash('sha256').update(value).digest();
const equal = (actual, expected) => typeof actual === 'string' && timingSafeEqual(sha(actual), sha(expected));
const normalize = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
const validAddress = email => email.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email);

// Fixed windows are incremented atomically and never prolonged by rejected attempts.
const count = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], 900) end
return n`;
async function allowed(key, limit) {
  const n = Number(await redis(['EVAL', count, '1', namespace + 'rate:' + key]));
  if (!Number.isSafeInteger(n) || n < 1) throw Error('counter unavailable');
  return n <= limit;
}

// Consume before creating a session. Concurrent correct submissions cannot both win.
const consume = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then redis.call('DEL', KEYS[1]); return 0 end
local entry = cjson.decode(raw)
if entry.otp == ARGV[1] then redis.call('DEL', KEYS[1]); return entry.owner end
entry.attempts = entry.attempts + 1
if entry.attempts >= 3 then redis.call('DEL', KEYS[1]); return -1 end
redis.call('SET', KEYS[1], cjson.encode(entry), 'PX', ttl)
return 0`;

export default async function ibcAdmin(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const fail = status => res.status(status).json({ok: false});
  const ok = () => res.status(200).json({ok: true});
  if (req.method !== 'POST') return fail(405);
  const bridge = process.env.IBC_ADMIN_BRIDGE || '';
  if (process.env.VERCEL_ENV !== 'production' || bridge.trim().length < 32) return fail(503);
  if (req.headers.origin || !equal(req.headers.authorization, 'Bearer ' + bridge)) return fail(401);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return fail(415);

  const password = process.env.ADMIN_PASSWORD || '';
  const emails = (process.env.IBC_ADMIN_EMAILS || '').split(',').map(normalize);
  if (!connected() || !password.trim() || !process.env.RESEND_API_KEY?.trim() || !emails.every(validAddress)) return fail(503);
  const mac = (purpose, value) => createHmac('sha256', bridge).update(namespace + purpose + ':' + value).digest('hex');
  // No raw address, code or session token in Redis. Password rotation also revokes access.
  const owner = email => mac('owner', JSON.stringify([email, password]));
  const authorized = id => emails.some(email => equal(id, owner(email)));
  const {action, email, password: supplied, challenge, code, session} = req.body || {};

  try {
    if (action === 'ready') {
      const probe = await redis(['EVAL', "return redis.call('SET', KEYS[1], '1', 'EX', 30)", '1', namespace + 'ready']);
      return probe === 'OK' ? ok() : fail(503);
    }
    if (action === 'request') {
      const address = normalize(email);
      const mailbox = mac('mailbox', address);
      if (!await allowed('all', 30) || !await allowed('login:' + mailbox, 8)) return fail(429);
      if (!equal(supplied, password) || !emails.includes(address)) return fail(401);
      if (!await allowed('send:' + mailbox, 3)) return fail(429);

      const id = token();
      const digits = String(randomInt(1000000)).padStart(6, '0');
      const key = namespace + 'challenge:' + mac('challenge', id);
      const entry = {owner: owner(address), otp: mac('otp', id + ':' + digits), attempts: 0};
      if (await redis(['SET', key, JSON.stringify(entry), 'EX', '180', 'NX']) !== 'OK') return fail(503);
      try { await sendCode(address, digits); }
      catch { await redis(['DEL', key]); return fail(503); }
      return res.status(200).json({challenge: id});
    }
    if (action === 'verify') {
      if (!validToken(challenge)) return fail(401);
      const key = namespace + 'challenge:' + mac('challenge', challenge);
      const digits = typeof code === 'string' && /^\d{6}$/.test(code) ? code : 'invalid';
      const id = await redis(['EVAL', consume, '1', key, mac('otp', challenge + ':' + digits)]);
      if (id === -1 || id === '-1') return fail(429);
      if (!authorized(id)) return fail(401);
      const value = token();
      const stored = await redis(['SET', namespace + 'session:' + mac('session', value), id, 'EX', '28800', 'NX']);
      return stored === 'OK' ? res.status(200).json({session: value}) : fail(503);
    }
    if (action === 'session' || action === 'logout') {
      if (!validToken(session)) return action === 'logout' ? ok() : fail(401);
      const key = namespace + 'session:' + mac('session', session);
      if (action === 'logout') {
        await redis(['DEL', key]);
        return ok();
      }
      return authorized(await redis(['GET', key])) ? ok() : fail(401);
    }
    return fail(400);
  } catch {
    return fail(503);
  }
}
