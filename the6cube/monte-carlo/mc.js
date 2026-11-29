// Compare the measured distribution of cube distances with a reference distribution.
import { mountPolyglot, currentLang } from '../polyglot.js';
import { MC_I18N } from './i18n-mc.js';
import { stickers, moves, turn, turnInfo, rotate } from '../model.js';
import { buildBall, exactDistribution, applyMove, identity, distanceOf, LAB_VERSION } from '../lab.js';
import { loadBestEngine } from '../engine.js';
import { walkBins, histogram } from './walk.js';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T = {
  en: {portal: '← Cube portal', title: 'Random turns, measurable results.',
    lead: 'Apply random moves to a solved cube and measure how far it ends from solved.',
    turns: 'Turns per sample', spin: 'Sample once', reset: 'Reset', distance: 'Distance to track',
    distribution_exact: 'Exact distribution from all {n} sequences of {k} turns ({ms} ms).',
    distribution_est: 'Estimated distribution from {n} sequences of {k} turns, seed 1729 (version {v}).',
    result: '{seq} → distance {d}', plaque: '{k} turns · distance <b>{d}</b>', plaque0: 'Solved state',
    experiment_title: 'Watch the estimate converge.', experiment_lead: 'Repeat a seeded experiment and compare the measured frequency with the reference probability.',
    samples: 'Samples', run: 'Run simulation', c1: 'Measured and reference probability',
    c1cap: 'Band = 95% Wilson confidence interval. Dashed line = reference probability.',
    st_n: 'Samples', st_p: 'Measured', st_true: 'Reference', st_z: 'z-score',
    foot: 'Monte Carlo × Corvus · {v}'},
  nl: {portal: '← Kubusportaal', title: 'Willekeurige zetten, meetbare resultaten.',
    lead: 'Draai een opgeloste kubus willekeurig en meet hoe ver de uitkomst van de oplossing ligt.',
    turns: 'Zetten per steekproef', spin: 'Trek één steekproef', reset: 'Opnieuw', distance: 'Te volgen afstand',
    distribution_exact: 'Exacte verdeling uit alle {n} reeksen van {k} zetten ({ms} ms).',
    distribution_est: 'Geschatte verdeling uit {n} reeksen van {k} zetten, seed 1729 (versie {v}).',
    result: '{seq} → afstand {d}', plaque: '{k} zetten · afstand <b>{d}</b>', plaque0: 'Opgeloste toestand',
    experiment_title: 'Zie hoe de schatting convergeert.', experiment_lead: 'Vergelijk de gemeten frequentie met de referentiekans.',
    samples: 'Steekproeven', run: 'Start simulatie', c1: 'Gemeten kans en referentiekans',
    c1cap: 'Band = 95%-Wilsoninterval. Stippellijn = referentiekans.',
    st_n: 'Steekproeven', st_p: 'Gemeten', st_true: 'Referentie', st_z: 'z-score'},
};
Object.assign(T, MC_I18N);
let lang = currentLang(Object.keys(T), 'en');
const t = (k, v = {}) => (T[lang][k] ?? T.en[k] ?? T.nl[k]).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const fmt = (n, d = 0) => Number(n).toLocaleString({ nl: 'nl-BE', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', pt: 'pt-PT', de: 'de-DE', zh: 'zh-CN' }[lang] || 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const lbl = m => m.replace("'", '′');

/* ---------- probabilities: exact by enumeration (2, 4), estimated by simulation (8) ---------- */
const ball = buildBall();
// 8 turns cannot be enumerated (18^8 ≈ 1.1e10): estimate once, seeded, in the page.
let engine = null;                                   // Rust → WebAssembly when it loads; null = JS fallback
function estimate(k, n, seed) { return { bins: histogram(walkBins(engine, ball, k, n, seed)), denominator: n }; }
// Precomputed with the same code path (node tools/cube/test.mjs asserts it): uniform, 8 turns, n = 100 000, seed 1729.
const EST8 = { bins: [32, 236, 1109, 3244, 8323, 87056], denominator: 100000 };
const DISTRIBUTIONS = { 8: { ...EST8, exact: false, ms: 0, k: 8 } };
function distribution(k) {
  if (DISTRIBUTIONS[k]) return DISTRIBUTIONS[k];
  const t0 = performance.now();
  const m = k <= 4 ? { ...exactDistribution('uniform', k, ball), exact: true } : { ...estimate(k, 100000, 1729), exact: false };
  m.ms = performance.now() - t0; m.k = k;
  return (DISTRIBUTIONS[k] = m);
}
const prob = (m, bin) => m.bins[bin] / m.denominator;
let k = 2, state = stickers, sampling = false, last = null, angle = 0, anim = null;
const history = [];
const cv = $('cube'), g = cv.getContext('2d');
function drawFrame() {
  const size = Math.round(cv.getBoundingClientRect().width * Math.min(2, devicePixelRatio || 1));
  if (cv.width !== size) cv.width = cv.height = size;
  g.clearRect(0, 0, size, size);
  if (!reduced) angle += .003;
  drawCube(g, size / 2, size / 2, size * .38, anim);
  requestAnimationFrame(drawFrame);
}
function drawCube(ctx, cx, cy, size, a) {
  const shown = a ? turn(state, a.move, 1 - (1 - a.p) ** 3) : state;
  const proj = v => { const [x, y, z] = rotate(rotate(v, 1, .61 + angle), 0, -.56); return [cx + x * size * .5, cy - y * size * .5, z]; };
  const active = a ? turnInfo(a.move) : null;
  for (let axis = 0; axis < 3; axis++) for (const layer of [-1, 0, 1]) {
    const on = active && active.axis === axis && active.sign === layer;
    ctx.beginPath(); for (let i = 0; i <= 48; i++) { const an = i * Math.PI / 24, p = [0, 0, 0]; p[axis] = layer * .83; p[(axis + 1) % 3] = 1.55 * Math.cos(an); p[(axis + 2) % 3] = 1.55 * Math.sin(an); const [x, y] = proj(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.strokeStyle = on ? '#ffd76a' : 'rgba(122,92,176,.35)'; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
  }
  shown.map(s => ({ s, q: proj(s.position.map((v, i) => v * .83 + s.normal[i] * .48)) })).sort((p, q) => p.q[2] - q.q[2]).forEach(({ s, q }) => {
    ctx.globalAlpha = q[2] < -.3 ? .55 : 1; ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(q[0], q[1], size * (.045 + .007 * q[2]), 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
}
function renderTable() {
  const m = distribution(k);
  $('ksel').replaceChildren(...[2, 4, 8].map(value => {
    const button = document.createElement('button');
    button.textContent = value;
    button.setAttribute('aria-pressed', value === k);
    button.onclick = () => {
      if (sampling) return;
      k = value;
      renderTable();
      runExperiment();
    };
    return button;
  }));
  const target = $('target');
  const selected = target.value || '0';
  target.replaceChildren(...m.bins.map((_, bin) => {
    const label = bin === 5 ? '≥ 5' : bin;
    return new Option(`d = ${label} · ${fmt(100 * prob(m, bin), 2)}%`, bin);
  }));
  target.value = selected;
  $('distribution-note').textContent = m.exact
    ? t('distribution_exact', { n: fmt(m.denominator), k, ms: fmt(m.ms) })
    : t('distribution_est', { n: fmt(m.denominator), k, v: LAB_VERSION });
  $('plaque').innerHTML = last ? t('plaque', { k: last.k, d: last.d ?? '≥ 5' }) : t('plaque0');
  $('log').replaceChildren(...history.slice(-24).map(d => {
    const mark = document.createElement('i');
    mark.textContent = d ?? '5+';
    return mark;
  }));
}

async function sample() {
  if (sampling) return;
  sampling = true;
  $('spin').disabled = $('reset').disabled = true;
  state = stickers;
  const seq = Array.from({ length: k }, () => moves[Math.floor(Math.random() * moves.length)]);
  for (const move of seq) {
    if (!reduced) {
      const start = performance.now();
      while (true) {
        const progress = Math.min(1, (performance.now() - start) / 230);
        anim = { move, p: progress };
        if (progress === 1) break;
        await new Promise(requestAnimationFrame);
      }
    }
    anim = null;
    state = turn(state, move);
  }
  const d = distanceOf(ball, seq.reduce((position, move) => applyMove(position, move), identity()));
  last = { k, d };
  history.push(d);
  $('msg').textContent = t('result', { seq: seq.map(lbl).join(' '), d: d ?? '≥ 5' });
  renderTable();
  sampling = false;
  $('spin').disabled = $('reset').disabled = false;
}

$('spin').onclick = sample;
$('reset').onclick = () => {
  history.length = 0;
  state = stickers;
  last = null;
  $('msg').textContent = '';
  renderTable();
};
let jobId = 0, experiment = null;
// the error band comes from C++ → WebAssembly (wilson.cpp); the JS line below is the identical fallback
let WCPP = null; fetch(new URL('../wilson.wasm', import.meta.url)).then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b, {})).then(({ instance }) => { WCPP = instance.exports; }).catch(() => {});
function wilson(x, n, z = 1.96) { if (WCPP && n) { WCPP.wilson(x, n, z); const o = new Float64Array(WCPP.memory.buffer, WCPP.out_ptr(), 3); return [o[1], o[2]]; } if (!n) return [0, 1]; const ph = x / n, den = 1 + z * z / n, c = (ph + z * z / (2 * n)) / den, h = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)) / den; return [Math.max(0, c - h), Math.min(1, c + h)]; }
function runExperiment() {
  const job = ++jobId;
  const m = distribution(k);
  const target = Number($('target').value);
  const p = prob(m, target);
  const N = Number($('samples').value);
  const seed = Math.max(0, Math.min(0xffffffff, parseInt($('seed').value, 10) || 1729));
  $('seed').value = seed;
  const bins = walkBins(engine, ball, k, N, seed);
  const conv = [];
  let count = 0, i = 0;
  experiment = { conv, p, N, exact: m.exact };
  const every = Math.max(1, Math.floor(N / 400));
  function chunk() {
    if (job !== jobId) return;
    const end = Math.min(N, i + Math.max(200, N / 60));
    for (; i < end; i++) {
      if (bins[i] === target) count++;
      if ((i + 1) % every === 0 || i === N - 1) conv.push([i + 1, count]);
    }
    experiment.count = count;
    experiment.n = i;
    drawExperiment();
    if (i < N) requestAnimationFrame(chunk);
  }
  chunk();
}
function svgChart(svg, draw) { const W = svg.clientWidth, H = svg.clientHeight; if (!W) return; svg.innerHTML = draw(W, H); }
function drawExperiment() {
  const h = experiment; if (!h) return;
  const mono = 'font-family="ui-monospace,monospace" font-size="11" fill="rgba(239,231,210,.55)"';
  svgChart($('conv'), (W, H) => {
    const m = { l: 46, r: 10, t: 10, b: 26 }, X = n => m.l + (W - m.l - m.r) * Math.log10(n) / Math.log10(h.N), ymax = Math.min(1, h.p * 3.2 + .01), Y = v => m.t + (H - m.t - m.b) * (1 - Math.min(ymax, v) / ymax);
    const pts = h.conv.filter(([n]) => n >= 10);
    const band = pts.map(([n, x]) => wilson(x, n));
    $('conv').dataset.engine = WCPP ? 'cpp' : 'js';
    let o = `<polygon points="${pts.map(([n], i) => `${X(n)},${Y(band[i][1])}`).concat(pts.map(([n], i) => `${X(n)},${Y(band[i][0])}`).reverse()).join(' ')}" fill="rgba(122,92,176,.28)"/>`;
    o += `<polyline points="${pts.map(([n, x]) => `${X(n)},${Y(x / n)}`).join(' ')}" fill="none" stroke="#b4a0d6" stroke-width="2"/>`;
    o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h.p)}" y2="${Y(h.p)}" stroke="#ffd76a" stroke-dasharray="4 5"/><text x="${W - m.r}" y="${Y(h.p) - 6}" text-anchor="end" font-family="ui-monospace,monospace" font-size="12" fill="#ffd76a">p = ${fmt(h.p, 4)}</text>`;
    [10, 100, 1000, 10000, 50000].filter(n => n <= h.N).forEach(n => { o += `<text x="${X(n)}" y="${H - 6}" text-anchor="middle" ${mono}>${fmt(n)}</text>`; });
    [0, ymax / 2, ymax].forEach(v => { o += `<text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" ${mono}>${fmt(v, 3)}</text>`; });
    return o;
  });
  const ph = h.count / Math.max(1, h.n);
  const variance = h.p * (1 - h.p) / Math.max(1, h.n);
  const z = variance ? fmt((ph - h.p) / Math.sqrt(variance), 2) : '—';
  $('stats').innerHTML = [[t('st_n'), fmt(h.n)], [t('st_p'), fmt(ph, 4)], [t('st_true') + (h.exact ? '' : ' (≈)'), fmt(h.p, 4)], [t('st_z'), z]]
    .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
$('play').onclick = runExperiment;
$('target').onchange = runExperiment;
new ResizeObserver(drawExperiment).observe($('conv'));

/* ---------- language + boot ---------- */
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = t(e.dataset.i18n));
  document.querySelectorAll('[data-i18n-html]').forEach(e => e.innerHTML = t(e.dataset.i18nHtml));
  $('foot').textContent = t('foot', { v: LAB_VERSION }) + (engine ? ' · engine: Rust → WebAssembly' + (engine.file === 'engine-simd.wasm' ? ' (SIMD)' : '') : '');
  renderTable(); drawExperiment();
}
try { engine = await loadBestEngine(); if (engine) engine.buildBall(ball.radius); } catch (e) { engine = null; }
applyLang();
mountPolyglot(code => { lang = code; applyLang(); });
requestAnimationFrame(drawFrame);
runExperiment();
