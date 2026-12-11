// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js (edge);
// api/access.js (Node) calls mintSession('full') after a correct one-time email code.
// Two tiers:
//   cv   · /6/research/cv/  every project, a title and one line. Opened with the shared code:
//          a separately shared link supplies the code. The gate validates and fills the field.
//   full · everything under /6/research. Opened with RESEARCH_GATE_PASSWORD on /research, or with a one-time
//          code mailed to an address the rules at admin.corvus.gent/research allow.
// Sessions last 12 hours and are HMACs with a server-only secret. The shared code is stored as a
// sha256 only; change it with RESEARCH_CODE_HASH = sha256('lab6code:' + code).
import { next } from '@vercel/functions';
import {doorPage} from './js/site/lab6/door-page.js';

const COOKIE = 'lab6_research';
const PATH = '/6/research';
const PASSWORD_PATH = '/research';
const CV_PATH = PATH + '/cv';
const SESSION_SECONDS = 12 * 60 * 60;
const DEFAULT_CODE_HASH = '95c26a0c6e912cd6031c6cfd3af856a2cacae90c0977f830d0ce2c8280d627a9';
const encoder = new TextEncoder();
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const bytesToHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Vary': 'Cookie',
};
const html = (body, status = 200) => new Response(body, {
  status, headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
});
const settings = () => ({
  password: process.env.RESEARCH_GATE_PASSWORD,
  secret: process.env.RESEARCH_GATE_SESSION_SECRET || process.env.REDIS_IDENTITY_SEED,
  sharedCodeEnabled: Boolean(process.env.RESEARCH_CODE_HASH),
  codeHash: (process.env.RESEARCH_CODE_HASH || DEFAULT_CODE_HASH).trim().toLowerCase(),
});

async function equalDigests(input, expected) {
  const [a, b] = await Promise.all([digest(input), digest(expected)]);
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0;
}
const passwordMatches = (input, password) => equalDigests(input, password);
export async function isSharedCode(input, codeHash = settings().codeHash) {
  if (typeof input !== 'string' || !input || input.length > 200) return false;
  return equalDigests(bytesToHex(await digest('lab6code:' + input.trim())), codeHash);
}

// Full sessions keep the original key, so people signed in before this change stay signed in.
// Overview sessions are tied to the shared code: change the code and they end.
async function signingKey(tier, { secret, password, codeHash }) {
  const material = tier === 'full' ? ['lab6-research-session-v1', secret, password] : ['lab6-research-cv-v1', secret, codeHash];
  return crypto.subtle.importKey('raw', await digest(JSON.stringify(material)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
const sessionCookie = (value, maxAge) => `${COOKIE}=${value}; Path=${PATH}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export async function mintSession(tier, env = settings(), now = Math.floor(Date.now() / 1000)) {
  if (!env.secret || (tier === 'full' && !env.password)) return null;
  const body = (now + SESSION_SECONDS) + '.' + bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const signed = tier === 'full' ? body : 'cv.' + body;
  const signature = await crypto.subtle.sign('HMAC', await signingKey(tier, env), encoder.encode(signed));
  return sessionCookie(signed + '.' + bytesToHex(new Uint8Array(signature)), SESSION_SECONDS);
}

async function sessionTier(cookie, now, env) {
  const match = /^(cv\.)?(\d{10})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(cookie || '');
  if (!match || !env.secret) return null;
  const [, cv, expires, nonce, signature] = match;
  const tier = cv ? 'cv' : 'full';
  if (tier === 'full' && !env.password) return null;
  if (Number(expires) <= now || Number(expires) > now + SESSION_SECONDS) return null;
  const mac = Uint8Array.from(signature.match(/../g), byte => parseInt(byte, 16));
  const ok = await crypto.subtle.verify('HMAC', await signingKey(tier, env), mac, encoder.encode((cv || '') + expires + '.' + nonce));
  return ok ? tier : null;
}

const go = (location, cookie) => new Response(null, { status: 303, headers: {
  ...privateHeaders, Location: location, ...(cookie ? { 'Set-Cookie': cookie } : {}),
} });

function gatePage(note='', code='', status=200, manual=false) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; ');
  return new Response(doorPage(note, code, nonce, manual), {status, headers: {
    ...privateHeaders,
    'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'strict-origin',
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
  }});
}

export async function researchGate(request) {
  const url = new URL(request.url);
  const env = settings();
  const now = Math.floor(Date.now() / 1000);
  const path = url.pathname.replace(/\/$/, '');
  const manual = path === PASSWORD_PATH;
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/)
    .find(value => value.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const tier = await sessionTier(cookie, now, env);

  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return html('Forbidden', 403);
    if (path === PATH + '/logout') return go(PATH + '/', sessionCookie('', 0));
    if (path !== PATH && !manual) return html('Method not allowed', 405);
    if (!env.secret) return html('Research access is temporarily unavailable.', 503);

    let input;
    if (request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
      && Number(request.headers.get('content-length')) <= 1024) {
      try { input = (await request.formData()).get('key'); } catch { /* Invalid form data. */ }
    }
    if (typeof input === 'string' && input && input.length <= 200) {
      if (!manual && env.sharedCodeEnabled && await isSharedCode(input, env.codeHash)) {
        return tier === 'full' ? go(PATH + '/') : go(CV_PATH + '/', await mintSession('cv', env, now));
      }
      if (manual && env.password && await passwordMatches(input, env.password)) return go(PATH + '/', await mintSession('full', env, now));
    }
    return gatePage(manual ? 'wrong' : 'link', '', 401, manual);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') return html('Method not allowed', 405);
  if (manual) return tier === 'full' ? go(PATH + '/') : gatePage('', '', 200, true);
  if (tier === 'full') return next({ headers: privateHeaders });
  if (tier === 'cv') return path === CV_PATH || path.startsWith(CV_PATH + '/') ? next({ headers: privateHeaders }) : go(CV_PATH + '/');
  const code = url.searchParams.get('code');
  return code && env.sharedCodeEnabled && await isSharedCode(code, env.codeHash)
    ? gatePage('code', code.trim()) : gatePage(code ? 'link' : '');
}
