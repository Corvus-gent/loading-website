// One winter night, drawn at low resolution. The lantern follows you.
const cv = document.getElementById('night'), room = document.body.dataset.room, sky = room === 'map' || room === 'links';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const c = cv.getContext('2d');
let W, H, P, bufs, land, img, out, trees, crows, flakes, skaters, prop, pond, fires, moon;
const light = { x: 0, y: 0, tx: 0, ty: 0, held: false };
const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v => v / 16);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const signal = { level: 0 }; window.night = { signal, flock, lightAt };
const PLUM = '#5b3e8c', GOLD = '#ffc861', WOOD = '#6b4a35', DARK = '#2a211f', SNOW = '#f0f4ff';

function brush(x) { return {
  r(col, a, b, w = 1, h = 1) { x.fillStyle = col; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); },
  line(col, x0, y0, x1, y1, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) this.r(col, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w, w); },
  art(rows, a, b, pal) { rows.forEach((row, j) => [...row].forEach((ch, i) => pal[ch] && this.r(pal[ch], a + i, b + j))); },
  disc(col, a, b, rad) { for (let j = -rad; j <= rad; j++) { const w = Math.floor(Math.sqrt(rad * rad - j * j)); this.r(col, a - w, b + j, 2 * w + 1, 1); } } }; }
const layer = () => { const e = document.createElement('canvas'); e.width = W; e.height = H; const x = e.getContext('2d', { willReadFrequently: true }); return { x, b: brush(x) }; };

const wide = () => W / H > 1;
const hz = () => H * (sky ? .8 : wide() ? .56 : .62);
const farY = x => hz() - 5 + Math.sin(x * .021 + 1) * 5 + Math.sin(x * .05) * 2;
const words = (x, y) => wide() ? x < W * .36 && y < hz() : y < H * (document.body.dataset.room === 'home' ? .36 : .5); // keep the sky quiet behind text
const midY = x => hz() + H * .05 + Math.sin(x * .013 + 2) * 5;
const foreY = x => { const t = x / W; return hz() + H * (wide() ? .2 - .1 * t : .13 - .03 * t) + Math.sin(x * .03) * 3; };

// Moon phase from the date: 0 new, .5 full.
const phase = () => (((Date.now() / 864e5 - 10962.76) / 29.530588) % 1 + 1) % 1;

// The five bright stars of Corvus, the crow.
const STARS = [['Gienah', 0, 6], ['Algorab', 34, 0], ['Kraz', 40, 34], ['Minkar', 6, 38], ['Alchiba', 0, 50]];
const starAt = i => { if (sky) { const z = wide() ? 1.7 : 1.35; return [Math.round(W * (wide() ? .54 : room === 'links' ? .54 : .28) + STARS[i][1] * z), Math.round(H * (wide() ? .16 : .3) + STARS[i][2] * z)]; } const s = wide() ? 1 : .8, ox = wide() ? W * .47 : W * .62, oy = wide() ? H * .1 : H * .045; return [Math.round(ox + STARS[i][1] * s), Math.round(oy + STARS[i][2] * s * .8)]; };

