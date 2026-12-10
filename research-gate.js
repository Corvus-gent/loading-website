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

// The door: a Hong Kong alley club in Habbo-style pixel art. The word is a plain word, shown as typed.
const SAY = {
  ask: 'What’s the word?',
  code: 'Someone vouched for you. Your word is ready: press Enter.',
  wrong: 'Not tonight. That’s not the word.',
};
const CROW = `<svg viewBox="0 0 16 16" width="32" height="32" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="2" width="3" height="2" fill="#14141c"/><rect x="9" y="1" width="2" height="3" fill="#14141c"/><rect x="4" y="4" width="10" height="10" fill="#14141c"/><rect x="0" y="7" width="5" height="2" fill="#9aa0aa"/><rect x="1" y="9" width="4" height="1" fill="#737985"/><rect x="4" y="6" width="9" height="2" fill="#000"/><rect x="5" y="6" width="2" height="1" fill="#58f0ff"/><rect x="5" y="14" width="8" height="1" fill="#ffd76a"/></svg>`;
const SCENE = `<svg viewBox="0 0 160 120" shape-rendering="crispEdges" role="img" aria-label="A neon-lit club door in a Hong Kong alley at night. A crow in sunglasses guards it.">
<defs>
<pattern id="brick" width="16" height="8" patternUnits="userSpaceOnUse"><rect width="16" height="8" fill="#160e28"/><rect x="0" y="0" width="15" height="3" fill="#1e1436"/><rect x="8" y="4" width="15" height="3" fill="#1e1436"/><rect x="-8" y="4" width="15" height="3" fill="#1e1436"/></pattern>
<linearGradient id="spill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd76a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>
</defs>
<rect width="160" height="120" fill="#07050d"/>
<rect x="0" y="8" width="26" height="40" fill="#0e0a1a"/><rect x="28" y="0" width="22" height="30" fill="#110b20"/><rect x="110" y="0" width="24" height="30" fill="#0e0a1a"/><rect x="136" y="6" width="24" height="42" fill="#110b20"/>
<g fill="#ffd76a" opacity=".55"><rect x="4" y="12" width="2" height="2"/><rect x="12" y="16" width="2" height="2"/><rect x="32" y="4" width="2" height="2"/><rect x="42" y="10" width="2" height="2"/><rect x="114" y="6" width="2" height="2"/><rect x="126" y="12" width="2" height="2"/><rect x="140" y="12" width="2" height="2"/><rect x="152" y="20" width="2" height="2"/></g>
<g fill="#58f0ff" opacity=".4"><rect x="20" y="22" width="2" height="2"/><rect x="36" y="16" width="2" height="2"/><rect x="120" y="18" width="2" height="2"/><rect x="146" y="28" width="2" height="2"/></g>
<rect x="24" y="18" width="112" height="80" fill="url(#brick)"/>
<rect x="0" y="34" width="24" height="64" fill="#0c0816"/><rect x="136" y="34" width="24" height="64" fill="#0c0816"/>
<rect x="3" y="44" width="15" height="10" fill="#5b6470"/><rect x="4" y="45" width="13" height="8" fill="#434a55"/><rect x="5" y="47" width="11" height="1" fill="#2c323b"/><rect x="5" y="49" width="11" height="1" fill="#2c323b"/><rect x="10" y="54" width="1" height="2" fill="#58f0ff" opacity=".7"/>
<rect x="142" y="56" width="15" height="10" fill="#5b6470"/><rect x="143" y="57" width="13" height="8" fill="#434a55"/><rect x="144" y="59" width="11" height="1" fill="#2c323b"/><rect x="144" y="61" width="11" height="1" fill="#2c323b"/>
<rect x="0" y="36" width="24" height="1" fill="#3a2f52"/><rect x="2" y="37" width="3" height="5" fill="#e8344a" opacity=".8"/><rect x="7" y="37" width="3" height="4" fill="#efe7d2" opacity=".7"/><rect x="12" y="37" width="3" height="6" fill="#58f0ff" opacity=".6"/>
<g filter="url(#glow)" opacity=".9"><rect x="28" y="26" width="13" height="44" fill="none" stroke="#58f0ff" stroke-width="2"/><rect x="141" y="18" width="13" height="32" fill="none" stroke="#ff4fd8" stroke-width="2"/><rect x="56" y="22" width="48" height="13" fill="none" stroke="#ff4fd8" stroke-width="2"/></g>
<rect x="28" y="26" width="13" height="44" fill="#0a0612" stroke="#58f0ff"/>
<g font-family="'Noto Sans TC','PingFang HK','Microsoft JhengHei',sans-serif" font-size="10" text-anchor="middle" fill="#c9fdff"><text x="34.5" y="38">研</text><text x="34.5" y="51">究</text><text x="34.5" y="64">室</text></g>
<rect x="140" y="16" width="1" height="36" fill="#3a2f52"/><rect x="141" y="18" width="13" height="32" fill="#0a0612" stroke="#ff4fd8"/>
<g font-family="'Noto Sans TC','PingFang HK','Microsoft JhengHei',sans-serif" font-size="10" text-anchor="middle" fill="#ffc2f2"><text x="147.5" y="30">會</text><text x="147.5" y="43">員</text></g>
<g class="neon"><rect x="56" y="22" width="48" height="13" fill="#0a0612" stroke="#ff4fd8"/><text x="80" y="32" text-anchor="middle" font-family="Silkscreen,monospace" font-size="9" fill="#ffc2f2">LAB 6</text></g>
<rect x="53" y="35" width="1" height="5" fill="#6b4a2b"/><rect x="51" y="39" width="5" height="1" fill="#ffd76a"/><rect x="50" y="40" width="7" height="8" fill="#e8344a"/><rect x="51" y="41" width="1" height="6" fill="#ff8a8a"/><rect x="51" y="48" width="5" height="1" fill="#ffd76a"/><rect x="53" y="49" width="1" height="3" fill="#ffd76a"/>
<rect x="106" y="35" width="1" height="5" fill="#6b4a2b"/><rect x="104" y="39" width="5" height="1" fill="#ffd76a"/><rect x="103" y="40" width="7" height="8" fill="#e8344a"/><rect x="104" y="41" width="1" height="6" fill="#ff8a8a"/><rect x="104" y="48" width="5" height="1" fill="#ffd76a"/><rect x="106" y="49" width="1" height="3" fill="#ffd76a"/>
<rect x="60" y="40" width="40" height="57" fill="#05030a"/>
<rect x="62" y="42" width="17" height="55" fill="#3a2350"/><rect x="81" y="42" width="17" height="55" fill="#34204a"/><rect x="79" y="42" width="2" height="55" fill="#ffd76a"/>
<rect x="64" y="58" width="13" height="16" fill="#432a5e"/><rect x="83" y="58" width="13" height="16" fill="#3d2656"/><rect x="64" y="78" width="13" height="16" fill="#432a5e"/><rect x="83" y="78" width="13" height="16" fill="#3d2656"/>
<rect x="65" y="48" width="12" height="4" fill="#05030a"/><rect x="68" y="49" width="1" height="1" fill="#ffd76a"/><rect x="73" y="49" width="1" height="1" fill="#ffd76a"/>
<rect x="76" y="68" width="2" height="5" fill="#ffd76a"/><rect x="82" y="68" width="2" height="5" fill="#ffd76a"/>
<rect x="58" y="96" width="44" height="3" fill="#2c1f45"/>
<rect x="0" y="98" width="160" height="22" fill="#0a0714"/>
<polygon points="79,99 81,99 98,120 62,120" fill="url(#spill)" shape-rendering="auto"/>
<g fill="#58f0ff" opacity=".22"><rect x="29" y="101" width="11" height="1"/><rect x="30" y="104" width="9" height="1"/><rect x="31" y="107" width="7" height="1"/><rect x="32" y="111" width="5" height="1"/></g><g fill="#ff4fd8" opacity=".2"><rect x="58" y="101" width="44" height="1"/><rect x="62" y="104" width="36" height="1"/><rect x="142" y="101" width="11" height="1"/><rect x="143" y="104" width="9" height="1"/><rect x="144" y="108" width="7" height="1"/></g>
<g fill="#efe7d2" opacity=".14"><rect x="8" y="106" width="10" height="1"/><rect x="112" y="112" width="14" height="1"/><rect x="40" y="115" width="8" height="1"/><rect x="138" y="104" width="12" height="1"/></g>
<g fill="#8fb8ff" opacity=".35"><rect x="14" y="20" width="1" height="3"/><rect x="47" y="44" width="1" height="3"/><rect x="92" y="10" width="1" height="3"/><rect x="138" y="40" width="1" height="3"/><rect x="22" y="76" width="1" height="3"/><rect x="150" y="84" width="1" height="3"/><rect x="66" y="8" width="1" height="3"/><rect x="104" y="60" width="1" height="3"/></g>
<rect x="42" y="86" width="2" height="12" fill="#c9a24a"/><rect x="41" y="84" width="4" height="2" fill="#ffd76a"/><rect x="40" y="97" width="6" height="1" fill="#c9a24a"/>
<rect x="56" y="86" width="2" height="12" fill="#c9a24a"/><rect x="55" y="84" width="4" height="2" fill="#ffd76a"/><rect x="54" y="97" width="6" height="1" fill="#c9a24a"/>
<path d="M44 87 Q50 95 56 87" fill="none" stroke="#c0134f" stroke-width="2" shape-rendering="auto"/>
<rect x="103" y="98" width="22" height="2" fill="#000" opacity=".5"/>
<rect x="106" y="74" width="16" height="22" fill="#0b0b10"/><rect x="104" y="76" width="20" height="8" fill="#0b0b10"/>
<rect x="111" y="59" width="3" height="2" fill="#14141c"/><rect x="115" y="58" width="2" height="3" fill="#14141c"/><rect x="108" y="61" width="12" height="12" fill="#14141c"/>
<rect x="101" y="65" width="7" height="3" fill="#9aa0aa"/><rect x="103" y="68" width="5" height="2" fill="#737985"/>
<rect x="106" y="64" width="11" height="3" fill="#000"/><rect x="107" y="64" width="3" height="1" fill="#58f0ff"/><rect x="119" y="66" width="1" height="8" fill="#6c717b"/>
<rect x="109" y="76" width="10" height="1" fill="#ffd76a"/><rect x="113" y="77" width="2" height="2" fill="#ffd76a"/><rect x="105" y="82" width="18" height="4" fill="#1d1d28"/>
<rect x="109" y="96" width="4" height="2" fill="#e0a23a"/><rect x="116" y="96" width="4" height="2" fill="#e0a23a"/>
<rect x="112" y="47" width="17" height="8" fill="#111"/><rect x="113" y="48" width="15" height="6" fill="#fff"/><rect x="114" y="55" width="3" height="2" fill="#111"/><rect x="115" y="55" width="1" height="1" fill="#fff"/>
<g class="typing" fill="#111"><rect x="116" y="50" width="2" height="2"/><rect x="119" y="50" width="2" height="2"/><rect x="122" y="50" width="2" height="2"/></g>
</svg>`;

