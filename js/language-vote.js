import { readPreference, savePreference } from "/js/storage.js";
const MINE = ["en", "nl", "es", "fr", "pt", "de", "zh"];
const CODES = "af am ar as az be bg bn bo br bs ca cs cy da dz el eo et eu fa fi fil fo ga gd gl gu ha he hi hr ht hu hy id ig is it ja jv ka kk km kn ko ku ky la lb lo lt lv mg mi mk ml mn mr ms mt my ne no or pa pl ps qu ro ru rw sa sd si sk sl sm so sq sr su sv sw ta te tg th ti tk tl tr tt ug uk ur uz vi wo xh yi yo zu".split(" ").filter(c => !MINE.includes(c));
const names = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["en"], { type: "language" })
  : null;
const englishName = code => names?.of(code) ?? code;
function label(code) {
  const english = englishName(code);
  if (!names) return english;
  try {
    const own = new Intl.DisplayNames([code], { type: "language" }).of(code);
    return own && own !== english ? `${english} (${own})` : english;
  } catch {
    return english;
  }
}
const sel = document.getElementById("sug-lang");
CODES.map(c => [c, label(c)]).sort((a, b) => a[1].localeCompare(b[1])).forEach(([c, l]) => {
  const o = document.createElement("option"); o.value = c; o.textContent = l; sel.appendChild(o);
});

function render(votes) {
  const box = document.getElementById("sug-results");
  const rows = Object.entries(votes || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = Math.max(1, ...rows.map(r => r[1]));
  box.innerHTML = "";
  rows.forEach(([c, n]) => {
    const row = document.createElement("div");
    row.className = "lrow";
    row.innerHTML = `<span class="lname"></span><span class="lbar"><span style="width:${(n / max) * 100}%"></span></span><span class="lval">${n}</span>`;
    row.querySelector(".lname").textContent = englishName(c);
    box.appendChild(row);
  });
}
const status = t => { document.getElementById("sug-status").textContent = t; };
async function load() {
  try {
    const r = await fetch("/api/vote", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) throw 0;
    const d = await r.json();
    render(d.votes);
    return d.challenge;
  } catch { return null; }
}
async function solve({ salt, bits }) {
  const enc = new TextEncoder();
  for (let n = 0; ; n++) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${n}`)));
    let z = 0;
    for (const byte of h) { if (byte === 0) { z += 8; continue; } z += Math.clz32(byte) - 24; break; }
    if (z >= bits) return n;
  }
}
async function vote(lang) {
  const challenge = await load();
  if (!challenge) {
    status("voting is temporarily unavailable.");
    return false;
  }
  status("verifying you're human…");
  const nonce = await solve(challenge);
  const r = await fetch("/api/vote", {
    method: "POST", credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang, challenge: challenge.id, nonce }),
  });
  const d = await r.json().catch(() => ({}));
  if (d.votes) render(d.votes);
  status(r.ok ? "vote counted." : (d.error || "try again later."));
  return r.ok;
}
const voted = readPreference("voted_lang");
if (voted && CODES.includes(voted)) { sel.value = voted; sel.disabled = true; }
sel.addEventListener("change", async () => {
  if (!sel.value) return;
  sel.disabled = true;
  try {
    if (await vote(sel.value)) {
      savePreference("voted_lang", sel.value);
      window.posthog?.capture("language_vote", { language: sel.value });
      return;
    }
  } catch { status("try again later."); }
  sel.value = "";
  sel.disabled = false;
});
load().then(challenge => {
  if (!challenge && !sel.disabled) status("voting is temporarily unavailable.");
});
setInterval(load, 10000);
