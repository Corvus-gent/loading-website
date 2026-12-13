// Server-to-server only. No dashboard cookie or ordinary Corvus login grants IBC access.
import {createHash, createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto';
import {readRecord, writeRecord} from './_week-store.js';
import {sendCode} from './_login-mail.js';

const namespace = 'ibc-admin:v1:';
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const sha = value => createHash('sha256').update(value).digest();
const equal = (actual, expected) => typeof actual === 'string' && timingSafeEqual(sha(actual), sha(expected));
const normalize = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
const validAddress = email => email.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email);

const record = 'ibc-admin-v1';
const minute = 60_000;

// Each transaction starts at origin. On conflict, reapply the operation to the
// current state. Never send mail or return tokens before the write commits.
async function change(update) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const {data, etag} = await readRecord(record);
    if ((data === null) !== (etag === null) || (data !== null && !etag)) throw Error('unversioned state');
    const now = Date.now();
    const state = data ?? {rates: [], challenges: [], sessions: []};
    for (const key of ['rates', 'challenges', 'sessions']) {
      state[key] = state[key].filter(item => item.until > now);
    }
    const {status, write = true} = update(state, now);
    if (!write || await writeRecord(record, state, etag)) return status;
  }
  throw Error('storage busy');
}

// The global fixed window bounds growth even with a different address each time.
// Rejected requests cannot extend a window or create new entries after its limit.
function allowed(state, now, key, limit) {
  let rate = state.rates.find(row => row.key === key);
  if (!rate) {
    rate = {key, count: 0, until: now + 15 * minute};
    state.rates.push(rate);
  }
  if (rate.count >= limit) return false;
  rate.count++;
  return true;
}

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
  if (!process.env.WEEK_BLOB_READ_WRITE_TOKEN?.trim() || !password.trim() || !process.env.RESEND_API_KEY?.trim() || !emails.every(validAddress)) return fail(503);
  const mac = (purpose, value) => createHmac('sha256', bridge).update(namespace + purpose + ':' + value).digest('hex');
  // No raw address, code or session token in the private record. Password rotation also revokes access.
  const owner = email => mac('owner', JSON.stringify([email, password]));
  const authorized = id => emails.some(email => equal(id, owner(email)));
  const {action, email, password: supplied, challenge, code, session} = req.body || {};

  try {
    if (action === 'ready') {
      await change(() => ({status: 200}));
      return ok();
    }
    if (action === 'request') {
      const address = normalize(email);
      const mailbox = mac('mailbox', address);
      const id = token();
      const digits = String(randomInt(1000000)).padStart(6, '0');
      const key = mac('challenge', id);
      const status = await change((state, now) => {
        if (!allowed(state, now, 'all', 30)) return {status: 429, write: false};
        if (!allowed(state, now, 'login:' + mailbox, 8)) return {status: 429};
        if (!equal(supplied, password) || !emails.includes(address)) return {status: 401};
        if (!allowed(state, now, 'send:' + mailbox, 3)) return {status: 429};
        state.challenges.push({
          key, owner: owner(address), otp: mac('otp', id + ':' + digits), attempts: 0, until: now + 3 * minute
        });
        return {status: 200};
      });
      if (status !== 200) return fail(status);
      try { await sendCode(address, digits); }
      catch {
        await change(state => {
          state.challenges = state.challenges.filter(row => row.key !== key);
          return {status: 503};
        });
        return fail(503);
      }
      return res.status(200).json({challenge: id});
    }
    if (action === 'verify') {
      if (!validToken(challenge)) return fail(401);
      const key = mac('challenge', challenge);
      const digits = typeof code === 'string' && /^\d{6}$/.test(code) ? code : 'invalid';
      const value = token();
      const status = await change((state, now) => {
        const index = state.challenges.findIndex(row => row.key === key);
        if (index < 0) return {status: 401, write: false};
        const entry = state.challenges[index];
        if (!authorized(entry.owner)) {
          state.challenges.splice(index, 1);
          return {status: 401};
        }
        if (!equal(entry.otp, mac('otp', challenge + ':' + digits))) {
          if (++entry.attempts < 3) return {status: 401};
          state.challenges.splice(index, 1);
          return {status: 429};
        }
        // Consume and issue together so only one concurrent submit can win.
        state.challenges.splice(index, 1);
        state.sessions.push({key: mac('session', value), owner: entry.owner, until: now + 480 * minute});
        return {status: 200};
      });
      return status === 200 ? res.status(200).json({session: value}) : fail(status);
    }
    if (action === 'session' || action === 'logout') {
      if (!validToken(session)) return action === 'logout' ? ok() : fail(401);
      const key = mac('session', session);
      const status = await change(state => {
        const index = state.sessions.findIndex(row => row.key === key);
        if (action === 'logout') {
          if (index >= 0) state.sessions.splice(index, 1);
          return {status: 200, write: index >= 0};
        }
        const valid = index >= 0 && authorized(state.sessions[index].owner);
        return {status: valid ? 200 : 401, write: false};
      });
      return status === 200 ? ok() : fail(status);
    }
    return fail(400);
  } catch {
    return fail(503);
  }
}
