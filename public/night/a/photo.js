// Photographs printed in four blues. Your lantern develops them.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(hover: none)').matches;
const B = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v => (v + .5) / 16);
const INK = [[20,33,74],[49,84,143],[150,194,234],[240,244,255]];
for (const btn of document.querySelectorAll('.print')) {
  const im = btn.querySelector('img'), cv = document.createElement('canvas'), x = cv.getContext('2d'); let W, H, P, tone, out, img, on = 0, goal = 0, lx = -1e4, ly = -1e4, raf = 0, seen = false;
  const setup = () => {
    const w = btn.clientWidth, h = btn.clientHeight; if (!w || !im.naturalWidth) return; P = 3; W = cv.width = Math.ceil(w / P); H = cv.height = Math.ceil(h / P);
    const t = document.createElement('canvas'); t.width = W; t.height = H; const c = t.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data, l = new Float32Array(W * H); for (let i = 0; i < l.length; i++) l[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const s = [...l].sort((a, b) => a - b), lo = s[s.length * .02 | 0], hi = s[s.length * .97 | 0]; tone = new Uint32Array(W * H);
    for (let y = 0, i = 0; y < H; y++) for (let q = 0; q < W; q++, i++) { const v = Math.max(0, Math.min(1, (l[i] - lo) / (hi - lo))) ** .85 * 3, k = Math.min(3, Math.floor(v) + (v % 1 > B[(y & 3) * 4 + (q & 3)] ? 1 : 0)), n = INK[k]; tone[i] = (255 << 24 | n[2] << 16 | n[1] << 8 | n[0]) >>> 0; }
    img = x.createImageData(W, H); out = new Uint32Array(img.data.buffer); if (!cv.isConnected) btn.append(cv); draw();
  };
  const draw = () => { raf = 0; if (!tone) return; on += (goal - on) * (still ? 1 : .14); if (Math.abs(goal - on) < .005) on = goal;
    const R = W * .5, big = on * Math.hypot(W, H) * 1.7, cx = lx / P, cy = ly / P, ox = on ? (btn.ox ?? W / 2) : 0, oy = on ? (btn.oy ?? H / 2) : 0;
    for (let y = 0, i = 0; y < H; y++) for (let q = 0; q < W; q++, i++) { let l = (1 - Math.hypot(q - cx, y - cy) / R) * 2.1; if (on) l = Math.max(l, (big - Math.hypot(q - ox, y - oy)) / 26); out[i] = l > B[(y & 3) * 4 + (q & 3)] ? 0 : tone[i]; }
    x.putImageData(img, 0, 0); if (on !== goal) ask(); };
  const ask = () => { raf ||= requestAnimationFrame(draw); };
  const at = e => { const b = btn.getBoundingClientRect(); lx = e.clientX - b.left; ly = e.clientY - b.top; ask(); };
  btn.addEventListener('pointermove', at); btn.addEventListener('pointerleave', () => { if (!touch) { lx = ly = -1e4; ask(); } });
  btn.addEventListener('click', e => { if (e.detail) { at(e); btn.ox = lx / P; btn.oy = ly / P; } goal = goal ? 0 : 1; btn.setAttribute('aria-pressed', !!goal); ask(); });
  // On a phone the light passes over each print as you scroll
  if (touch) addEventListener('scroll', () => seen && pass(), { passive: true });
  function pass() { const b = btn.getBoundingClientRect(); lx = b.width / 2; ly = innerHeight * .5 - b.top; ask(); }
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen && touch) pass(); }, { threshold: [0, .5, 1] }).observe(btn);
  im.addEventListener('load', setup); let lw = 0, lh = 0; new ResizeObserver(() => { const w = btn.clientWidth, h = btn.clientHeight; if (w !== lw || h !== lh) { lw = w; lh = h; setup(); } }).observe(btn);
}
