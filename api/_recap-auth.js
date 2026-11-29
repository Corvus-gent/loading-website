import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readRecord, writeRecord } from './_week-store.js';

const cookie = '__Host-corvus-recap';
const duration = 86400;
const secret = () => process.env.RECAP_ADMIN_SECRET;
const hash = value => createHash('sha256').update(value).digest();
const sign = value => createHmac('sha256', secret()).update(value).digest('hex');

export function authorized(req) {
  if (!secret()) return false;
  const value = (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const match = /^(\d{10})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(value || '');
  if (!match || Number(match[1]) <= Date.now() / 1000) return false;
  return timingSafeEqual(hash(match[3]), hash(sign(`${match[1]}.${match[2]}`)));
}

function setCookie(res, value, age) {
  res.setHeader('Set-Cookie', `${cookie}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`);
}

export async function login(req, res) {
  if (req.body?.action === 'logout') {
    setCookie(res, '', 0);
    return res.status(200).json({ ok: true });
  }
  if (!secret()) return res.status(503).json({ error: 'Recap login has not been configured.' });
  const ip = (req.headers['x-vercel-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const key = 'recap-login-' + sign(ip).slice(0, 32);
  for (let i = 0; i < 4; i++) {
    const { data, etag } = await readRecord(key);
    const attempts = (data?.attempts || []).filter(time => time > now - 15 * 60000);
    if (attempts.length >= 5) return res.status(429).json({ error: 'Try again in 15 minutes.' });
    if (!await writeRecord(key, { attempts: [...attempts, now] }, etag)) continue;
    const supplied = req.body?.secret;
    if (typeof supplied !== 'string' || supplied.length > 4096 || !timingSafeEqual(hash(supplied), hash(secret()))) {
      return res.status(401).json({ error: 'Invalid login.' });
    }
    const token = `${Math.floor(now / 1000) + duration}.${randomBytes(16).toString('hex')}`;
    setCookie(res, token + '.' + sign(token), duration);
    return res.status(200).json({ ok: true });
  }
  return res.status(409).json({ error: 'Retry login.' });
}