function build() {
  const w = cv.clientWidth, h = cv.clientHeight; P = w < 700 ? 3 : 4;
  W = Math.ceil(w / P); H = Math.ceil(h / P); cv.width = W; cv.height = H; seed = 7;
  const S = layer(), G = layer(), M = layer(), U = layer(); // sky, ground, emits, unseen
  // Sky, banded and dithered
  const bands = ['#0f1c44', '#142552', '#1b3165', '#244079', '#31548f', '#4a72ab'];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = Math.min(1, y / hz()) ** 1.5 * (bands.length - 1), k = Math.floor(v);
    S.b.r(bands[Math.min(bands.length - 1, k + (v - k > bayer[(y & 3) * 4 + (x & 3)] ? 1 : 0))], x, y);
  }
  for (let i = 0; i < W * H / 420; i++) { const x = rnd() * W, y = rnd() * hz() * .8, k = rnd() > .8; if (!words(x, y)) S.b.r(k ? '#eaf4ff' : '#6f93c8', x, y); }
  STARS.forEach((s, i) => { const [x, y] = starAt(i); S.b.r('#cfe4ff', x, y); });
  // Moon, tonight's real phase
  const home = room === 'home', mr = wide() ? 10 : home ? 8 : 6; moon = { x: Math.round(W * (wide() ? .87 : home ? .84 : room === 'gabe' || room === 'links' ? .86 : .5)), y: Math.round(wide() ? Math.max(H * .16, 31) : H * (home ? .22 : room === 'gabe' ? .46 : .045)), r: mr };
  const ph = phase();
  for (let j = -mr; j <= mr; j++) { const half = Math.sqrt(mr * mr - j * j);
    for (let i = -Math.floor(half); i <= half; i++) { const edge = Math.cos(ph * 2 * Math.PI) * half, on = ph < .5 ? i > edge : i < -edge;
      M.b.r(on ? ((i * 3 + j * 5) % 11 === 0 ? '#cfdcf0' : '#f4f7ff') : '#1f376b', moon.x + i, moon.y + j); } }
  // Far hill with the three towers of Ghent
  const g = G.b;
  for (let x = 0; x < W; x++) g.r('#a9bfdc', x, farY(x), 1, H);
  const tw = wide() ? W * .5 : W * .16, ty = farY(tw) + 3, st = '#7d8396';
  const tower = (x, w, h2) => { g.r(st, x, ty - h2, w, h2 + 4); g.r('#646a7e', x + w - 2, ty - h2, 2, h2 + 4); };
  if (room !== 'sf') {
  tower(tw, 9, 21); [0, 3, 6].forEach(i => g.r(st, tw + i, ty - 25, 2, 5)); g.r(st, tw - 9, ty - 9, 9, 12); g.line(st, tw - 9, ty - 9, tw - 5, ty - 13); g.line(st, tw - 5, ty - 13, tw - 1, ty - 9);
  tower(tw + 20, 7, 27); g.r(st, tw + 21, ty - 31, 5, 4); g.r(st, tw + 22, ty - 35, 3, 4); g.r(st, tw + 23, ty - 39, 1, 4); g.r(GOLD, tw + 22, ty - 40, 3, 1);
  tower(tw + 39, 10, 24); g.r(st, tw + 40, ty - 28, 8, 4); [0, 8].forEach(i => g.r(st, tw + 39 + i, ty - 29, 2, 6)); g.r(st, tw + 49, ty - 11, 14, 14);
  for (let i = -28; i < 78; i += 7) { const hh = 4 + rnd() * 5; g.r('#8d7f86', tw + i, ty - hh, 6, hh + 5); g.r(SNOW, tw + i, ty - hh - 1, 6, 1); }
  // The belfry has as many lit windows as the clock has hours
  const hours = new Date().getHours() % 12 || 12;
  for (let i = 0; i < hours; i++) M.b.r(GOLD, tw + 21 + (i % 3) * 2, ty - 24 + Math.floor(i / 3) * 4, 1, 2);
  }
  // Middle ground and frozen ponds
  for (let x = 0; x < W; x++) g.r('#cddcf0', x, midY(x), 1, H);
  pond = { x: W * (wide() ? .48 : .5), y: hz() + H * (wide() ? .095 : .085), a: W * (wide() ? .13 : .26), b: Math.max(4, H * .022) };
  for (let j = -pond.b; j <= pond.b; j++) { const ww = pond.a * Math.sqrt(1 - (j / pond.b) ** 2) + (j % 2 ? 2 : 0); g.r(j % 3 ? '#8fb4cc' : '#a9cbdf', pond.x - ww, pond.y + j, ww * 2, 1); }
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = midY(x) + rnd() * 5, hh = 3 + rnd() * 5; g.r('#5d5148', x, y - hh, 1, hh); g.r('#7d6d60', x - 1, y - hh - 2, 3, 3); }
  // Foreground snow
  for (let x = 0; x < W; x++) { g.r(SNOW, x, foreY(x), 1, H); if (x % 5 < 3) g.r('#d5e2f5', x, foreY(x) + 7 + Math.sin(x * .09) * 3, 1, 1); }
  for (let i = 0; i < W * H / 260; i++) { const x = rnd() * W, y = foreY(x) + 5 + rnd() * H * .4; g.r('#d9e5f7', x, y, 2 + rnd() * 4, 1); }
  // Trees, black against the snow
  trees = []; crows = [];
  const spots = wide() ? [[.77, 3, 1.15], [.865, 4, 1.3], [.965, 3, 1.05]] : [[.06, 3, .7], [.93, 3, .8]];
  const branch = (x, y, a, len, w, d) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.line(d > 3 ? '#4a3b36' : '#35292a', x, y, x2, y2, Math.max(1, Math.round(w)));
    if (d > 2 && Math.abs(Math.cos(a)) > .5) g.line(SNOW, x, y - 1, x2, y2 - 1);
    if (d >= 6 || len < 3) { if (rnd() > .93 && y2 > 6) crows.push({ x: x2, y: y2 - 3, vx: 0, vy: 0, fly: false, f: rnd() * 9 }); return; }
    const n = d < 2 ? 3 : 2; for (let i = 0; i < n; i++) branch(x2, y2, a + (i - (n - 1) / 2) * (.75 + rnd() * .35) + (rnd() - .5) * .3, len * (.66 + rnd() * .16), w * .62, d + 1);
  };
  for (const [fx, w, s] of spots) { if (sky || (room === 'sf' && fx < .9)) continue; const x = W * fx, y = foreY(x) + 6; trees.push({ x, y, w: w + 1 }); branch(x, y, -Math.PI / 2 + (rnd() - .5) * .16, H * .125 * s, w * 1.2, 0); g.r(SNOW, x - 3, y - 1, w * 1.2 + 6, w * 1.2 + 4); }
  // The thing that lives in this room
  const px = Math.round(W * (wide() ? .64 : .52)), py = Math.round(foreY(px) + (wide() ? 12 : 15)); prop = { x: px, y: py, ax: px, ay: py - 12 }; fires = [];
  (props[room] || props.home)(g, M.b, U.b, px, py);
  crows = crows.filter(k => Math.abs(k.x - px) > 24 || k.y < py - 62 || room === 'home');
  // Five crows hide in the dark, at home only
  const eggs = [...document.querySelectorAll('[data-egg]')];
  eggs.forEach((e, i) => { const [ex, ey] = wide() ? [[.3, .86], [.93, .8], [.56, .665], [.72, .93], [.4, .55]][i] : [[.2, .8], [.86, .9], [.44, .665], [.6, .97], [.75, .59]][i];
    const x = Math.round(ex * W), y = Math.round(ey * H); U.b.art(CROW, x - 4, y - 3, { '#': PLUM, o: GOLD });
    e.style.left = x * P + 'px'; e.style.top = y * P + 'px'; e.onfocus = () => { if (e.matches(':focus-visible')) { lightAt(x * P, y * P); if (still) frame(); } }; });
  const hs = document.querySelector('[data-prop]'); if (hs) { hs.style.left = px * P + 'px'; hs.style.top = (py - 10) * P + 'px'; }
  const mb = document.querySelector('[data-moon]'); if (mb) { mb.style.left = moon.x * P + 'px'; mb.style.top = moon.y * P + 'px'; }
  // Five brightness steps, computed once
  const px4 = l => l.x.getImageData(0, 0, W, H).data, s = px4(S), gd = px4(G), m = px4(M), u = px4(U);
  img = c.createImageData(W, H); out = new Uint32Array(img.data.buffer); land = new Uint8Array(W * H);
  bufs = [0, .3, .56, .8, 1].map(() => new Uint32Array(W * H));
  const pack = (r, gg, b) => (255 << 24 | Math.min(255, b) << 16 | Math.min(255, gg) << 8 | Math.min(255, r)) >>> 0;
  for (let i = 0; i < W * H; i++) { const j = i * 4;
    if (m[j + 3]) { const v = pack(m[j], m[j + 1], m[j + 2]); bufs.forEach(b => b[i] = v); land[i] = 2; continue; }
    const on = gd[j + 3] > 0; land[i] = on ? 1 : 0; const q = on ? gd : s, r = q[j], gg = q[j + 1], b = q[j + 2], lum = r * .3 + gg * .59 + b * .11;
    const n = on ? [lum * .27 + r * .05 + 4, lum * .41 + 12, lum * .62 + 34] : [r, gg, b], d = on ? [r, gg * .93, b * .76] : [r + 34, gg + 27, b + 10];
    [0, .3, .56, .8, 1].forEach((k, z) => { const h2 = u[j + 3] && z > 1; bufs[z][i] = h2 ? pack(u[j], u[j + 1], u[j + 2]) : pack(n[0] + (d[0] - n[0]) * k, n[1] + (d[1] - n[1]) * k, n[2] + (d[2] - n[2]) * k); });
  }
  flakes = Array.from({ length: still ? 0 : Math.round(W * H / 520) }, () => ({ x: Math.random() * W, y: Math.random() * H, z: .3 + Math.random() * .7 }));
  skaters = Array.from({ length: wide() ? 5 : 4 }, (_, i) => ({ p: i * 1.7, s: .004 + i * .0011, col: ['#c0392b', '#2b2340', '#3f6b52', '#8a4b2a', '#2f4a86'][i] }));
  if (!light.held) { light.x = light.tx = prop.ax; light.y = light.ty = prop.ay; }
}

