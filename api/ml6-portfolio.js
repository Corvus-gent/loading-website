import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { redis } from './_redis.js';
import { rateLimit } from './_privacy.js';
import { sessionSecret } from './_secrets.js';
import { flightScript } from './_ml6/flight.js';
import { confirm, gate, page, route } from './_ml6/view.js';

const origin = 'https://corvus.gent';
const cookie = 'ml6_portfolio';
const sessionAge = 7 * 86400;
const tokenAge = 15 * 60;
const cookieFlags = `; Path=${route}; HttpOnly; Secure; SameSite=Lax`;
const tokenPattern = /^[a-f0-9]{64}$/;
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const digest = value => createHash('sha256').update(value).digest('hex');
const sign = value => createHmac('sha256', sessionSecret()).update('ml6-portfolio:' + value).digest('hex');
const match = (left, right) => tokenPattern.test(left) && tokenPattern.test(right) &&
  timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
const flightHash = createHash('sha256').update(flightScript).digest('base64');
const approvedDomain = email => email.split('@')[1] === 'ml6.eu';

function sessionValid(header = '') {
  const value = header.split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!value) return false;
  const [exp, nonce, mac, extra] = value.split('.');
  return extra === undefined && /^\d{10}$/.test(exp) && Number(exp) > Date.now() / 1000 &&
    /^[a-f0-9]{32}$/.test(nonce) && match(mac, sign(exp + '.' + nonce));
}

function go(res, age = sessionAge) {
  const body = Math.floor(Date.now() / 1000 + age) + '.' + randomBytes(16).toString('hex');
  res.setHeader('Set-Cookie', `${cookie}=${age ? body + '.' + sign(body) : ''}${cookieFlags}; Max-Age=${age}`);
  res.setHeader('Location', route);
  return res.status(303).end();
}

async function sendEmail(to, subject, text, replyTo) {
  if (!process.env.RESEND_API_KEY) throw new Error('Mail service unavailable');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.LOGIN_FROM || 'Corvus <login@corvus.gent>', to: [to], subject, text, reply_to: replyTo }),
  });
  if (!response.ok) throw new Error('Mail delivery failed');
}

async function requestAccess(email) {
  const key = 'ml6:request:' + sign(email);
  if (!await rateLimit(key, 1, 120)) return;
  let tokenKey;
  try {
    if (!approvedDomain(email)) {
      await sendEmail('gabriel@corvus.gent', 'ML6 portfolio access request',
        `${email} requested access. To approve, share your portfolio access code with them.`, email);
      return;
    }
    const token = randomBytes(32).toString('hex');
    tokenKey = 'ml6:token:' + digest(token);
    await redis(['SET', tokenKey, 'ml6.eu', 'EX', String(tokenAge)]);
    await sendEmail(email, 'Open Gabriel’s ML6 research portfolio',
      `Open ${origin}${route}?verify=${token} and confirm access. The link expires in 15 minutes. You can ignore this email if you did not request it.`);
  } catch (error) {
    await redis(tokenKey ? ['DEL', key, tokenKey] : ['DEL', key]).catch(() => {});
    throw error;
  }
}

const consume = "if redis.call('GET',KEYS[1]) ~= 'ml6.eu' then return 0 end redis.call('DEL',KEYS[1]); return 1";

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'sha256-${flightHash}'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);
  const respond = (status, notice) => res.status(status).send(gate(notice));

  try {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const token = new URL(req.url, origin).searchParams.get('verify');
      if (token) return tokenPattern.test(token) ? res.status(200).send(confirm(token)) : respond(400, 'This verification link is invalid.');
      if (!sessionValid(req.headers.cookie)) return respond(200);
      const content = process.env.ML6_PORTFOLIO_HTML;
      if (!content) return respond(503, 'The portfolio is temporarily unavailable.');
      return res.status(200).send(page(content, true));
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, HEAD, POST');
      return respond(405, 'This method is unavailable.');
    }

    const siteHost = process.env.VERCEL_ENV === 'production' ? 'corvus.gent' : req.headers.host;
    if (req.headers.host !== siteHost || req.headers.origin !== 'https://' + siteHost ||
      !String(req.headers['content-type']).startsWith('application/x-www-form-urlencoded')) {
      return respond(403, 'Open the portfolio page and try again.');
    }

    const fields = req.body && typeof req.body === 'object'
      ? req.body
      : Object.fromEntries(new URLSearchParams(req.body || ''));
    if (fields.action === 'logout') return go(res, 0);
    const address = String(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    if (!await rateLimit('ml6:attempts:' + sign(address), 15, 600)) return respond(429, 'Too many attempts. Try again in a few minutes.');

    if (fields.action === 'code') {
      const code = typeof fields.code === 'string' ? fields.code.trim() : '';
      const expected = process.env.ML6_PORTFOLIO_CODE_HASH || '';
      return code.length <= 128 && match(digest(code), expected) ? go(res) : respond(401, 'That access code is incorrect.');
    }
    if (fields.action === 'email') {
      const email = typeof fields.email === 'string' ? fields.email.trim().toLowerCase() : '';
      if (email.length > 254 || !emailPattern.test(email)) return respond(400, 'Enter a valid work email address.');
      if (!await rateLimit('ml6:mail-budget', 20, 3600)) return respond(429, 'The email request limit was reached. Try again later.');
      await requestAccess(email);
      const notice = approvedDomain(email)
        ? 'Check your ML6 inbox for a verification link.'
        : 'Your request was sent to Gabriel for review.';
      return respond(200, notice);
    }
    if (fields.action === 'confirm') {
      const token = typeof fields.token === 'string' ? fields.token : '';
      const valid = tokenPattern.test(token) && Number(await redis(['EVAL', consume, '1', 'ml6:token:' + digest(token)])) === 1;
      return valid ? go(res) : respond(401, 'This link has expired or was already used. Request a new one below.');
    }
    return respond(400, 'Choose an access option below.');
  } catch {
    return respond(503, 'Access is temporarily unavailable. Please try again later.');
  }
}
