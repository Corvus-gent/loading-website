// The reference uses 28 drops, so each horizontal bin fits in one unsigned word.
export function rainHash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 2 ** 32;
}

export function rainMasks() {
  const bins = new Uint32Array(60);
  for (let drop = 0; drop < 28; drop++) {
    const x = rainHash(drop, 1) * 476;
    // Allow for rounding and the shear over a three-pixel drop.
    const first = Math.max(0, Math.floor((x - 1.5) / 8));
    const last = Math.min(bins.length - 1, Math.floor((x + 1.5) / 8));
    for (let bin = first; bin <= last; bin++) bins[bin] |= 1 << drop;
  }
  return bins;
}