const CROW = ['..##.....', '.#o##....', '##.####..', '....#####', '.....#..#'], PERCH = ['.##..', '####.', '.####', '..#.#'];
const MAN = ['..hh..', '..ff..', '.cccc.', '.cccc.', '.cccc.', '..cc..', '..ll..', '..ll..'];
const man = (b, x, y, coat, hat = DARK) => b.art(MAN, x - 3, y - 8, { h: hat, f: '#e0b08c', c: coat, l: DARK });

const props = {
  home(g, m, u, x, y) { // Diogenes in his barrel
    for (let i = 0; i < 26; i++) { const h = 17 + Math.round(Math.sin(i / 25 * Math.PI) * 4); g.r(i % 5 ? '#8b5a36' : '#6d4327', x + i, y - h, 1, h); }
    [3, 21].forEach(i => g.r('#3b3f4c', x + i, y - 19, 2, 19)); g.r(SNOW, x + 2, y - 21, 22, 2); g.r(SNOW, x + 7, y - 22, 12, 1);
    g.disc(DARK, x + 2, y - 9, 7); g.art(['..www..', '.wwfw..', '.wfff..', '.bbbf..', '.bbbb..', 'gggggg.', 'ggggggg', 'ggggggg', 'ggggggg'], x - 3, y - 14, { w: '#e9e6dc', f: '#dda981', b: '#d5d1c4', g: '#8a93a8' });
    g.line('#dda981', x - 3, y - 7, x - 9, y - 10); g.r('#3b3f4c', x - 12, y - 11, 5, 1); m.r(GOLD, x - 11, y - 10, 3, 4); g.r('#3b3f4c', x - 12, y - 6, 5, 1);
    [[-22, 0], [34, 1]].forEach(([d, k]) => g.art(k ? ['....#.', '...###', '#####.', '####..', '#..#..'] : ['.#....', '###...', '.#####', '..####', '..#..#'], x + d, y - 4, { '#': k ? '#4a3a33' : '#a8794f' }));
    prop.ax = x - 10; prop.ay = y - 8;
  },
  wifi(g, m, u, x, y) { for (let i = 0; i < 52; i++) { const w = 9 - i * .15; g.r('#4c5569', x - w, y - i); g.r('#4c5569', x + w, y - i); if (i % 8 < 1) g.line('#4c5569', x - w, y - i, x + w, y - i - 7 > y - 52 ? y - i - 7 : y - 52); } g.r('#4c5569', x, y - 62, 1, 11); m.r('#ff6b5e', x - 1, y - 64, 3, 2); g.r('#8b5a36', x + 14, y - 11, 16, 11); g.r(SNOW, x + 12, y - 14, 20, 3); m.r(GOLD, x + 18, y - 8, 4, 4); prop.ay = y - 30; prop.top = y - 63; },
  shop(g, m, u, x, y) { g.r('#6d4327', x - 22, y - 28, 2, 28); g.r('#6d4327', x + 22, y - 28, 2, 28); for (let i = 0; i < 50; i++) g.r(Math.floor(i / 6) % 2 ? '#f0ead8' : PLUM, x - 24 + i, y - 34, 1, 8 + (i % 6 > 0 && i % 6 < 5 ? 2 : 0)); g.r(SNOW, x - 25, y - 36, 52, 2); g.r('#7a5236', x - 20, y - 24, 42, 14); for (let j = 0; j < 14; j += 3) g.r('#5b3b27', x - 20, y - 24 + j, 42, 1); g.r('#8b5a36', x - 24, y - 10, 50, 10); for (let i = 0; i < 50; i += 8) g.r('#6d4327', x - 24 + i, y - 10, 1, 10); prop.ay = y - 20; },
  dobronx(g, m, u, x, y) { g.r('#39405a', x - 34, y - 5, 68, 5); g.r('#c9ced9', x - 30, y - 7, 60, 2); for (const i of [-32, -19, 0, 19, 32]) g.r('#20253a', x + i - 1, y - 27, 3, 27); for (let i = -30; i < 31; i++) for (let j = 0; j < 17; j++) if ((i + j) % 4 === 0 || (i - j + 80) % 4 === 0) g.r('#7c869e', x + i, y - 25 + j); g.r(PLUM, x - 33, y - 28, 67, 2); g.r(SNOW, x - 33, y - 29, 67, 1); [-14, 12].forEach(i => { m.r('#fff3cf', x + i, y - 38, 5, 2); g.r('#20253a', x + i + 2, y - 36, 1, 9); }); man(g, x - 8, y - 7, '#e8ecf5'); man(g, x + 9, y - 7, '#2f4a86'); },
  os(g, m, u, x, y) { g.r('#b9b2a0', x - 17, y - 34, 34, 26); g.r('#8f8878', x + 14, y - 34, 3, 26); m.r('#122a4e', x - 13, y - 31, 25, 18); ['#a9d4f5', '#a9d4f5', GOLD].forEach((k, i) => m.r(k, x - 11, y - 29 + i * 4, [12, 17, 7][i], 1)); m.art(CROW, x - 1, y - 21, { '#': '#a98bdc', o: GOLD }); g.r('#9d9685', x - 10, y - 8, 20, 3); g.r('#b9b2a0', x - 21, y - 5, 42, 5); for (let i = 0; i < 38; i += 3) g.r('#6f6a5d', x - 19 + i, y - 4, 2, 2); g.r(SNOW, x - 18, y - 36, 36, 2); prop.ay = y - 20; },
  map(g, m, u, x, y) { const b = H * .9; man(g, x, b, '#8a4b2a'); g.line('#3b3f4c', x + 5, b, x + 9, b - 8); g.line('#3b3f4c', x + 12, b, x + 9, b - 8); g.line('#c9a24d', x + 4, b - 6, x + 15, b - 13, 2); prop.ay = b - 6; prop.ax = x + 9; },
  bjj(g, m, u, x, y) { for (let j = 0; j < 14; j++) g.r(j % 5 ? PLUM : '#6f4fa6', x - 27 - j, y - 13 + j, 54 + j * 2, 1); g.r('#3f2a66', x - 40, y + 1, 80, 2); y -= 1; g.art(['...hh.........', '...ff...hh....', '.wwwwww.ff....', '.wwwwwwwbbb...', 'wwww.wwbbbbb..', 'www.....bbbbb.', '.ppp...bbbbb..', 'wwwww..bb.bbb.', 'ww..ww.bb...bb', 'ww...ww.bb..bb'], x - 8, y - 13, { h: DARK, f: '#e0b08c', w: '#f5f5f0', b: '#3b62b0', p: '#7a4bb8' }); g.r('#6d4327', x + 26, y - 24, 2, 21); g.r('#f5f5f0', x + 20, y - 22, 13, 9); g.r('#7a4bb8', x + 20, y - 15, 13, 1); },
  join(g, m, u, x, y) { g.line('#5b3b27', x - 6, y, x + 6, y - 3, 2); g.line('#5b3b27', x - 6, y - 3, x + 6, y, 2); fires.push([x, y - 3]); man(g, x - 17, y + 1, PLUM); man(g, x - 26, y + 4, '#3f6b52'); man(g, x + 17, y + 1, '#8a4b2a'); g.r('#7a5236', x + 24, y + 1, 11, 3); prop.ay = y - 6; },
  cv(g, m, u, x, y) { g.r('#6d4327', x, y - 42, 3, 42); [[-22, -40, '#8b5a36'], [3, -31, '#9a6a42'], [-18, -22, '#8b5a36']].forEach(([a, b, k], i) => { g.r(k, x + a, y + b, 22, 6); g.r(k, i === 1 ? x + a + 22 : x + a - 2, y + b + 1, 2, 4); g.r('#4a2f1e', x + a + 4, y + b + 2, 13, 1); g.r(SNOW, x + a, y + b - 1, 22, 1); }); man(g, x + 14, y + 1, PLUM); g.r('#8b5a36', x + 18, y - 3, 6, 4); prop.ay = y - 22; },
  jane(g, m, u, x, y) { g.r('#6d4327', x - 33, y - 11, 74, 12); for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) g.r((i + j) % 2 ? '#3a3150' : '#e9e3d2', x - 30 + i * 5 + j * 2, y - 8 + j * 2, 5, 2); const pc = (a, h, k) => { g.r(k, a - 3, y - 5, 7, 2); g.r(k, a - 1, y - 5 - h, 3, h); g.disc(k, a, y - 6 - h, 2); }; pc(x - 18, 5, '#e9e3d2'); pc(x - 7, 5, '#e9e3d2'); pc(x + 8, 12, '#3a3150'); g.r(GOLD, x + 7, y - 21, 3, 1); g.r('#a9c4ea', x + 20, y - 15, 11, 11); g.r('#dbe8fb', x + 20, y - 15, 10, 10); [[22, -13], [25, -10], [28, -7]].forEach(([a, b]) => g.r(DARK, x + a - 1, y + b, 2, 2)); prop.ay = y - 12; },
  google(g, m, u, x, y) { g.r('#8790a6', x - 16, y - 16, 34, 16); for (let j = 0; j < 14; j++) { const w = Math.sqrt(1 - (j / 14) ** 2) * 17; g.r('#c5cddd', x + 1 - w, y - 17 - j, w * 2, 1); } g.r('#20253a', x + 4, y - 31, 5, 13); g.line('#5d6780', x + 5, y - 24, x + 18, y - 37, 3); g.r('#20253a', x - 3, y - 9, 6, 9); m.r(GOLD, x - 12, y - 11, 3, 4); g.r(SNOW, x - 18, y - 18, 38, 2); prop.ay = y - 18; },
  sf(g, m, u, x, y) { const b = Math.round(hz() + H * .05), a0 = Math.round(W * .52), a1 = Math.round(W * .8), k = '#b5472f', top = b - Math.round(H * .24); for (let i = Math.round(W * .4); i < W; i++) g.r(k, i, b - 9, 1, 2); for (const t of [a0, a1]) { g.r(k, t, top, 2, b - top + 8); g.r(k, t + 5, top, 2, b - top + 8); for (let j = top + 3; j < b - 9; j += 9) g.r(k, t, j, 7, 2); m.r('#ff6b5e', t + 3, top - 2); } const mid = (a0 + a1) / 2 + 3, hw = (a1 - a0) / 2; for (let i = Math.round(W * .4); i < W; i++) { const cx = i <= a1 && i >= a0 ? (i - mid) / hw : i < a0 ? 1 - (a0 - i) / hw * 1.1 : 1 - (i - a1) / hw * 1.1, cy = b - 11 - Math.max(0, cx) ** 2 * (b - 11 - top), yy = i <= a1 && i >= a0 ? b - 11 - cx * cx * (b - 11 - top) : cy; g.r(k, i, yy); if (i % 4 === 0) g.r(k, i, yy, 1, b - 9 - yy); } man(g, x, y, PLUM); prop.ay = b - 14; prop.ax = Math.round(mid); }
};
props.call = (g, m, u, x, y) => { // the phone box
  const k = '#b3322a', d = '#8a231d'; g.r(d, x - 13, y - 3, 27, 3); g.r(k, x - 12, y - 46, 25, 43); g.r(d, x + 10, y - 46, 3, 43); g.r(k, x - 13, y - 50, 27, 5); g.r(k, x - 10, y - 53, 21, 3); g.r(SNOW, x - 13, y - 52, 27, 2); g.r(SNOW, x - 9, y - 55, 19, 2); m.r('#fff3cf', x - 9, y - 49, 18, 2);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) m.r(j < 3 || i !== 1 ? '#ffd98a' : '#e9b85a', x - 9 + i * 6, y - 43 + j * 7, 5, 6);
  m.art(['.hhhh.', '.ffff.', '.ffffp', 'ccccfp', 'cccccc', 'cccccc', 'cccccc', '.cccc.'], x - 4, y - 28, { h: PLUM, f: '#dda981', c: '#2b3560', p: DARK }); m.r('#2b3560', x - 3, y - 20, 4, 9);
  g.r('#4a3b36', x + 40, y - 58, 2, 60); g.r('#4a3b36', x + 35, y - 55, 12, 1); for (let i = 0; i <= 27; i++) g.r('#3a3150', x + 13 + i, y - 50 - i * .2 + Math.sin(i / 27 * Math.PI) * 5); for (let i = 0; i < W - x - 41; i++) g.r('#3a3150', x + 41 + i, y - 55 + Math.sin(i / 60 * Math.PI) ** 2 * 7);
  prop.ay = y - 26; prop.top = y - 52; };
