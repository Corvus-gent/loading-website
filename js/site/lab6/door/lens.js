const BW = 388, OX = 24, OY = 16, Q = 2, SW = 436, SH = 268;

export const S = 0.78, K = 0.42, U = 160;

export function viewFor(width, dpr = 2) {
  const scale = dpr >= 1.5 ? 2 : 1;
  return width >= 700
    ? {width: 320, height: 180, fx: 160, fy: 96, scale}
    : {width: 200, height: 236, fx: 100, fy: 124, scale};
}

export function project(x, y, {fx, fy}) {
  const dx = x - fx;
  const dy = y - fy;
  const m = S * (1 + K * (dx * dx + dy * dy) / (U * U));
  return [
    Math.min(SW * Q - 1, Math.max(0, Math.floor((BW / 2 + OX + dx * m) * Q))),
    Math.min(SH * Q - 1, Math.max(0, Math.floor((120 + OY + dy * m) * Q))),
  ];
}

export function shade(x, y, {fx, fy, width}) {
  const distance = Math.hypot(x - fx, y - fy) / (width / 2);
  const v = Math.max(0, Math.min(1, (distance - 0.65) / 0.7));
  return Math.round(256 * (1 - 0.45 * v * v * (3 - 2 * v)));
}
