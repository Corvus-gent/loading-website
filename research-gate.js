// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js (edge);
// api/_research-access.js (Node) uses cookieFor() after a correct one-time email code.
// Two tiers:
//   cv   · /6/research/cv/  titles and one-liners. Opened with the shared code. The button on
//          /middenstrook links to /6/research/?code=<shared code>; the gate reads the query and
//          fills in the field, the visitor presses Enter.
//   full · everything under /6/research. Opened with Gabe's password, or with a one-time code
//          mailed to an address that the rules in admin.corvus.gent/research allow.
// Codes and passwords are never stored, only sha256 hashes. Change them in Vercel env:
// RESEARCH_GATE_HASH (password) and RESEARCH_CODE_HASH (shared code, also update the button).
// The session cookie is an HMAC with a server-only secret, so nothing in this public
// repository can forge it. Rotate RESEARCH_INVITE_SECRET to sign everyone out.
const DEFAULT_HASH = 'b9bced1d8c56354b52472c38f433d30900be6495033e0a62b4161c65facacf0e';   // sha256('lab6research:' + password)
const DEFAULT_CODE_HASH = '95c26a0c6e912cd6031c6cfd3af856a2cacae90c0977f830d0ce2c8280d627a9'; // sha256('lab6code:' + shared code)
export const COOKIE = 'lab6_research';
export const PATH = '/6/research';
const CV_PATH = PATH + '/cv';
const SESSION = /^(full|cv)\.([A-Za-z0-9_-]{22})$/;
const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const html = (body, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers } });
const go = (to, extra = {}) => new Response(null, { status: 303, headers: { Location: to, ...headers, ...extra } });
const passwordHash = () => (process.env.RESEARCH_GATE_HASH || DEFAULT_HASH).trim().toLowerCase();
const codeHash = () => (process.env.RESEARCH_CODE_HASH || DEFAULT_CODE_HASH).trim().toLowerCase();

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

// The cv session is tied to the current shared code: change the code and old cv sessions end.
export async function cookieFor(tier) {
  const mac = await sign(`session:v3:${tier}:${tier === 'cv' ? codeHash() : 'full'}`);
  return mac && `${COOKIE}=${tier}.${mac}; Path=${PATH}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;
}
async function tierOf(cookie) {
  const m = SESSION.exec(cookie || '');
  if (!m) return null;
  return same(await sign(`session:v3:${m[1]}:${m[1] === 'cv' ? codeHash() : 'full'}`), m[2]) ? m[1] : null;
}
export const isSharedCode = async value => typeof value === 'string' && value.length < 200 && same(await sha('lab6code:' + value.trim()), codeHash());

async function enter(tier) {
  const cookie = await cookieFor(tier);
  if (!cookie) return html(page('off'), 503);
  return go(tier === 'full' ? PATH + '/' : CV_PATH + '/', { 'Set-Cookie': cookie });
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOTES = {
  wrong: ['#ff8c8c', 'not this word.'],
  code: ['#9be29b', 'Your code is filled in. Press Enter.'],
  off: ['#ff8c8c', 'The research room is closed for maintenance.'],
};
const page = (note = '', code = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · Research · Corvus</title><meta property="og:title" content="Lab 6 · Research"><meta property="og:description" content="Private research from Corvus Lab 6. Ask for the word."><meta name="theme-color" content="#060509">
<style>html{background:#060509;color:#efe7d2;font:15px system-ui,sans-serif;min-height:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:420px;width:100%}p.d{font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6);margin:0 0 22px}h1{font:italic 400 clamp(26px,4vw,40px) Georgia,serif;margin:0 0 10px}p.s{color:rgba(239,231,210,.6);margin:0 0 26px;line-height:1.5}
form{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}input{background:#120d1d;border:1px solid #2c1f45;border-radius:999px;color:#efe7d2;padding:12px 18px;font:15px ui-monospace,monospace;min-width:0;flex:1 1 200px;outline:none}input:focus{border-color:#ffd76a}
button{background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 20px;font-weight:600;cursor:pointer}button.g{background:transparent;color:#ffd76a;border:1px solid #2c1f45}.w{font:12px ui-monospace,monospace;margin:14px 0 0;min-height:1em}
[hidden]{display:none!important}#unlock-code{margin-top:10px}hr{border:0;border-top:1px solid #1c1430;margin:34px 0}#unlock-status{color:#9be29b;font:13px ui-monospace,monospace;min-height:1em;margin:12px 0 0}a{color:rgba(239,231,210,.5)}</style>
<main><p class="d">LAB · 6</p><h1>The research room.</h1><p class="s">Papers, experiments and the secret sauce behind Corvus.<br>Private for now.</p>
<form method="post" action="${PATH}"><input name="key" type="password" autocomplete="current-password" aria-label="password or code" placeholder="code"${code ? ` value="${esc(code)}"` : ' autofocus'} required><button${code ? ' autofocus' : ''}>Enter</button></form><p class="w"${note ? ` style="color:${NOTES[note][0]}"` : ''}>${note ? NOTES[note][1] : ''}</p>
<script>if(location.search)history.replaceState(null,'',location.pathname)</script>
<hr><p class="s">Already on the list? Get a one-time code by email to read everything.</p>
${UNLOCK_FORM}
<p class="s" style="margin-top:30px;font-size:12px"><a href="/">corvus.gent</a></p></main></html>`;

// Shared with /6/research/cv/ (copied there): email → one-time code → full room.
export const UNLOCK_FORM = `<form id="unlock-email"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required><button class="g">Send me a code</button></form>
<form id="unlock-code" hidden><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" aria-label="six-digit code" placeholder="6-digit code" required><button class="g">Unlock</button></form>
<p id="unlock-status" role="status"></p>
<script src="/js/site/lab6-unlock.js" defer></script>`;

export async function researchGate(request) {
  const url = new URL(request.url);
  if (!/^\/6\/research(?:\/|$)/.test(url.pathname)) return;
  const path = url.pathname.replace(/\/$/, '');
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const tier = await tierOf(cookie);

  if (request.method === 'POST' && path === PATH) {
    let key = '';
    try { key = String((await request.formData()).get('key') || ''); } catch {}
    if (key && key.length < 200 && await sha('lab6research:' + key) === passwordHash()) return enter('full');
    if (await isSharedCode(key)) return enter(tier === 'full' ? 'full' : 'cv');
    return html(page('wrong'), 401);
  }
  if (tier === 'full') return;                      // let in: serve the static page
  if (tier === 'cv') return path === CV_PATH || path.startsWith(CV_PATH + '/') ? undefined : go(CV_PATH + '/');
  const code = url.searchParams.get('code');
  return html(code && await isSharedCode(code) ? page('code', code.trim()) : page());
}