props.music = (g, m, u, x, y) => { // the gramophone
  g.r('#6d4327', x - 16, y - 12, 32, 12); g.r('#8b5a36', x - 18, y - 14, 36, 3); g.r('#4a2f1e', x - 12, y - 8, 24, 1); g.r(DARK, x - 14, y - 16, 28, 2); g.r('#c23b2e', x - 3, y - 16, 6, 1); g.line('#c9a24d', x + 13, y - 16, x + 13, y - 27, 2);
  for (let j = 0; j < 26; j++) { const w = 2 + (j / 25) ** 1.7 * 17, a = x + 11 - j * .75, b = y - 27 - j; for (let i = -w; i <= w; i++) g.r(Math.abs(i) > w - 1.4 ? '#8a6a24' : Math.round((i / w + 1) * 3) % 2 ? '#d8ab4b' : '#eec468', a + i, b + Math.abs(i) * .28); } g.line('#c9a24d', x + 13, y - 17, x + 2, y - 17); g.r(SNOW, x - 18, y - 15, 4, 1);
  man(g, x - 30, y + 2, PLUM); prop.ax = x - 6; prop.ay = y - 34; prop.top = y - 50; };
props.legion = props.join; props.links = props.map;
props.gabe = (g, m, u, x, y) => { // the duck, a builder, a board
  const Y = '#f4c21f', S = '#d79a12'; g.disc(Y, x + 4, y - 27, 9); for (let j = 0; j < 19; j++) { const w = Math.sqrt(1 - ((j - 9) / 10) ** 2) * 18; g.r(j > 13 ? S : Y, x + 3 - w, y - 19 + j, w * 2, 1); } g.r(Y, x + 19, y - 19, 4, 5); g.r(S, x + 9, y - 13, 9, 2); g.r('#e8742c', x - 9, y - 27, 8, 4); g.r('#b9531b', x - 9, y - 25, 8, 1); g.r('#fff', x - 1, y - 31, 3, 3); g.r(DARK, x - 1, y - 30, 2, 2); g.r(SNOW, x - 1, y - 37, 10, 2);
  man(g, x - 24, y + 2, '#2f3f73', PLUM); g.r('#8f97a8', x - 22, y - 3, 5, 3); g.r('#c5cddd', x - 18, y - 6, 1, 4);
  for (let j = 0; j < 34; j++) { const w = Math.sin((j + 2) / 37 * Math.PI) * 4; g.r('#2587c4', x + 33 - w, y - 34 + j, w * 2 + 1, 1); g.r('#f7fbff', x + 33, y - 34 + j, 1, 1); }
  prop.ax = x - 14; prop.ay = y - 12; }; props.work = props.shop; props.lab = props.google; props.play = props.dobronx; props.support = props.home;

