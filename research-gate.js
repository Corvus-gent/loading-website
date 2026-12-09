// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js
// (edge) and, for mail links, from api/_research-mail.js (Node). Two tiers:
//   cv   · /6/research/cv/  overview only. Reached with an invite code: the button on
//          /middenstrook hits /6/research/invite, which mints a code that expires after
//          INVITE_TTL and lands on /6/research/?code=… with the field filled in.
//   full · everything under /6/research. Reached with the password, or with a mail link
//          sent to an address on the full-access list (api/_research-mail.js).
// The password is never stored: only sha256("lab6research:" + password). Change it with
// RESEARCH_GATE_HASH in Vercel env (that wins over DEFAULT_HASH).
// Codes, mail links and the session cookie are HMACs with a server-only secret, so none
// of them can be made from this public repository and none of them contain the password.
// Rotate RESEARCH_INVITE_SECRET to void every code, link and session at once.
const DEFAULT_HASH = 'b9bced1d8c56354b52472c38f433d30900be6495033e0a62b4161c65facacf0e';
const COOKIE = 'lab6_research';
const PATH = '/6/research';
const CV_PATH = PATH + '/cv';
const INVITE_TTL = 20 * 60;
export const LINK_TTL = 30 * 60;
const CODE = /^v1\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/;
const LINK = /^m1\.([0-9a-z]{1,10})\.([a-f0-9]{16})\.([A-Za-z0-9_-]{22})$/;
const SESSION = /^(full|cv)\.([A-Za-z0-9_-]{22})$/;
const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', ...extra } });
const go = (to, extra = {}) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', ...extra } });

