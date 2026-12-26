// Old deep links (#waitlist, #research, ...) still belong to the page they were written for
if (location.hash && /(^|\.)corvus\.gent$/.test(location.hostname) && ['legion', 'support', 'gabe', 'map', 'sf', 'cv'].includes(document.body.dataset.room)) location.replace(`https://corvus.gent/${document.body.dataset.room}/?old${location.hash}`);
const $ = s => document.querySelector(s), N = () => window.night, hush = $('.hush'); let ht;
const say = (s, ms = 5200) => { if (!hush) return; hush.textContent = s; clearTimeout(ht); ht = setTimeout(() => hush.textContent = '', ms); };
// Find a page: press /
const dlg = $('dialog'), inp = dlg.querySelector('input'), ul = dlg.querySelector('ul'); let pages;
const show = () => { const k = inp.value.toLowerCase().trim(); const hit = pages.filter(p => p.join(' ').toLowerCase().includes(k)).slice(0, 40); ul.replaceChildren(...(hit.length ? hit : [['Nothing here. Try “chess”, “cv” or “snow”.', '']]).map(([t, h]) => { const l = document.createElement('li'), a = document.createElement(h ? 'a' : 'p'); a.textContent = t; if (h) a.href = h; else a.style.margin = '.5rem 1rem'; l.append(a); return l; })); };
const open = async () => { if (dlg.open) return; dlg.showModal(); pages ??= await fetch(new URL('pages.json', import.meta.url)).then(r => r.json()).catch(() => []); show(); };
$('.find').onclick = open; inp.oninput = () => { if (pages) show(); if (inp.value === 'snow') { N().flip(); dlg.close(); say('The snow changed its mind.'); } };
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
dlg.querySelector('form').onsubmit = e => { e.preventDefault(); ul.querySelector('a')?.click(); };
// Words typed into the night
let buf = ''; const K = 'ArrowUpArrowUpArrowDownArrowDownArrowLeftArrowRightArrowLeftArrowRightba'; let kb = '';
addEventListener('keydown', e => { if (e.target.closest?.('input') || e.metaKey || e.ctrlKey) return; if (e.key === '/') { e.preventDefault(); return open(); }
  kb = (kb + e.key).slice(-K.length); if (kb === K) { N().flip(); say('The snow changed its mind.'); }
  if (e.key.length === 1) { buf = (buf + e.key.toLowerCase()).slice(-12); if (/(crow|caw|corvus|raaf|kraai)$/.test(buf)) { N().flock(); say('Caw.'); buf = ''; } } });
$('[data-moon]')?.addEventListener('click', () => { const p = ((Date.now() / 864e5 - 10962.76) / 29.530588 % 1 + 1) % 1; say(`Tonight’s real moon, ${Math.round((1 - Math.cos(p * 2 * Math.PI)) * 50)}% lit.`); N().flock(); });
// Diogenes
const lines = document.body.dataset.room === 'gabe' ? ['Quack.', 'It has heard every pitch in San Francisco.', 'Explain your bug to it. Slowly.', 'Quack, but in Dutch.'] : ['Stand a little out of my light.', 'I told Alexander the same thing.', 'I’m looking for an honest builder. Five crows know the way.', 'Two dogs, one barrel, no landlord.']; let li = 0;
$('[data-prop]')?.addEventListener('click', () => say(lines[li++ % lines.length]));
$('[data-seal]')?.addEventListener('click', () => say('盖博. Say it: Gài Bó.'));
// Five crows, five stars
const names = ['Gienah', 'Algorab', 'Kraz', 'Minkar', 'Alchiba']; let got = []; try { got = JSON.parse(localStorage.crows || '[]'); } catch {}
const door = $('[data-door]'), mark = i => { N().star(i); if (door && got.length === 5) door.hidden = false; };
document.querySelectorAll('[data-egg]').forEach((b, i) => { b.onclick = () => { if (!got.includes(i)) got.push(i); try { localStorage.crows = JSON.stringify(got); } catch {} mark(i); say(got.length === 5 ? 'Corvus is complete. A door opened under the title.' : `You found ${names[i]}. ${5 - got.length} left. Look up.`); if (got.length === 5) N().flock(); }; });
if (door) addEventListener('load', () => got.forEach(mark));
for (const b of document.querySelectorAll('[data-call-tier]')) b.addEventListener('click', () => document.querySelectorAll('[data-call-tier]').forEach(x => x.setAttribute('aria-pressed', x === b)));
console.log('%cYou looked behind the snow.', 'font:20px serif;color:#5b3e8c', '\nType “crow” on the page. Or ask Diogenes.');