function lightAt(x, y) { light.held = true; light.tx = x / P; light.ty = y / P; }
function flock() { crows.forEach((k, i) => setTimeout(() => { k.fly = true; k.vx = -.7 - Math.random() * .9; k.vy = -.5 - Math.random() * .5; }, i * 40)); }
let up = false, found = new Set(sky ? [0, 1, 2, 3, 4] : []); window.night.flip = () => up = !up; window.night.star = i => found.add(i);

let t = 0;
function frame() {
  t++; light.x += (light.tx - light.x) * (still ? 1 : .16); light.y += (light.ty - light.y) * (still ? 1 : .16);
  const R = Math.min(W, H * 1.4) * (wide() ? .24 : .42) * (still ? 1 : 1 + Math.sin(t * .13) * .02 + Math.sin(t * .31) * .015);
  const lx = light.x, ly = light.y, dark = shadow(lx, ly, R);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const dx = x - lx, dy = (y - ly) * 1.12, d2 = dx * dx + dy * dy; let z = 0;
    if (d2 < R * R && !(land[i] === 1 && dark.has(i))) { const l = (1 - Math.sqrt(d2) / R) * (land[i] ? 6 : 2.6); z = Math.min(4, Math.floor(l + bayer[(y & 3) * 4 + (x & 3)])); }
    out[i] = bufs[z][i];
  }
  c.putImageData(img, 0, 0); live(); 
}
function shadow(lx, ly, R) { const s = new Set(); for (const k of trees) { const dx = k.x - lx, dy = k.y - ly, d = Math.hypot(dx, dy) || 1; if (d > R) continue; const L = 34 + d * .4;
  for (let i = 0; i < L; i++) { const w = k.w + i * .07; for (let j = 0; j < w; j++) { const x = Math.round(k.x + dx / d * i + j - i * .035), y = Math.round(k.y + Math.max(.12, Math.abs(dy / d) * .55) * i); if (x >= 0 && x < W && y < H) { s.add(y * W + x); s.add((y + 1) * W + x); } } } } return s; }