const page = (note = '', code = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Lab 6 · The door · Corvus</title><meta property="og:title" content="Lab 6 · Members only"><meta property="og:description" content="A door in a neon alley. Say the word."><meta name="theme-color" content="#07050d">
<style>
/* VOICE an exclusive club door, playful but private
   IDEA a Hong Kong alley club in Habbo Hotel pixel art: neon signs, a crow at the door, a word to get in
   PICTURE the pixel scene, left; the chat bubble and the word, right
   COLOUR night #07050d, neon pink #ff4fd8, cyan #58f0ff, gold #ffd76a
   TYPE Silkscreen (pixel, self-hosted) + system sans; phone: scene on top */
@font-face{font-family:Silkscreen;src:url(/public/hackersbay/assets/silkscreen.woff2) format("woff2");font-display:swap}
*{box-sizing:border-box;min-width:0}
[hidden]{display:none!important}
html{background:#07050d;color:#efe7d2}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:clamp(16px,4vw,48px);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
.club{width:min(1080px,100%);display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(24px,4vw,56px);align-items:center}
.scene{margin:0;border:2px solid #2a1d45;border-radius:6px;overflow:hidden;background:#07050d;box-shadow:0 0 0 4px #07050d,0 0 40px #ff4fd822}
.scene svg{display:block;width:100%;height:auto}
.neon{animation:flicker 2.6s steps(1) 1}
@keyframes flicker{0%,10%,18%,100%{opacity:1}5%,14%{opacity:.25}}
.typing rect{animation:dot 1.2s steps(1) infinite}.typing rect:nth-child(2){animation-delay:.2s}.typing rect:nth-child(3){animation-delay:.4s}
@keyframes dot{0%,100%{opacity:1}50%{opacity:.2}}
h1{font:400 clamp(30px,4vw,44px)/1.05 Silkscreen,ui-monospace,monospace;margin:0 0 10px;color:#fff;text-shadow:0 0 12px #ff4fd855}
.lead{color:#b9b1c9;margin:0 0 24px;max-width:36ch}
.bubble{position:relative;display:flex;gap:10px;align-items:center;background:#fff;color:#111;border:2px solid #111;border-radius:8px;padding:8px 12px 8px 8px;margin:0 0 18px;font:14px/1.4 Silkscreen,ui-monospace,monospace;box-shadow:0 3px 0 #111}
.bubble::after{content:"";position:absolute;left:18px;bottom:-10px;border:8px solid transparent;border-top-color:#111;border-bottom:0}
.bubble svg{flex:none;background:#e9e6f2;border:2px solid #111;border-radius:4px;image-rendering:pixelated}
.bubble b{display:block;font-size:11px;color:#6a3fd0;font-weight:400}
.bubble.wrong{background:#ffe1e1}.bubble.code{background:#e3ffe8}
form.word{display:flex;gap:8px;flex-wrap:wrap}
label.lbl{display:block;font:12px Silkscreen,ui-monospace,monospace;color:#ffd76a;margin:0 0 6px}
.word input{flex:1 1 220px;min-height:54px;padding:0 16px;font:20px/1 Silkscreen,ui-monospace,monospace;letter-spacing:.03em;color:#ffd76a;background:#120c22;border:2px solid #ffd76a;border-radius:6px;outline:none}
.word input::placeholder{color:#ffd76a66}
.word input:focus{box-shadow:0 0 0 3px #ffd76a44}
.word button{min-height:54px;padding:0 26px;background:#ff4fd8;color:#18041a;border:2px solid #111;border-radius:6px;font:16px Silkscreen,ui-monospace,monospace;box-shadow:0 4px 0 #111;cursor:pointer}
.word button:hover{background:#ff7ae3}.word button:active{transform:translateY(3px);box-shadow:0 1px 0 #111}
.word button:focus-visible,.vip button:focus-visible,.vip input:focus-visible,a:focus-visible{outline:2px solid #58f0ff;outline-offset:2px}
.vip{margin-top:30px;padding:18px;border:2px dashed #3a2a5e;border-radius:8px;background:#0d0918}
.vip h2{margin:0 0 6px;font:15px Silkscreen,ui-monospace,monospace;color:#58f0ff}
.vip p{margin:0 0 14px;color:#b9b1c9;font-size:15px}
.vip form{display:flex;gap:8px;flex-wrap:wrap}
.vip input{flex:1 1 200px;min-height:46px;padding:0 14px;font:16px ui-monospace,monospace;color:#efe7d2;background:#120c22;border:1px solid #3a2a5e;border-radius:6px}
.vip button{min-height:46px;padding:0 18px;background:transparent;color:#58f0ff;border:2px solid #58f0ff;border-radius:6px;font:13px Silkscreen,ui-monospace,monospace;cursor:pointer}
#unlock-code{margin-top:10px}
#unlock-status{min-height:1.2em;margin:10px 0 0;font:13px ui-monospace,monospace;color:#9be29b}
.foot{margin:22px 0 0;font-size:13px;color:#7d7594}.foot a{color:inherit}
@media(max-width:760px){.club{grid-template-columns:minmax(0,1fr)}.lead{max-width:none}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style></head>
<body><main class="club">
<figure class="scene">${SCENE}</figure>
<section>
<h1>Lab 6</h1>
<p class="lead">Members only. The research room is behind this door. Say the word to the crow and step inside.</p>
<div class="bubble ${note}" role="status">${CROW}<span><b>Crow at the door</b>${SAY[note] || SAY.ask}</span></div>
<label class="lbl" for="word">Password or code</label>
<form class="word" method="post" action="${PATH}"><input id="word" name="key" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="say the word"${code ? ` value="${code}"` : ' autofocus'} required maxlength="200"><button${code ? ' autofocus' : ''}>Enter</button></form>
<script>if(location.search)history.replaceState(null,'',location.pathname)</script>
<div class="vip">
<h2>On the guest list?</h2>
<p>The VIP room has every paper, the notes on how each idea started and the full stacks. Leave your email and get a one-time pass.</p>
<form id="unlock-email"><input name="email" type="email" autocomplete="email" aria-label="email" placeholder="you@lab.com" required><button>Send my pass</button></form>
<form id="unlock-code" hidden><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" aria-label="six-digit pass" placeholder="6-digit pass" required><button>Open VIP</button></form>
<p id="unlock-status" role="status"></p>
</div>
<p class="foot"><a href="/research/middenstrook">Public research</a> · <a href="/">corvus.gent</a></p>
</section></main>
<script src="/js/site/lab6-unlock.js" defer></script>
</body></html>`;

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