// wifi: measured against Cloudflare’s edge
const btn = $('[data-speed]'); if (btn) {
  const D = 'https://speed.cloudflare.com/__down?bytes=', U = 'https://speed.cloudflare.com/__up', put = (k, v) => $(`[data-r=${k}]`).textContent = v, f = v => v >= 100 ? Math.round(v) : v.toFixed(1);
  const glow = v => N().signal.level = Math.min(1, Math.log10(v + 1) / 3);
  async function ping() { const a = []; for (let i = 0; i < 10; i++) { const u = D + '0&n=' + Math.random(), s = performance.now(); await (await fetch(u, { cache: 'no-store' })).arrayBuffer(); const e = performance.getEntriesByName(u)[0], w = +(e?.serverTiming || []).filter(x => /^cfSpeed/.test(x.name)).reduce((n, x) => n + x.duration, 0) || 0; if (i) a.push(Math.max(.1, (e?.responseStart > 0 ? e.responseStart - e.requestStart : performance.now() - s) - w)); } a.sort((x, y) => x - y); return a[a.length >> 1]; }
  async function run(key, secs, cap, worker) { const ac = new AbortController(), s = performance.now(); let n = 0, base = null, v = 0;
    const add = b => { n += b; const el = (performance.now() - s) / 1e3; if (el > 1 && !base) base = [n, el]; const [b0, t0] = base || [0, 0]; if (el - t0 > .3) { v = (n - b0) * 8 / 1e6 / (el - t0); put(key, f(v)); glow(v); } if (n >= cap || el >= secs) ac.abort(); };
    const tm = setTimeout(() => ac.abort(), secs * 1e3 + 200); let err; await Promise.all([0, 1, 2, 3].map(() => worker(ac.signal, add).catch(e => { if (!ac.signal.aborted) { err = e; ac.abort(); } }))); clearTimeout(tm); if (err || !v) throw err || new Error('no data'); return v; }
  const down = async (sig, add) => { while (!sig.aborted) { const r = await fetch(D + 25e6 + '&n=' + Math.random(), { signal: sig, cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; add(value.length); } } };
  const upl = async (sig, add) => { let size = 1e5; while (!sig.aborted) { const s = performance.now(), r = await fetch(U, { method: 'POST', body: new Blob([new Uint8Array(size)]), signal: sig }); if (!r.ok) throw new Error(r.status); await r.text(); add(size); if (performance.now() - s < 350) size = Math.min(4e6, size * 2); } };
  btn.onclick = async () => { btn.disabled = true; ['ping', 'down', 'up'].forEach(k => put(k, '0')); const note = $('[data-note]'); try { btn.textContent = 'Listening…'; put('ping', Math.round(await ping())); btn.textContent = 'Downloading…'; const d = await run('down', 8, 25e7, down); btn.textContent = 'Uploading…'; await run('up', 6, 6e7, upl);
      note.textContent = d > 200 ? 'The crows can barely keep up.' : d > 50 ? 'Good for calls, films and big ideas.' : d > 10 ? 'Fine for most things. Closer to the router helps.' : 'Slow air. Move closer to the router and try again.'; } catch { note.textContent = 'The test stopped early. Check your connection, turn off your blocker for this page, then try again.'; } btn.disabled = false; btn.textContent = 'Test again'; };
}
// os: a very small shell
const term = $('.term'); if (term) { const fm = term.querySelector('form'), i = term.querySelector('input'), log = s => { fm.before(s + '\n'); term.scrollTop = 1e6; };
  const cmd = { help: 'help  about  crow  clear  echo  boot', about: 'Corvus Noctis. Its own kernel, its own shell, its own crow. Rust, ARM64, MIT.', crow: '   __\n__( o)>\n\\ <_ )\n `---´   caw.', ls: 'snow  lantern  crow  .secret', 'cat .secret': 'There are five of them, at home. Bring the light.', whoami: 'an honest builder, hopefully', 'sudo rm -rf /': 'The snow already covers everything.' };
  fm.onsubmit = e => { e.preventDefault(); const s = i.value.trim(); i.value = ''; log('> ' + s); if (s === 'clear') { while (fm.previousSibling) fm.previousSibling.remove(); return; } if (s === 'boot') { log('Waking the crow…'); N().flock(); return setTimeout(() => location = 'https://gabe-maxxing.github.io/corvus-noctis/', 900); } if (s === 'crow') N().flock(); if (s) log(s.startsWith('echo ') ? s.slice(5) : cmd[s] || `${s}: not found. Try help.`); }; term.onclick = () => i.focus({ preventScroll: true }); }
// jane: the price of a second roll
const q = $('[data-die]'); if (q) q.onsubmit = e => { e.preventDefault(); const v = parseFloat(q.price.value.replace(',', '.')), o = $('[data-die-out]'); o.textContent = isNaN(v) ? 'Type a price in euros, like 3.80.' : Math.abs(v - 4.25) < .005 ? 'Fair: €4.25. Roll again on 1, 2 or 3, keep 4, 5 or 6. Half the time you average 5, half the time 3.50.' : v === 3.5 ? '€3.50 is the price of one roll. The second one is worth something. When would you use it?' : v > 4.25 ? 'Too high. I’d happily sell you that.' : 'Too low. I’d buy it from you all night.'; if (Math.abs(v - 4.25) < .005) N().flock(); };
// cv: LinkedIn first, the built-in text when it is quiet
const li0 = $('[data-linkedin]'); if (li0) fetch('/api/linkedin').then(r => r.status === 200 ? r.json() : null).then(d => { if (!d?.positions?.length) return;
  const span = (a, b) => [a, b || (a ? 'now' : '')].filter(Boolean).join(' to '), fill = (key, list) => { if (!list.length) return; const u = $(`[data-linkedin=${key}] ul`); u.replaceChildren(...list.map(([t, s]) => { const l = document.createElement('li'), b = document.createElement('b'), p = document.createElement('span'); b.textContent = t; p.textContent = s; l.append(b, p); return l; })); };
  fill('positions', d.positions.map(p => [[p.title, p.company].filter(Boolean).join(', '), [span(p.from, p.to), p.place, p.text].filter(Boolean).join('. ')]));
  fill('education', (d.education || []).map(e => [e.degree || e.school, [e.degree && e.school, span(e.from, e.to)].filter(Boolean).join(', ')])); }).catch(() => {});