const lit = (x, y) => Math.hypot(x - light.x, y - light.y) < W * .13;
const q = brush(c);
function live() {
  for (const s of skaters) { if (!still) s.p += s.s * 3; const x = pond.x + Math.sin(s.p) * pond.a * .75, y = pond.y + Math.sin(s.p * 2.3) * pond.b * .5; if (sky) break; if (Math.abs(x - prop.x) < 17 && prop.y - 54 < y) continue; q.r(lit(x, y) ? s.col : '#17264c', x, y - 4, 2, 3); q.r(lit(x, y) ? '#e0b08c' : '#17264c', x, y - 5, 1, 1); q.r('#17264c', x + (Math.sin(s.p * 9) > 0 ? 1 : 0), y - 1); }
  for (const k of crows) { if (k.fly) { k.x += k.vx; k.y += k.vy; k.f += .35; const w = Math.floor(k.f) % 2; q.r('#0c1330', k.x, k.y, 3, 1); q.r('#0c1330', k.x - 2, k.y + (w ? -1 : 1), 2, 1); q.r('#0c1330', k.x + 3, k.y + (w ? -1 : 1), 2, 1); } else q.art(PERCH, k.x - 2, k.y - 1, { '#': '#0c1330' }); }
  if (found.size) { const pts = STARS.map((_, i) => starAt(i)); [...found].forEach(i => { const [x, y] = pts[i]; q.r(GOLD, x - 1, y, 3, 1); q.r(GOLD, x, y - 1, 1, 3); });
    [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4]].forEach(([a, b]) => { if (!found.has(a) || !found.has(b)) return; const n = Math.max(Math.abs(pts[a][0] - pts[b][0]), Math.abs(pts[a][1] - pts[b][1])); for (let i = 3; i < n - 2; i += 3) q.r('#a9d4f5', pts[a][0] + (pts[b][0] - pts[a][0]) * i / n, pts[a][1] + (pts[b][1] - pts[a][1]) * i / n); }); }
  for (const [x, y] of fires) for (let i = 0; i < 9; i++) { const h = 1 + Math.abs(Math.sin(t * .19 + i * 2.1)) * (5 - Math.abs(i - 4)) * 2; q.r(i % 3 ? '#ff9a3d' : GOLD, x - 4 + i, y - h, 1, h); }
  if (room === 'wifi') { const n = 3; for (let i = 0; i < n; i++) { const r = ((t * (.18 + signal.level * .9) + i * 14) % 42) + 4; for (let a = -.75; a <= .75; a += 1 / r) for (const s of [0, Math.PI]) q.r(r < 24 ? '#a9d4f5' : '#5d86bd', prop.x + Math.cos(a + s) * r, prop.top + Math.sin(a + s) * r); } }
  if (room === 'call') for (let i = 0; i < 3; i++) { const r = ((t * .22 + i * 12) % 36) + 5; if (t % 150 < 95) for (let a = -.6; a <= .6; a += 1.2 / r) for (const s of [0, Math.PI]) q.r('#ffd98a', prop.x + Math.cos(a + s) * r, prop.top + Math.sin(a + s) * r); }
  if (room === 'music') { const on = signal.level, n = on ? 9 : 4; for (let i = 0; i < n; i++) { const k = (t * (on ? .011 : .004) + i / n) % 1, x = prop.x - 8 - k * 70 + Math.sin(k * 9 + i) * 5, y = prop.top - 4 - k * 52 + Math.sin(k * 14 + i * 2) * 4, col = ['#ffc861', '#a9d4f5', '#eaf4ff', '#c9a6ff'][i % 4]; if (k > .93) continue; q.r(col, x, y, 2, 2); q.r(col, x + 1, y - 5, 1, 5); q.r(col, x + 2, y - 5, 2, 1); } }
  if (room === 'shop') { const n = still ? 6 : Math.floor(t / 22) % 9; for (let i = 0; i < 8; i++) { const x = prop.x - 21 + i * 6; q.r(i < n ? GOLD : '#3a4a78', x, prop.y - 23 + (i % 2), 2, 3); } }
  if (room === 'sf') for (let k = 0; k < 4; k++) for (let x = 0; x < W; x++) { const y = hz() - 3 + k * 5 + Math.sin(x * .03 + t * .006 * (k + 1) + k * 2) * 5; for (let j = 0; j < 7; j++) if (bayer[((y + j) & 3) * 4 + (x & 3)] < .5 - Math.abs(j - 3) * .13) q.r('#b9cde8', x, y + j); }
  for (const f of flakes) { f.y += (up ? -1 : 1) * f.z * .42; f.x += Math.sin(t * .012 + f.z * 9) * .18 - .08; if (f.y > H) f.y = 0; if (f.y < 0) f.y = H; if (f.x < 0) f.x += W; if (f.x >= W) f.x -= W; q.r(words(f.x, f.y) ? '#2d4d88' : lit(f.x, f.y) ? '#fff0c9' : f.z > .75 ? '#eaf4ff' : '#8fb1dd', f.x, f.y); }
}
const move = e => { if (!W) return; const b = cv.getBoundingClientRect(); lightAt(e.clientX - b.left, e.clientY - b.top); if (still) frame(); };
addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', move, { passive: true });
addEventListener('touchmove', e => move(e.touches[0]), { passive: true });
let last = 0, seen = true; new IntersectionObserver(e => seen = e[0].isIntersecting).observe(cv);
const loop = now => { if (seen && W && now - last > 32) { last = now; frame(); } requestAnimationFrame(loop); };
let lw = 0, lh = 0; const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === lw && h === lh)) return; lw = w; lh = h; build(); frame(); };
size(); new ResizeObserver(size).observe(cv); if (!still) requestAnimationFrame(loop);
