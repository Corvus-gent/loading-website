// Lab 6 · research gate for corvus.gent/6/research. Called from the root middleware.js.
// Ways in: (1) @corvus.gent email -> code by mail; (2) anyone else -> request, Gabe accepts from hello@,
// they get an entry link; (3) the shared password (only sha256("lab6research:" + pw) is stored).
// Flows 1–2 live in api/_research-access.js and set a signed cookie (research-token.js).
import { verifyResearch, RESEARCH_COOKIE as COOKIE, RESEARCH_PATH as PATH } from './research-token.js';
const DEFAULT_HASH = 'b9bced1d8c56354b52472c38f433d30900be6495033e0a62b4161c65facacf0e';
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra } });

const page = (wrong) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · Research · Corvus</title><meta property="og:title" content="Lab 6 · Research"><meta property="og:description" content="Private research from Corvus Lab 6. Ask for access."><meta name="theme-color" content="#060509">
<style>html{background:#060509;color:#efe7d2;font:15px system-ui,sans-serif;min-height:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
main{max-width:420px;width:100%}p.d{font:12px Georgia,serif;letter-spacing:.6em;color:rgba(255,215,106,.6);margin:0 0 22px}h1{font:italic 400 clamp(26px,4vw,40px) Georgia,serif;margin:0 0 10px}p.s{color:rgba(239,231,210,.6);margin:0 0 26px;line-height:1.5}
form{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}input{background:#120d1d;border:1px solid #2c1f45;border-radius:999px;color:#efe7d2;padding:12px 18px;font:15px ui-monospace,monospace;min-width:0;flex:1 1 200px;outline:none}input:focus{border-color:#ffd76a}
button{background:#ffd76a;color:#1a1206;border:0;border-radius:999px;padding:12px 20px;font-weight:600;cursor:pointer}button:disabled{opacity:.5}button.g{background:transparent;color:#ffd76a;border:1px solid #2c1f45}
.m{font:13px ui-monospace,monospace;margin:14px 0 0;min-height:1em;color:#9be29b}.m.e{color:#ff8c8c}[hidden]{display:none!important}
details{margin-top:38px;color:rgba(239,231,210,.45);font-size:13px}summary{cursor:pointer;list-style:none}details form{margin-top:14px}a{color:rgba(239,231,210,.5)}</style>
<main><p class="d">LAB · 6</p><h1>The research room.</h1><p class="s">Papers, experiments and the secret sauce behind Corvus.<br>Private. Leave your email to get in.</p>
<form id="ask"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required autofocus><button>Continue</button></form>
<form id="code" hidden><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" aria-label="6-digit code" placeholder="6-digit code" required><button>Enter</button></form>
<p class="m" id="msg" role="status"></p>
<details${wrong ? ' open' : ''}><summary>have the password?</summary><form method="post" action="${PATH}"><input name="key" type="password" autocomplete="current-password" aria-label="password" placeholder="password" required><button class="g">Enter</button></form><p class="m e">${wrong ? 'not this word.' : ''}</p></details>
<p class="s" style="margin-top:30px;font-size:12px"><a href="/">corvus.gent</a></p></main>
<script>
const $=id=>document.getElementById(id),msg=(t,e)=>{$('msg').textContent=t;$('msg').className='m'+(e?' e':'')};let email='';
async function call(body,btn){btn.disabled=true;try{const r=await fetch('/api/access?grant=research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));return r.ok?j:{error:j.error||'Something broke. Mail hello@corvus.gent.'}}catch{return{error:'No connection. Try again.'}}finally{btn.disabled=false}}
$('ask').addEventListener('submit',async e=>{e.preventDefault();email=e.target.email.value.trim();const j=await call({email},e.submitter||e.target.querySelector('button'));if(j.error)return msg(j.error,1);msg(j.message);if(j.mode==='code'){$('ask').hidden=true;$('code').hidden=false;$('code').code.focus()}else $('ask').hidden=true});
$('code').addEventListener('submit',async e=>{e.preventDefault();const j=await call({action:'verify',email,code:e.target.code.value.trim()},e.target.querySelector('button'));if(j.error)return msg(j.error,1);location.replace(j.enter||'${PATH}/')});
</script></html>`;

export async function researchGate(request) {
  const url = new URL(request.url);
  if (!/^\/6\/research(?:\/|$)/.test(url.pathname)) return;
  const hash = (process.env.RESEARCH_GATE_HASH || DEFAULT_HASH).trim().toLowerCase();
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (request.method === 'POST') {
    let key = '';
    try { key = String((await request.formData()).get('key') || ''); } catch {}
    if (key && key.length < 200 && await sha('lab6research:' + key) === hash) {
      return new Response(null, { status: 303, headers: { Location: PATH + '/', 'Set-Cookie': `${COOKIE}=${hash}; Path=${PATH}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, 'Cache-Control': 'no-store' } });
    }
    return html(page(true), 401);
  }
  if (cookie && (cookie === hash || await verifyResearch(cookie))) return;   // let in: serve the static page
  return html(page(false));
}
