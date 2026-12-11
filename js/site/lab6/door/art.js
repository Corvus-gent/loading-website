import {lasers, neon, plane} from './motion.generated.js';

// Drawing instructions from docs/lab6/lab6-door-scene.reference.js.
export const BW = 388, BH = 244, OX = 24, OY = 16, M = 16, Q = 2;
export const SW = BW + 2 * OX, SH = BH + OY + 8;
export const ATLAS_WIDTH = SW + 2 * M;
// Source rows occupied by the plane, lasers, harbour lights/boats and weather.
const liveBands = [[30, 18], [0, 88], [104, 36], [0, SH]];
let atlasHeight = 0;
export const liveRects = liveBands.map(([top, height]) => {
  const offset = atlasHeight;
  atlasHeight += height;
  return {top, height, offset};
});
const XL = -(M + OX), XR = BW + OX + M;

export function createArt(mk) {
  const C = { night: '#0b0e2a', indigo: '#2a1f6e', deep: '#141238', mtn: '#231c66', red: '#e8313a', lacquer: '#8c1424', blood: '#c8102e', gold: '#ffcc4d', brass: '#c8a040', cream: '#f4e9c8', cyan: '#43d7e6', jade: '#2fd48c', pink: '#ff8cc0', grey: '#6f6aa8', light: '#9b97c9', silver: '#d9dbe6', bld: '#1b2052', bld2: '#222a66' };
  const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let g = null;
  const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const D = (base, dot, x, y, w, h, mode) => {
    if (base) R(base, x, y, w, h);
    g.fillStyle = dot;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = x + i, Y = y + j;
      if (mode === 50 ? ((X + Y) & 1) === 0 : ((X & 1) === 0 && (Y & 1) === 0)) g.fillRect(X, Y, 1, 1);
    }
  };
  // crisp glyphs: draw at art size, keep only solid pixels, then place on the art grid
  const glyphs = {};
  const glyph = (ch, size, color) => {
    const key = ch + size + color;
    if (glyphs[key]) return glyphs[key];
    const w = Math.ceil(size * (ch.length > 1 ? ch.length * 0.62 : 1) + 4), h = Math.ceil(size * 1.4);
    const c = mk(w, h), x = c.getContext('2d');
    x.font = size + 'px DotGothic16, "Noto Sans TC", "Noto Sans CJK TC", monospace'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = color;
    x.fillText(ch, w / 2, Math.round(size * 1.05));
    const d = x.getImageData(0, 0, w, h);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= 120 ? 255 : 0;
    x.putImageData(d, 0, 0);
    return (glyphs[key] = { c, w, h, base: Math.round(size * 1.05) });
  };
  const T = (ch, cx, y, size, color) => { const gl = glyph(ch, size, color); g.imageSmoothingEnabled = false; g.drawImage(gl.c, Math.round(cx - gl.w / 2), Math.round(y - gl.base)); };
  const RH = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x / 2, y / 2, w / 2, h / 2); };
  const disc = (c, cx, cy, r) => { for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy + 0.25)); RH(c, cx - hw, cy + dy, 2 * hw + 1, 1); } };
  const FONT3 = { T: ['###', '.#.', '.#.', '.#.', '.#.'], A: ['.#.', '#.#', '###', '#.#', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'] };
  const tiny = (word, x, y, color) => { for (let k = 0; k < word.length; k++) FONT3[word[k]].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '#') R(color, x + k * 4 + i, y + j, 1, 1); }); };
  const ridge = (pts, color, base) => {
    g.fillStyle = color;
    for (let x = XL; x < XR; x += 2) {
      let y = pts[pts.length - 1][1];
      for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; if (x >= a[0] && x <= b[0]) { y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); break; } }
      y = Math.round(y); g.fillRect(x, y, 2, base - y);
    }
  };
  const layer = () => { const c = mk((SW + 2 * M) * Q, SH * Q); g = c.getContext('2d'); g.setTransform(Q, 0, 0, Q, (M + OX) * Q, OY * Q); return c; };

  // far sky
  const sky = layer();
  R(C.night, XL, -OY, XR - XL, SH);
  D(null, '#17134a', XL, 30, XR - XL, 24, 25);
  D(null, '#1b1652', XL, 54, XR - XL, 26, 50);
  D('#1f1850', '#4a1838', XL, 80, XR - XL, 28, 25);
  const r1 = rng(66);
  for (let i = 0; i < 46; i++) { const x = Math.floor(r1() * (XR - XL)) + XL, y = Math.floor(r1() * 70) - OY; if (x > 328 && x < 358 && y > 34 && y < 64) continue; R(r1() < 0.7 ? C.cream : C.gold, x, y, 1, 1); }
  const mx = 342, my = 48, mr = 8;
  for (let dy = -mr; dy <= mr; dy++) { const hw = Math.floor(Math.sqrt(mr * mr - dy * dy + 0.5)); R(C.cream, mx - hw, my + dy, 2 * hw + 1, 1); }
  ['.X.X...', '.X.X...', 'XXXX...', 'XXXXXX.', '.XXXXXX', '..X..X.'].forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'X') R('#c9bb92', mx - 3 + i, my - 2 + j, 1, 1); });

  // the Peak, far away
  const mtn = layer();
  ridge([[XL, 84], [30, 76], [55, 66], [70, 60], [80, 57], [90, 60], [110, 68], [140, 74], [170, 78], [200, 76], [230, 78], [260, 80], [300, 82], [340, 84], [XR, 86]], C.mtn, 112);
  R(C.cream, 75, 53, 11, 2); R(C.cream, 75, 52, 1, 1); R(C.cream, 85, 52, 1, 1); R(C.light, 79, 55, 2, 2);
  for (let i = 0; i < 6; i++) R(C.gold, 90 + i * 3, 62 + i * 3, 1, 1);
  ridge([[XL, 96], [60, 92], [120, 94], [180, 90], [240, 92], [300, 90], [XR, 94]], C.deep, 112);

  // city and harbour
  const city = layer();
  const lights = [];
  const r2 = rng(8);
  const tower = (x, w, top) => {
    R(C.bld, x, top, w, 106 - top); R('#2e3580', x, top, w, 1);
    for (let yy = top + 2; yy < 105; yy += 3) for (let xx = x + 1; xx < x + w - 1; xx += 2) if (r2() < 0.28) lights.push([xx, yy, [C.gold, C.gold, C.cream, C.cream, C.red][Math.floor(r2() * 5)], r2()]);
  };
  [[-40, 8, 88], [-32, 8, 92], [-24, 8, 84], [-16, 8, 90], [-8, 8, 84], [0, 6, 88], [6, 5, 82], [11, 7, 92], [18, 4, 86], [22, 6, 96], [28, 5, 80], [33, 7, 90], [40, 6, 84], [46, 5, 94], [51, 8, 78], [59, 5, 88], [64, 6, 92], [70, 5, 84], [75, 7, 96], [82, 6, 86], [88, 5, 90], [93, 8, 80], [101, 6, 92], [107, 7, 86],
   [270, 6, 90], [276, 5, 84], [281, 8, 94], [289, 6, 80], [295, 5, 90], [307, 6, 86], [313, 8, 92], [321, 5, 84], [336, 6, 88], [342, 7, 82], [349, 5, 94], [354, 8, 86], [362, 6, 90], [368, 7, 80], [375, 6, 92], [381, 7, 88], [388, 8, 84], [396, 7, 90], [403, 6, 86], [409, 8, 92], [417, 7, 84]].forEach(([x, w, t]) => tower(x, w, t));
  R(C.bld2, 53, 74, 4, 4); R(C.bld2, 54, 71, 2, 3); R(C.red, 54, 70, 2, 1);
  R(C.bld2, 300, 62, 7, 44); for (let k = 0; k < 3; k++) R('#2c3a86', 301 + 2 * k, 64, 1, 40);
  R(C.bld2, 301, 59, 5, 3); R(C.bld2, 302, 56, 3, 3); R(C.red, 303, 55, 1, 1);
  R(C.bld2, 326, 78, 10, 28); R(C.bld2, 328, 75, 6, 3); R(C.bld2, 330, 72, 2, 3);
  for (let s = 78; s < 104; s += 7) for (let k = 0; k < 7; k++) { R('#3a6fa0', 326 + Math.floor(k * 9 / 6), s + k, 1, 1); R('#3a6fa0', 335 - Math.floor(k * 9 / 6), s + k, 1, 1); }
  R(C.light, 330, 66, 1, 6); R(C.light, 333, 68, 1, 4);
  D('#0e1438', '#18234f', XL, 106, XR - XL, 14, 25);
  for (let i = 0; i < 50; i++) { const x = Math.floor(r2() * (XR - XL)) + XL, L = 3 + Math.floor(r2() * 8), c = [C.gold, C.gold, C.cream, C.red][Math.floor(r2() * 4)]; for (let yy = 107; yy < 107 + L && yy < 119; yy += 2) R(c, x, yy, 1, 1); }

  // near: the club on the pier
  const fg = mk(SW * Q, SH * Q);
  const buildFg = () => {
    g = fg.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fg.width, fg.height); g.setTransform(Q, 0, 0, Q, OX * Q, OY * Q);
    R(C.grey, -OX, 119, SW, 1); for (let x = 2 - OX; x < BW + OX; x += 8) R('#4b4790', x, 119, 1, 5);
    R('#0c0a22', -OX, 124, SW, SH - 124); R('#1b1650', -OX, 124, SW, 1); R('#141132', -OX, 190, SW, 1);
    // building
    R('#1a1440', 116, 78, 156, 76);
    for (let y = 84; y < 154; y += 8) R('#1f1849', 116, y, 156, 1);
    R(C.indigo, 114, 76, 160, 3); R('#0f0c2a', 272, 79, 2, 75); R('#0f0c2a', 114, 79, 2, 75);
    R(C.light, 130, 60, 1, 16); R(C.light, 127, 62, 7, 1); R(C.light, 128, 66, 5, 1);
    R('#000', 118, 70, 6, 6); R('#000', 118, 68, 1, 2); R('#000', 123, 68, 1, 2); R(C.gold, 119, 72, 1, 1); R(C.gold, 122, 72, 1, 1); R('#000', 114, 74, 4, 1); R('#000', 114, 72, 1, 2);
    R(C.cream, 256, 58, 18, 18); R(C.indigo, 256, 76, 18, 1); T('發', 265, 74, 16, '#1f8f5e');
    const sign = (x, y, w, h, color) => { R(C.night, x, y, w, h); R(color, x, y, w, 1); R(color, x, y + h - 1, w, 1); R(color, x, y, 1, h); R(color, x + w - 1, y, 1, h); };
    R(C.grey, 150, 74, 1, 2); R(C.grey, 238, 74, 1, 2);
    sign(134, 50, 120, 24, C.red); ['六', '六', '大', '順'].forEach((ch, i) => T(ch, 155 + i * 26, 69, 16, C.gold));
    R(C.grey, 100, 112, 1, 42);
    sign(90, 56, 20, 56, C.red); ['麻', '雀', '館'].forEach((ch, i) => T(ch, 100, 74 + i * 17, 16, '#ff6b6b'));
    R(C.grey, 286, 147, 1, 7);
    sign(276, 48, 20, 56, C.cyan); ['研', '究', '室'].forEach((ch, i) => T(ch, 286, 66 + i * 17, 16, C.cyan));
    sign(276, 108, 20, 39, C.gold); ['會', '員'].forEach((ch, i) => T(ch, 286, 126 + i * 17, 16, C.gold));
    // shrine window: a red-lit altar
    R(C.indigo, 118, 102, 40, 38); R('#3a0a16', 120, 104, 36, 34); R('#5a1020', 124, 108, 28, 26); R('#6e1426', 130, 112, 16, 18);
    R('#2a0a10', 122, 128, 32, 3);
    R(C.brass, 136, 115, 5, 13); R(C.brass, 137, 112, 3, 3); R('#1a0606', 138, 115, 1, 3); R(C.blood, 135, 118, 1, 6); R(C.blood, 141, 118, 1, 6);
    R('#ff3040', 126, 118, 2, 3); R('#ff3040', 148, 118, 2, 3); R(C.gold, 127, 117, 1, 1); R(C.gold, 149, 117, 1, 1);
    R(C.indigo, 118, 140, 40, 3);
    // the door: red lacquer, brass studs, lion rings
    R('#120c28', 166, 82, 56, 72); R(C.night, 170, 84, 48, 17); T('LAB 6', 194, 99, 16, C.gold); R(C.gold, 170, 101, 48, 1);
    R(C.lacquer, 172, 102, 21, 52); R(C.lacquer, 195, 102, 21, 52);
    R('#a81c30', 173, 103, 1, 50); R('#a81c30', 196, 103, 1, 50); R('#5e0c18', 192, 102, 1, 52); R('#5e0c18', 215, 102, 1, 52); R('#2a0610', 193, 102, 2, 52);
    for (let y = 128; y < 152; y += 7) for (let k = 0; k < 3; k++) { R(C.gold, 177 + k * 6, y, 1, 1); R(C.gold, 200 + k * 6, y, 1, 1); }
    const ring = (cx, cy) => { R(C.brass, cx - 1, cy - 2, 3, 1); R(C.gold, cx - 2, cy, 1, 3); R(C.gold, cx + 2, cy, 1, 3); R(C.gold, cx - 1, cy + 3, 3, 1); R(C.brass, cx, cy - 1, 1, 1); };
    ring(189, 134); ring(199, 134);
    const diamond = (cx, cy, flip) => {
      for (let dy = -10; dy <= 10; dy++) { const w = 10 - Math.abs(dy); R(C.red, cx - w, cy + dy, 2 * w + 1, 1); }
      g.save(); g.translate(cx, cy); if (flip) g.rotate(Math.PI); T('福', 0, 7, 16, C.gold); g.restore();
    };
    diamond(182, 114, true); diamond(206, 114, false);
    R('#2a2058', 164, 152, 60, 2);
    const lantern = (cx, y) => { R(C.grey, cx, y - 3, 1, 3); R(C.gold, cx - 3, y, 6, 1); R(C.red, cx - 5, y + 1, 10, 9); R(C.red, cx - 4, y + 10, 8, 1); R('#ff6b6b', cx - 3, y + 2, 2, 6); R(C.gold, cx - 3, y + 11, 6, 1); R(C.gold, cx - 1, y + 12, 2, 2); };
    lantern(154, 80); lantern(234, 80);
    // incense pot by the door
    R(C.brass, 158, 150, 8, 4); R('#8a6a2a', 158, 153, 8, 1);
    R('#7a5a2a', 160, 144, 1, 6); R('#7a5a2a', 162, 143, 1, 7); R('#7a5a2a', 164, 144, 1, 6);
    R('#ff5a2a', 160, 144, 1, 1); R('#ff5a2a', 162, 143, 1, 1); R('#ff5a2a', 164, 144, 1, 1);
    // the bouncer: black suit, shades, earpiece, hands folded (drawn at half-pixel detail)
    const bouncer = (x0, y0) => {
      const P = (c, x, y, w, h) => RH(c, x0 + x, y0 + y, w, h);
      const skin = '#c68a5e', skinD = '#a86f48', suit = '#14141f', suitL = '#24243a', suitD = '#0a0a12', shirt = '#e8e4f4';
      for (let r = 0; r < 4; r++) P('#05050a', 4 + r * 2, 114 + r, 36 - r * 4, 1);
      P(suit, 8, 24, 28, 1); P(suit, 5, 25, 34, 1); P(suit, 2, 26, 40, 5);
      for (let r = 31; r < 70; r++) { const inset = Math.floor((r - 31) / 14); P(suit, 3 + inset, r, 38 - 2 * inset, 1); }
      P(suitL, 6, 25, 8, 2); P(suitL, 30, 25, 8, 2);
      P(suitD, 2, 30, 6, 34); P(suitD, 36, 30, 6, 34);
      P('#1b1b2a', 8, 52, 8, 6); P('#1b1b2a', 10, 58, 8, 4); P('#1b1b2a', 28, 52, 8, 6); P('#1b1b2a', 26, 58, 8, 4);
      P(shirt, 13, 60, 4, 2); P(shirt, 27, 60, 4, 2);
      P(skin, 16, 61, 12, 7); P(skinD, 16, 66, 12, 2); P(skinD, 21, 61, 1, 6); P('#ffcc4d', 14, 62, 2, 1);
      P(shirt, 17, 24, 11, 1); P(shirt, 18, 25, 9, 1); P(shirt, 19, 26, 7, 1); P(shirt, 20, 27, 5, 1);
      for (let r = 28; r < 44; r++) { const hw = Math.max(1, Math.floor((44 - r) / 5)); P(shirt, 22 - hw - 1, r, 2 * hw + 3, 1); }
      for (let r = 26; r < 46; r++) { P(suitL, 17 + Math.floor((r - 26) / 6), r, 1, 1); P(suitL, 27 - Math.floor((r - 26) / 6), r, 1, 1); }
      P(suitD, 21, 25, 3, 3); P(suitD, 22, 28, 2, 20); P(suitD, 21, 46, 4, 2);
      P('#3a3a4a', 22, 50, 2, 2); P('#3a3a4a', 22, 57, 2, 2); P('#ffcc4d', 12, 33, 2, 2);
      P('#101018', 8, 70, 13, 40); P('#101018', 23, 70, 13, 40); P('#08080e', 21, 74, 2, 36); P('#1c1c28', 14, 72, 1, 36); P('#1c1c28', 29, 72, 1, 36);
      P('#050508', 6, 110, 15, 5); P('#050508', 23, 110, 15, 5); P('#3a3a4a', 17, 110, 3, 1); P('#3a3a4a', 34, 110, 3, 1);
      P('#b07650', 18, 20, 8, 5);
      P(skin, 15, 4, 14, 15); P(skin, 16, 19, 12, 2); P(skinD, 14, 9, 1, 5); P(skinD, 29, 9, 1, 5); P(skinD, 15, 15, 1, 4); P(skinD, 28, 15, 1, 4);
      P('#0a0a0f', 16, 0, 12, 1); P('#0a0a0f', 14, 1, 16, 4); P('#0a0a0f', 14, 5, 2, 3); P('#0a0a0f', 28, 5, 2, 3); P('#26263a', 18, 1, 6, 1);
      P('#0a0a12', 15, 9, 14, 3); P('#0a0a12', 22, 9, 1, 1); P('#6f6aa8', 16, 9, 2, 1); P('#6f6aa8', 24, 9, 2, 1);
      P(skinD, 21, 12, 2, 3); P('#7a4a30', 19, 17, 6, 1);
      [[31, 14], [31, 16], [30, 18], [30, 20], [29, 22]].forEach(([x, y]) => P('#cfcaf0', x, y, 1, 1));
    };
    bouncer(2 * 242 - 22, 308 - 118);
    // corgi with a Union Jack scarf, sitting by the door (a nod to the colony years)
    const corgi = (x0, y0) => {
      const P = (c, x, y, w, h) => RH(c, x0 + x, y0 + y, w, h);
      const tan = '#d98a3a', tanD = '#b86a24', wh = '#f4efe4', inner = '#8a4a1a';
      for (let r = 0; r < 7; r++) { P(tan, 3 + Math.floor(r / 2), r, 2 + r, 1); P(tan, 22 - Math.floor(r / 2) - r, r, 2 + r, 1); }
      P(inner, 5, 3, 2, 3); P(inner, 19, 3, 2, 3);
      P(tan, 5, 6, 16, 10); P(tanD, 5, 13, 2, 3); P(tanD, 19, 13, 2, 3);
      P(wh, 11, 6, 4, 6); P(wh, 8, 11, 10, 5);
      P('#1a1010', 8, 9, 2, 1); P('#1a1010', 16, 9, 2, 1); P('#1a1010', 12, 11, 2, 2); P('#e86a7a', 12, 14, 2, 1);
      P(tan, 4, 16, 18, 9); P(wh, 8, 16, 10, 9); P(tanD, 4, 22, 3, 3); P(tanD, 19, 22, 3, 3);
      P('#1a3a8a', 7, 16, 12, 3); P('#1a3a8a', 9, 19, 8, 1); P('#1a3a8a', 11, 20, 4, 1);
      P(wh, 7, 16, 1, 1); P(wh, 18, 16, 1, 1); P(wh, 12, 16, 2, 5); P(wh, 8, 17, 10, 1); P('#c8102e', 12, 16, 2, 4); P('#c8102e', 8, 17, 10, 1);
      P(wh, 8, 24, 3, 2); P(wh, 15, 24, 3, 2); P('#05050a', 3, 26, 20, 1);
    };
    corgi(2 * 258, 308 - 27);
    // a crow keeps watch on the 研究室 sign
    const crow = (x0, y0) => {
      const P = (c, x, y, w, h) => RH(c, x0 + x, y0 + y, w, h);
      P('#000', 4, 2, 5, 4); P('#000', 2, 4, 3, 1); P('#2a2a3a', 0, 4, 2, 1); P('#000', 5, 6, 9, 5); P('#000', 12, 7, 5, 3); P('#000', 15, 9, 4, 2);
      P('#1c1c2e', 7, 7, 5, 2); P('#ffcc4d', 6, 3, 1, 1); P('#3a3a4a', 7, 11, 1, 2); P('#3a3a4a', 10, 11, 1, 2);
    };
    crow(2 * 280, 2 * 48 - 13);
    // quiet reflections on the wet pier
    for (let y = 157; y < 214; y += 2) { const half = 18 + (y - 157) * 0.35; for (let x = Math.round(194 - half); x <= 194 + half; x += 3) R('#3a0c1c', x, y, 1, 1); }
    for (let y = 157; y < 200; y += 3) R('#7a5a20', 193 + ((y >> 1) & 1), y, 1, 1);
    for (let y = 157; y < 184; y += 3) { R('#5a1424', 101 + (y % 2) * 4, y, 1, 1); R('#1a5a66', 283 + (y % 2) * 4, y, 1, 1); }
    // Hong Kong taxi (Crown Comfort), parked beside the club: red body, silver roof, TAXI sign
    const taxi = (x0, y0) => {
      const P = (c, x, y, w, h) => RH(c, x0 + x, y0 + y, w, h);
      const red = '#d8232a', redD = '#a8141c', redL = '#f04a50', silv = '#d9dbe6', silvD = '#a9abbd', glass = '#1b2a5e', glassL = '#4a5f9e';
      for (let r = 0; r < 4; r++) P('#05050f', 6 + r * 4, 74 + r, 200 - r * 8, 1);
      P('#f4f4f8', 88, 0, 38, 10); P(silvD, 88, 9, 38, 1);
      const L = { T: ['###', '.#.', '.#.', '.#.', '.#.'], A: ['.#.', '#.#', '###', '#.#', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'] };
      'TAXI'.split('').forEach((ch, k) => L[ch].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '#') P(red, 92 + k * 8 + i * 2, 1 + j * 1.6 | 0, 2, 2); }));
      P(silv, 56, 10, 96, 5);
      for (let r = 15; r < 38; r++) { const back = 56 - Math.round((r - 15) * 0.7), front = 150 + Math.round((r - 15) * 0.95); P(silv, back, r, front - back, 1); }
      for (let r = 17; r < 36; r++) { const back = 58 - Math.round((r - 17) * 0.7) + 4, front = 147 + Math.round((r - 17) * 0.9) - 2; P(glass, back, r, 90 - back, 1); P(glass, 98, r, front - 98, 1); }
      P(glassL, 62, 19, 16, 2); P(glassL, 104, 19, 22, 2); P(silvD, 92, 15, 6, 23);
      P(red, 0, 38, 212, 26); P(red, 2, 36, 40, 2); P(red, 170, 36, 40, 4);
      P(redL, 2, 39, 208, 2); P(redD, 0, 58, 212, 6); P('#8a0f16', 92, 40, 1, 20); P('#8a0f16', 150, 40, 1, 20);
      P(silv, 80, 45, 7, 2); P(silv, 138, 45, 7, 2); P('#0a0a12', 156, 32, 7, 5);
      P('#c9c9d6', 0, 52, 8, 8); P('#c9c9d6', 204, 50, 10, 8); P('#ffcc4d', 207, 42, 5, 6); P('#ff4040', 0, 42, 4, 8);
      [[44, 60], [170, 60]].forEach(([cx, cy]) => { const X = x0 + cx, Y = y0 + cy; disc('#2a0608', X, Y - 2, 17); disc('#0a0a0a', X, Y, 14); disc('#9b97c9', X, Y, 8); disc('#5a5a6a', X, Y, 3); P('#d9dbe6', cx - 6, cy - 5, 3, 1); });
    };
    taxi(2 * 2, 308 - 78);
    for (let x = 4; x < 108; x += 3) R('#3a0c14', x, 160, 1, 1);
  };
  buildFg();
  const drops = Array.from({ length: 28 }, (_, i) => [hash(i, 1), hash(i, 2), 0.8 + hash(i, 3) * 0.6]);
  // One transparent atlas. Each strip preserves its original depth in the scene.
  const live = mk(ATLAS_WIDTH, atlasHeight);
  const ctx = live.getContext('2d');
  function tick(t) {
    ctx.clearRect(0, 0, live.width, live.height);
    g = ctx;
    let selected = false;
    function select(row) {
      if (selected) ctx.restore();
      ctx.save();
      selected = true;
      ctx.beginPath();
      const {top, height, offset} = liveRects[row];
      ctx.rect(0, offset, ATLAS_WIDTH, height);
      ctx.clip();
      ctx.translate(M + OX, offset + OY - top);
    }
    select(0);
    const [planePeriod, planeEnd] = plane;
    const pt = t % planePeriod;
    if (pt < planeEnd) { const px = Math.round(-20 + pt / planeEnd * (SW + 40)), py = Math.round(18 + pt / planeEnd * 6); R(C.light, px, py, 3, 1); if ((t / 450 | 0) % 2) R(C.red, px - 1, py, 1, 1); }
    select(1);
    const [laserPeriod, laserEnd, laserFade] = lasers;
    const lt = t % laserPeriod;
    if (lt < laserEnd) {
      const fade = Math.min(1, lt / laserFade, (laserEnd - lt) / laserFade);
      [[303, 55, C.cyan, 0], [331, 66, C.jade, 1.3], [54, 70, C.red, 2.1]].forEach(([bx, by, c, ph]) => {
        const a = -Math.PI / 2 + Math.sin(t / 1600 + ph) * 0.8;
        g.globalAlpha = 0.35 * fade; g.fillStyle = c;
        for (let s = 0; s < 90; s++) { const x = bx + Math.cos(a) * s, y = by + Math.sin(a) * s; if (y < -OY) break; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
      });
      g.globalAlpha = 1;
    }
    select(2);
    for (let i = 0; i < lights.length; i++) { const L = lights[i]; if (hash(i, Math.floor(t / 6000 + L[3] * 7)) < 0.85) R(L[2], L[0], L[1], 1, 1); }
    const jx = Math.round(((t * 0.004) % (SW + 120)) - 60);
    R(C.red, jx + 5, 95, 7, 3); R(C.red, jx + 4, 98, 9, 4); R(C.red, jx + 4, 102, 10, 4);
    R('#9e1d26', jx + 4, 98, 10, 1); R('#9e1d26', jx + 4, 102, 10, 1);
    R(C.red, jx + 13, 98, 5, 3); R(C.red, jx + 13, 101, 6, 5); R('#9e1d26', jx + 13, 101, 6, 1);
    R('#3a2216', jx + 9, 93, 1, 15); R('#3a2216', jx + 16, 96, 1, 12);
    R('#4a2a1a', jx + 1, 108, 22, 2); R('#3a2216', jx + 3, 110, 18, 2); R('#4a2a1a', jx + 20, 105, 4, 3);
    R(C.gold, jx + 6, 108, 1, 1); R(C.gold, jx + 12, 108, 1, 1); R(C.gold, jx + 18, 108, 1, 1);
    const fx = Math.round(SW + 40 - ((t * 0.0026) % (SW + 100)));
    R(C.jade, fx, 110, 12, 2); R(C.cream, fx + 1, 107, 10, 3); R(C.gold, fx + 3, 108, 1, 1); R(C.gold, fx + 6, 108, 1, 1); R(C.gold, fx + 9, 108, 1, 1);
    const yb = (t / 1400 | 0) % 2, yx = 346;
    R(C.cream, yx, 110 + yb, 18, 2); R(C.cream, yx + 18, 110 + yb, 3, 1); R('#dfe3ff', yx + 3, 106 + yb, 10, 4); R(C.light, yx + 8, 100 + yb, 1, 6); R(C.gold, yx + 8, 99 + yb, 1, 1);
    for (let i = 0; i < 12; i++) { const x = Math.floor(hash(i, t / 400 | 0) * BW), y = 107 + Math.floor(hash(i + 99, t / 400 | 0) * 12); if (x < 110 || x > 278) R(i % 2 ? C.gold : C.cream, x, y, 1, 1); }
    select(3);
    // smoke from the incense and the crow's cigarette
    for (let k = 0; k < 1; k++) {
      const sx = 162, sy = 141, len = 18;
      g.globalAlpha = 0.28;
      for (let s = 0; s < len; s += 2) R('#cfcaf0', Math.round(sx + Math.sin(t / 700 + s * 0.45 + k) * (s / 6)), sy - s, 1, 1);
      g.globalAlpha = 1;
    }
    const [neonPeriod, firstStart, firstEnd, secondStart, secondEnd] = neon;
    const ft = t % neonPeriod; if ((ft > firstStart && ft < firstEnd) || (ft > secondStart && ft < secondEnd)) { g.globalAlpha = 0.6; R(C.night, 90, 56, 20, 56); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(190, 200, 255, 0.22)';
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; const y = (d[1] * SH + t * 0.1 * d[2]) % SH - OY, x = (d[0] * (SW + 40) - y * 0.25) % SW - OX; g.fillRect(Math.round(x), Math.round(y), 1, 3); }
    ctx.restore();
  }

  return {sky, mtn, city, fg, live, tick};
}
