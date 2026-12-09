// Lab 6 full access by email. An address on the list gets a sign-in link that opens the
// whole research room (research-gate.js verifies it at /6/research/enter). The reply is
// the same for every address, so the form never reveals who is on the list.
// The list holds sha256("lab6-full:" + address) only. Add people without a commit through
// RESEARCH_FULL_EMAILS in Vercel env (comma-separated addresses).
import crypto from 'node:crypto';
import {redis} from './_redis.js';
import {LINK_TTL, mintLink} from '../research-gate.js';

const FULL = new Set([
  '906b15a70a69a7d545a883127fc47959d1e8ee0318f8d0f098c72aa6802766a3', // UGent professor, Dec 2026
]);
const digest = email => crypto.createHash('sha256').update('lab6-full:' + email).digest('hex');

export function hasFullAccess(email, env = process.env) {
  const address = String(email || '').trim().toLowerCase();
  const extra = String(env.RESEARCH_FULL_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return FULL.has(digest(address)) || extra.includes(address);
}

export async function sendFullAccessLink(email, {store = redis, send = mail, origin = 'https://corvus.gent', now = Date.now()} = {}) {
  const address = String(email || '').trim().toLowerCase();
  if (!hasFullAccess(address)) return false;
  // At most five links per address per day, whoever asks.
  const key = 'lab6:mail:' + digest(address).slice(0, 32) + ':' + new Date(now).toISOString().slice(0, 10);
  const n = Number(await store(['INCR', key]));
  if (n === 1) await store(['EXPIRE', key, '90000']);
  if (n > 5) return false;
  const token = await mintLink(address, now);
  if (!token) return false;
  await send(address, `${origin}/6/research/enter?t=${token}`);
  return true;
}

async function mail(to, link) {
  if (!process.env.RESEND_API_KEY) throw new Error('mail not configured');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      from: process.env.LOGIN_FROM || 'corvus <login@corvus.gent>',
      to: [to],
      subject: 'Your link to the Lab 6 research room',
      text: `Open the full research room:\n${link}\n\nThe link works for ${LINK_TTL / 60} minutes and keeps you signed in on that browser for 30 days. Didn't ask for it? Ignore this mail.\n\n— Gabriel · Corvus Lab 6`,
    }),
  });
  if (!r.ok) throw new Error('mail failed');
}