// Server-only. Never falls back to a value from this repository.
const gateSecret = () => process.env.RESEARCH_INVITE_SECRET || process.env.REDIS_PRIVACY_SEED || '';
let signer;
async function sign(message) {
  const secret = gateSecret();
  if (!secret) return null;
  if (signer?.secret !== secret) signer = { secret, key: crypto.subtle.importKey('raw', enc.encode('lab6-research-gate:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await signer.key, enc.encode(message)));
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 22);
}
const same = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const fresh = (exp36, ttl, now) => { const left = parseInt(exp36, 36) - now / 1000; return left > 0 && left <= ttl + 60; };

export async function mintInvite(now = Date.now()) {
  const exp = (Math.floor(now / 1000) + INVITE_TTL).toString(36);
  const mac = await sign('invite:v1:' + exp);
  return mac && `v1.${exp}.${mac}`;
}
export async function inviteValid(code, now = Date.now()) {
  const m = CODE.exec(String(code || ''));
  return Boolean(m && fresh(m[1], INVITE_TTL, now) && same(await sign('invite:v1:' + m[1]), m[2]));
}

// Mail links carry a short tag of the address, so a link names who it was sent to.
export const emailTag = async email => (await sha('lab6-mail:' + String(email).trim().toLowerCase())).slice(0, 16);
export async function mintLink(email, now = Date.now()) {
  const exp = (Math.floor(now / 1000) + LINK_TTL).toString(36), tag = await emailTag(email);
  const mac = await sign(`link:v1:${exp}:${tag}`);
  return mac && `m1.${exp}.${tag}.${mac}`;
}
export async function linkValid(token, now = Date.now()) {
  const m = LINK.exec(String(token || ''));
  return Boolean(m && fresh(m[1], LINK_TTL, now) && same(await sign(`link:v1:${m[1]}:${m[2]}`), m[3]));
}

// Without a secret the gate keeps its old cookie (full only) so nobody is locked out.
async function cookieFor(tier, hash) {
  const mac = await sign(`session:v2:${tier}:${hash}`);
  return mac ? `${tier}.${mac}` : hash;
}
async function tierOf(cookie, hash) {
  const m = SESSION.exec(cookie || '');
  if (m) return same(await sign(`session:v2:${m[1]}:${hash}`), m[2]) ? m[1] : null;
  return !gateSecret() && same(cookie, hash) ? 'full' : null;
}
const enter = async (tier, hash) => go(tier === 'full' ? PATH + '/' : CV_PATH + '/', {
  'Set-Cookie': `${COOKIE}=${await cookieFor(tier, hash)}; Path=${PATH}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
});

const NOTES = {
  wrong: ['#ff8c8c', 'not this word.'],
  code: ['#9be29b', 'Your code is filled in. Press Enter.'],
  expired: ['#ff8c8c', 'That link has expired. Go back and press the button again.'],
  'mail-expired': ['#ff8c8c', 'That email link has expired. Ask for a new one below.'],
};
const page = (note = '', code = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · Research · Corvus</title><meta property="og:title" content="Lab 6 · Research"><meta property="og:description" content="Private research from Corvus Lab 6. Ask for the word."><meta name="theme-color" content="#060509">
<style>html{background:#060509;color:#efe7d2;font:15px system-ui,sans-serif;min-height:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:420px;width:100%}p.d{font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6);margin:0 0 22px}h1{font:italic 400 clamp(26px,4vw,40px) Georgia,serif;margin:0 0 10px}p.s{color:rgba(239,231,210,.6);margin:0 0 26px;line-height:1.5}
form{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}input{background:#120d1d;border:1px solid #2c1f45;border-radius:999px;color:#efe7d2;padding:12px 18px;font:15px ui-monospace,monospace;min-width:0;flex:1 1 200px;outline:none}input:focus{border-color:#ffd76a}
button{background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 20px;font-weight:600;cursor:pointer}button.g{background:transparent;color:#ffd76a;border:1px solid #2c1f45}.w{font:12px ui-monospace,monospace;margin:14px 0 0;min-height:1em}
hr{border:0;border-top:1px solid #1c1430;margin:34px 0}#ok{color:#9be29b;font:13px ui-monospace,monospace;min-height:1em;margin:12px 0 0}a{color:rgba(239,231,210,.5)}#ok a{color:inherit}</style>
<main><p class="d">LAB · 6</p><h1>The research room.</h1><p class="s">Papers, experiments and the secret sauce behind Corvus.<br>Private for now.</p>
<form method="post" action="${PATH}"><input name="key" type="password" autocomplete="current-password" aria-label="password or code" placeholder="password"${code ? ` value="${code}"` : ' autofocus'} required><button${code ? ' autofocus' : ''}>Enter</button></form><p class="w"${note ? ` style="color:${NOTES[note][0]}"` : ''}>${note ? NOTES[note][1] : ''}</p>
<script>if(location.search)history.replaceState(null,'',location.pathname)</script>
<hr><p class="s">Full access goes by email. If your address is on the list, a sign-in link arrives within a minute. If not, Gabe reads every request.</p>
${MAIL_FORM}
<p class="s" style="margin-top:30px;font-size:12px"><a href="/">corvus.gent</a></p></main></html>`;

// Shared with /6/research/cv/: one email field that either mails a link or files a request.
export const MAIL_FORM = `<form id="req"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required><button class="g">Send me a link</button></form>
<p id="ok" role="status"><span id="request-message"></span><span id="request-fallback" hidden> Email <a href="mailto:hello@corvus.gent?subject=Lab%206%20research%20access%20request">hello@corvus.gent</a> to request access.</span></p>
<script>
(() => {
const form = document.getElementById('req'), status = document.getElementById('ok');
const message = document.getElementById('request-message'), fallback = document.getElementById('request-fallback'), button = form.querySelector('button');
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true; fallback.hidden = true; status.style.color = '';
  message.textContent = 'Sending…';
  try {
    const response = await fetch('/api/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.elements.email.value, topic: 'research' }) });
    if (response.status === 429) { status.style.color = '#ff8c8c'; message.textContent = 'Too many requests. Try again later.'; return; }
    if (!response.ok) throw new Error('Request failed');
    message.textContent = 'Done. Check your inbox: if this address has full access, the link is there. Otherwise Gabe will reply.';
    form.reset();
  } catch {
    status.style.color = '#ff8c8c'; message.textContent = 'The form could not send your request.'; fallback.hidden = false;
  } finally { button.disabled = false; }
});
})();
</script>`;

export async function researchGate(request) {
  const url = new URL(request.url);
  if (!/^\/6\/research(?:\/|$)/.test(url.pathname)) return;
  const hash = (process.env.RESEARCH_GATE_HASH || DEFAULT_HASH).trim().toLowerCase();
  const path = url.pathname.replace(/\/$/, '');
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const tier = await tierOf(cookie, hash);

  if (path === PATH + '/invite') {                 // the button on /middenstrook
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    if (tier) return go(tier === 'full' ? PATH + '/' : CV_PATH + '/');
    const code = await mintInvite();
    return go(PATH + '/' + (code ? '?code=' + code : ''));
  }
  if (path === PATH + '/enter') {                  // the link in the access mail
    if (await linkValid(url.searchParams.get('t'))) return enter('full', hash);
    return tier === 'full' ? go(PATH + '/') : html(page('mail-expired'), 410);
  }
  if (request.method === 'POST' && path === PATH) {
    let key = '';
    try { key = String((await request.formData()).get('key') || ''); } catch {}
    if (key && key.length < 200 && await sha('lab6research:' + key) === hash) return enter('full', hash);
    if (await inviteValid(key)) return enter(tier === 'full' ? 'full' : 'cv', hash);
    return html(page('wrong'), 401);
  }
  if (tier === 'full') return;                      // let in: serve the static page
  if (tier === 'cv') return path === CV_PATH || path.startsWith(CV_PATH + '/') ? undefined : go(CV_PATH + '/');
  const code = url.searchParams.get('code');
  if (!code) return html(page());
  return await inviteValid(code) ? html(page('code', code)) : html(page('expired'));
}
