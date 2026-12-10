// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js (edge);
// api/access.js (Node) calls mintSession('full') after a correct one-time email code.
// Two tiers:
//   cv   · /6/research/cv/  every project, a title and one line. Opened with the shared code:
//          the button on /middenstrook links to /6/research/?code=<shared code>, the gate reads
//          the query and fills in the field, the visitor presses Enter.
//   full · everything under /6/research. Opened with RESEARCH_GATE_PASSWORD, or with a one-time
//          code mailed to an address the rules at admin.corvus.gent/research allow.
// Sessions last 12 hours and are HMACs with a server-only secret. The shared code is stored as a
// sha256 only; change it with RESEARCH_CODE_HASH = sha256('lab6code:' + code) and update the button.
import { next } from '@vercel/functions';

const COOKIE = 'lab6_research';
const PATH = '/6/research';
const CV_PATH = PATH + '/cv';
const SESSION_SECONDS = 12 * 60 * 60;
const DEFAULT_CODE_HASH = '95c26a0c6e912cd6031c6cfd3af856a2cacae90c0977f830d0ce2c8280d627a9';
const encoder = new TextEncoder();
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const bytesToHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  // Keep the Origin header on local form submissions without sending a referrer off-site.
  'Referrer-Policy': 'same-origin',
  'Vary': 'Cookie',
};
const html = (body, status = 200) => new Response(body, {
  status, headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
});
const settings = () => ({
  password: process.env.RESEARCH_GATE_PASSWORD,
  secret: process.env.RESEARCH_GATE_SESSION_SECRET || process.env.REDIS_IDENTITY_SEED,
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

const NOTES = {
  wrong: ['#ff8c8c', 'Incorrect password or code.'],
  code: ['#9be29b', 'Your code is filled in. Press Enter.'],
};
const page = (note = '', code = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · Research · Corvus</title><meta property="og:title" content="Lab 6 · Research"><meta property="og:description" content="Private research from Corvus Lab 6. Ask for the word."><meta name="theme-color" content="#060509">
<style>html{background:#060509;color:#efe7d2;font:15px system-ui,sans-serif;min-height:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:420px;width:100%}p.d{font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6);margin:0 0 22px}h1{font:italic 400 clamp(26px,4vw,40px) Georgia,serif;margin:0 0 10px}p.s{color:rgba(239,231,210,.6);margin:0 0 26px;line-height:1.5}
form{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}input{background:#120d1d;border:1px solid #2c1f45;border-radius:999px;color:#efe7d2;padding:12px 18px;font:15px ui-monospace,monospace;min-width:0;flex:1 1 200px;outline:none}input:focus{border-color:#ffd76a}
button{background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 20px;font-weight:600;cursor:pointer}button.g{background:transparent;color:#ffd76a;border:1px solid #2c1f45}.w{font:12px ui-monospace,monospace;margin:14px 0 0;min-height:1em}
[hidden]{display:none!important}#unlock-code{margin-top:10px}hr{border:0;border-top:1px solid #1c1430;margin:34px 0}#unlock-status{color:#9be29b;font:13px ui-monospace,monospace;min-height:1em;margin:12px 0 0}a{color:rgba(239,231,210,.5)}</style>
<main><p class="d">LAB · 6</p><h1>The research room.</h1><p class="s">Papers, experiments and the secret sauce behind Corvus.<br>Private for now.</p>
<form method="post" action="${PATH}"><input name="key" type="password" autocomplete="current-password" aria-label="password or code" placeholder="code"${code ? ` value="${code}"` : ' autofocus'} required><button${code ? ' autofocus' : ''}>Enter</button></form><p class="w"${note ? ` style="color:${NOTES[note][0]}"` : ''}>${note ? NOTES[note][1] : ''}</p>
<script>if(location.search)history.replaceState(null,'',location.pathname)</script>
<hr><p class="s">On the list? Get a one-time code by email to read everything.</p>
<form id="unlock-email"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required><button class="g">Send me a code</button></form>
<form id="unlock-code" hidden><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" aria-label="six-digit code" placeholder="6-digit code" required><button class="g">Verify code</button></form>
<p id="unlock-status" role="status"></p>
<script src="/js/site/lab6-unlock.js" defer></script>
<p class="s" style="margin-top:30px;font-size:12px"><a href="/research/middenstrook">public research</a> · <a href="/">corvus.gent</a></p></main></html>`;

export async function researchGate(request) {
  const url = new URL(request.url);
  const env = settings();
  const now = Math.floor(Date.now() / 1000);
  const path = url.pathname.replace(/\/$/, '');
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/)
    .find(value => value.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const tier = await sessionTier(cookie, now, env);

  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return html('Forbidden', 403);
    if (path === PATH + '/logout') return go(PATH + '/', sessionCookie('', 0));
    if (path !== PATH) return html('Method not allowed', 405);
    if (!env.secret) return html('Research access is temporarily unavailable.', 503);

    let input;
    if (request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
      && Number(request.headers.get('content-length')) <= 1024) {
      try { input = (await request.formData()).get('key'); } catch { /* Invalid form data. */ }
    }
    if (typeof input === 'string' && input && input.length <= 200) {
      if (env.password && await passwordMatches(input, env.password)) return go(PATH + '/', await mintSession('full', env, now));
      if (await isSharedCode(input, env.codeHash)) {
        return tier === 'full' ? go(PATH + '/') : go(CV_PATH + '/', await mintSession('cv', env, now));
      }
    }
    return html(page('wrong'), 401);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') return html('Method not allowed', 405);
  if (tier === 'full') return next({ headers: privateHeaders });
  if (tier === 'cv') return path === CV_PATH || path.startsWith(CV_PATH + '/') ? next({ headers: privateHeaders }) : go(CV_PATH + '/');
  const code = url.searchParams.get('code');
  return html(code && await isSharedCode(code, env.codeHash) ? page('code', code.trim()) : page());
}
