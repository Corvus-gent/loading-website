// The ceramic panels and glazed roof recall the former faïencerie on rue de Paradis.
const WIDTH = 240;
const TOP = 72;
const HEIGHT = 108;
const ink = "#231d21", slate = "#536365", tile = "#a9c7d3", paper = "#ebe6e7";

function facade(ctx) {
  const box = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // The roof is stepped on purpose so its silhouette survives the coarsest grid.
  box(ink, 128, 65, 87, 43);
  box(ink, 146, 61, 50, 5);
  box(ink, 153, 57, 36, 5);
  box(ink, 161, 54, 20, 4);
  box(tile, 155, 59, 32, 2);
  box(slate, 147, 63, 48, 2);
  for (let x = 159; x < 187; x += 7) box(ink, x, 58, 1, 6);
  box(paper, 126, 67, 91, 2);
  box(slate, 130, 70, 83, 5);
  box(paper, 132, 72, 79, 1);
  box(tile, 130, 78, 83, 26);
  for (const x of [133, 144, 187, 198]) {
    box(ink, x, 80, 8, 18);
    box(slate, x + 1, 82, 6, 12);
    box(tile, x + 2, 83, 2, 7);
    box(ink, x, 88, 8, 1);
    box(paper, x - 1, 99, 10, 2);
  }
  box(ink, 153, 75, 33, 33);
  box(paper, 155, 76, 29, 4);
  for (const x of [155, 180]) {
    box(tile, x, 81, 4, 24);
    for (let y = 81; y < 104; y += 5) box(slate, x + 1, y + 1, 2, 2);
  }
  box(tile, 161, 83, 17, 22);
  box(slate, 163, 81, 13, 24);
  box(ink, 164, 87, 11, 18);
  box(tile, 169, 86, 1, 19);
  box(paper, 159, 105, 21, 2);
  box(ink, 126, 107, 92, 1);
  // A Paris enamel street plate, with an arrondissement cartouche.
  box(ink, 12, 12, 88, 25);
  box("#294643", 13, 13, 86, 23);
  box(tile, 14, 14, 84, 1);
  box(tile, 14, 34, 84, 1);
  box(tile, 14, 14, 1, 21);
  box(tile, 97, 14, 1, 21);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = paper;
  ctx.font = "bold 5px monospace";
  ctx.fillText("PARIS 10e", 56, 20);
  ctx.font = "bold 8px monospace";
  ctx.fillText("RUE DE PARADIS", 56, 31);
}

export function paintParis(ctx) {
  ctx.save();
  ctx.translate(0, TOP);
  facade(ctx);
  ctx.restore();
}

function sceneWidth() {
  if (document.documentElement.dataset.limited === "true") return 160;
  const reported = navigator.connection?.rtt;
  const nav = performance.getEntriesByType("navigation")[0];
  // When RTT is unavailable, an uncached same-origin response is a coarse estimate.
  const response = nav?.transferSize > 0 ? nav.responseStart - nav.requestStart : 0;
  const ms = reported > 0 ? reported : response;
  if (!(ms > 0)) return 240;
  if (ms < 100) return 160;
  return ms >= 250 ? 400 : 240;
}

export function mountParis(canvas, landscape) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { redraw() {} };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const stamp = canvas.parentElement;
  let backdrop, previous = 0, samples = 0, slow = 0, enhanced = false;
  let visible = true, frame = 0, lastInput = -Infinity, pointer = 0;

  function redraw() {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(landscape, 0, TOP, WIDTH, HEIGHT, 0, 0, canvas.width, canvas.height);
    ctx.drawImage(backdrop, 0, 0);
  }
  function resize() {
    canvas.width = sceneWidth();
    canvas.height = Math.round(canvas.width * HEIGHT / WIDTH);
    backdrop = document.createElement("canvas");
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const brush = backdrop.getContext("2d");
    brush.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    facade(brush);
    redraw();
  }
  function canMove() {
    return visible && !document.hidden && !still.matches && document.documentElement.dataset.limited !== "true";
  }
  function tick(now) {
    frame = 0;
    if (!canMove()) return;
    if (previous) {
      const elapsed = now - previous;
      if (samples < 16) {
        redraw();
        samples++;
        if (elapsed > 22) slow++;
        if (samples === 16) enhanced = slow <= 2;
      } else if (elapsed > 40) {
        if (++slow >= 5) enhanced = false;
      } else {
        slow = Math.max(0, slow - 1);
      }
    }
    previous = now;
    const age = now - lastInput;
    if (enhanced && age < 600) {
      redraw();
      const fade = 1 - age / 600;
      ctx.save();
      ctx.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
      // Two depth planes of windblown snow and a moving reflection in the glass roof.
      for (let plane = 1; plane <= 2; plane++) {
        ctx.globalAlpha = fade * (.22 + .18 * plane);
        ctx.fillStyle = paper;
        for (let i = 0; i < 12; i++) {
          const x = ((i * 43 + plane * 19 + pointer * 6 * plane + now * .009 * plane) % WIDTH + WIDTH) % WIDTH;
          const y = (i * 17 + plane * 13 + now * .014 * plane) % HEIGHT;
          ctx.fillRect(Math.floor(x), Math.floor(y), plane, 1);
        }
      }
      ctx.fillStyle = paper;
      ctx.fillRect(162 + Math.round(pointer * 8), 59, 5, 1);
      ctx.restore();
    } else if (samples === 16) redraw();
    if (samples < 16 || (enhanced && age < 600)) frame = requestAnimationFrame(tick);
    else previous = 0;
  }
  function wake() { if (!frame && canMove()) frame = requestAnimationFrame(tick); }
  function sync() {
    cancelAnimationFrame(frame); frame = 0; previous = 0;
    samples = 0; slow = 0; enhanced = false; lastInput = -Infinity;
    resize();
  }
  function move(e) {
    if (!canMove()) return;
    const rect = stamp.getBoundingClientRect();
    pointer = Math.max(-1, Math.min(1, (e.clientX - rect.left) / rect.width * 2 - 1));
    lastInput = performance.now();
    wake();
  }
  resize();
  stamp.addEventListener("pointermove", move, {passive:true});
  stamp.addEventListener("pointerdown", move, {passive:true});
  still.addEventListener?.("change", sync);
  navigator.connection?.addEventListener?.("change", sync);
  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) sync();
    }).observe(stamp);
  }
  return { redraw };
}
