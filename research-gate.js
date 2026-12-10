// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js.
import { next } from '@vercel/functions';

const COOKIE = 'lab6_research';
const PATH = '/6/research';
const SESSION_SECONDS = 12 * 60 * 60;
const encoder = new TextEncoder();
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const bytesToHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Vary': 'Cookie',
};
const html = (body, status = 200) => new Response(body, {
  status, headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
});

async function passwordMatches(input, password) {
  const [submitted, expected] = await Promise.all([digest(input), digest(password)]);
  return submitted.reduce((difference, byte, index) => difference | (byte ^ expected[index]), 0) === 0;
}

async function signingKey(secret, password) {
  const key = await digest(JSON.stringify(['lab6-research-session-v1', secret, password]));
  return crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function sessionCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=${PATH}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function redirect(cookie) {
  return new Response(null, { status: 303, headers: {
    ...privateHeaders, Location: PATH + '/', 'Set-Cookie': cookie,
  } });
}

async function validSession(cookie, now, secret, password) {
  const match = /^(\d{10})\.([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(cookie || '');
  if (!match) return false;
  const [, expires, nonce, signature] = match;
  if (Number(expires) <= now || Number(expires) > now + SESSION_SECONDS) return false;
  const mac = Uint8Array.from(signature.match(/../g), byte => parseInt(byte, 16));
  return crypto.subtle.verify('HMAC', await signingKey(secret, password), mac, encoder.encode(expires + '.' + nonce));
}

const page = (wrong) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · Research · Corvus</title><meta property="og:title" content="Lab 6 · Research"><meta property="og:description" content="Private research from Corvus Lab 6. Ask for the word."><meta name="theme-color" content="#060509">
<style>html{background:#060509;color:#efe7d2;font:15px system-ui,sans-serif;min-height:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:420px;width:100%}p.d{font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6);margin:0 0 22px}h1{font:italic 400 clamp(26px,4vw,40px) Georgia,serif;margin:0 0 10px}p.s{color:rgba(239,231,210,.6);margin:0 0 26px;line-height:1.5}
form{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}input{background:#120d1d;border:1px solid #2c1f45;border-radius:999px;color:#efe7d2;padding:12px 18px;font:15px ui-monospace,monospace;min-width:0;flex:1 1 200px;outline:none}input:focus{border-color:#ffd76a}
button{background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 20px;font-weight:600;cursor:pointer}button.g{background:transparent;color:#ffd76a;border:1px solid #2c1f45}.w{color:#ff8c8c;font:12px ui-monospace,monospace;margin:14px 0 0;min-height:1em}
hr{border:0;border-top:1px solid #1c1430;margin:34px 0}#ok{color:#9be29b;font:13px ui-monospace,monospace;min-height:1em;margin:12px 0 0}a{color:rgba(239,231,210,.5)}#ok a{color:inherit}</style>
<main><p class="d">LAB · 6</p><h1>The research room.</h1><p class="s">Papers, experiments and the secret sauce behind Corvus.<br>Private for now.</p>
<form method="post" action="${PATH}"><input name="key" type="password" autocomplete="current-password" aria-label="password" placeholder="password" autofocus required><button>Enter</button></form><p class="w">${wrong ? 'Incorrect password.' : ''}</p>
<hr><p class="s">No password? Ask for one. Gabe reads every request.</p>
<form id="req"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required><button class="g">Request access</button></form>
<p id="ok" role="status"><span id="request-message"></span><span id="request-fallback" hidden> Email <a href="mailto:hello@corvus.gent?subject=Lab%206%20research%20access%20request">hello@corvus.gent</a> to request access.</span></p>
<p class="s" style="margin-top:30px;font-size:12px"><a href="/">corvus.gent</a></p></main>
<script>
const form = document.getElementById('req');
const requestStatus = document.getElementById('ok');
const message = document.getElementById('request-message');
const fallback = document.getElementById('request-fallback');
const button = form.querySelector('button');
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  fallback.hidden = true;
  requestStatus.style.color = '';
  message.textContent = 'Submitting your request…';
  try {
    const response = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.elements.email.value, topic: 'research' })
    });
    if (response.status === 429) {
      requestStatus.style.color = '#ff8c8c';
      message.textContent = 'Too many requests. Try again later.';
      return;
    }
    if (!response.ok) throw new Error('Request failed');
    message.textContent = 'Request received. You will hear back by email.';
    form.reset();
  } catch {
    requestStatus.style.color = '#ff8c8c';
    message.textContent = 'The form could not save your request.';
    fallback.hidden = false;
  } finally {
    button.disabled = false;
  }
});
</script></html>`;

export async function researchGate(request) {
  const url = new URL(request.url);
  const password = process.env.RESEARCH_GATE_PASSWORD;
  const secret = process.env.RESEARCH_GATE_SESSION_SECRET || process.env.REDIS_IDENTITY_SEED;
  const now = Math.floor(Date.now() / 1000);

  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return html('Forbidden', 403);
    if (url.pathname === PATH + '/logout') return redirect(sessionCookie('', 0));
    if (url.pathname !== PATH && url.pathname !== PATH + '/') return html('Method not allowed', 405);
    if (!password || !secret) return html('Research access is temporarily unavailable.', 503);

    let input;
    if (request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
      && Number(request.headers.get('content-length')) <= 1024) {
      try { input = (await request.formData()).get('key'); } catch { /* Invalid form data. */ }
    }
    if (typeof input !== 'string' || !input || input.length > 200 || !await passwordMatches(input, password)) {
      return html(page(true), 401);
    }

    const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    const session = (now + SESSION_SECONDS) + '.' + nonce;
    const signature = await crypto.subtle.sign('HMAC', await signingKey(secret, password), encoder.encode(session));
    return redirect(sessionCookie(session + '.' + bytesToHex(new Uint8Array(signature)), SESSION_SECONDS));
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') return html('Method not allowed', 405);
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/)
    .find(value => value.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (password && secret && await validSession(cookie, now, secret, password)) {
    return next({ headers: privateHeaders });
  }
  return html(page(false));
}
