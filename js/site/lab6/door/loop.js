import {createArt} from './art.js';
import {viewFor, webglLens} from './lens.js';

const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), {width, height});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tickMs = 1000 / 12;
const host = document.querySelector('[data-lab6-scene]');
const radio = document.querySelector('[data-lab6-radio]');

if (host) mount(host);

function mount(scene) {
  let visible = false, art, canvas, gl, lens, measured, animation = 0, last;
  let time = 4000, lastTick = -Infinity, x = 0, y = 0, pointer = null, lastDraw;
  let loading = false, stopped = false, unavailable = false;
  const sound = {};
  let fm, wantsSound = false, startingSound = false;
  const active = () => !stopped && visible && !document.hidden;
  const moving = () => active() && !reduced.matches && !unavailable;

  function audioVisibility() {
    if (!sound.fm) return;
    const context = sound.fm.ctx;
    void (active() ? context.resume() : context.suspend()).catch(() => {});
  }

  function stopAudio() {
    wantsSound = false;
    fm?.stopHarbourFm(sound);
    radio?.setAttribute('aria-pressed', 'false');
  }

  radio?.addEventListener('click', async () => {
    if (wantsSound) {
      stopAudio();
      return;
    }
    if (startingSound) return;
    wantsSound = true;
    startingSound = true;
    try {
      fm ??= await import('./fm.js');
      if (!wantsSound || stopped) return;
      if (!fm.startHarbourFm(sound)) throw Error('Audio unavailable');
      radio.setAttribute('aria-pressed', 'true');
      audioVisibility();
    } catch {
      stopAudio();
      radio.textContent = 'Harbour FM unavailable';
    } finally {
      startingSound = false;
    }
  });

  function resize() {
    if (!lens) return;
    const next = viewFor(scene.clientWidth, devicePixelRatio);
    if (next.width === measured?.width && next.scale === measured?.scale) return;
    measured = next;
    canvas.width = next.width * next.scale;
    canvas.height = next.height * next.scale;
    lens.resize(next);
    if (!gl) scene.dataset.cpuKernel = lens.kernel;
    lastDraw = null;
  }

  async function prepare() {
    if (loading || lens || !moving()) return;
    loading = true;
    try {
      const [artFont] = await document.fonts.load('16px DotGothic16', '麻雀館研究室會員六大順發福LAB 6');
      if (!artFont) throw Error('Door font unavailable');
      if (!moving()) return;
      art = createArt(makeCanvas);
      canvas = makeCanvas(1, 1);
      canvas.setAttribute('aria-hidden', 'true');
      scene.querySelector('.scene-frame').append(canvas);
      gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false});
      if (gl) {
        lens = webglLens(gl, art);
        canvas.addEventListener('webglcontextlost', event => {
          event.preventDefault();
          lens = null;
          scene.dataset.ready = 'false';
          recalculate();
        });
        canvas.addEventListener('webglcontextrestored', () => {
          try {
            lens = webglLens(gl, art);
            measured = null;
            lastTick = -Infinity;
            resize();
            recalculate();
          } catch {
            unavailable = true;
          }
        });
      } else {
        const {cpuLens} = await import('./fallback2d.js');
        if (stopped) return;
        const fallback = await cpuLens(canvas, art, makeCanvas);
        if (stopped) return;
        lens = fallback;
      }
      scene.dataset.renderer = gl ? 'webgl2' : 'canvas2d';
      resize();
      lastTick = -Infinity;
    } catch {
      // The picture is already visible, including after a graphics driver failure.
      unavailable = true;
      canvas?.remove();
    } finally {
      loading = false;
      if (lens || unavailable) recalculate();
    }
  }

  function frame(now) {
    animation = 0;
    if (!lens || !moving()) return;
    if (last !== undefined) time += Math.min(50, now - last);
    last = now;
    const [tx, ty] = pointer ?? [Math.sin(time / 9000) * 4, Math.sin(time / 13000) * 1.5];
    x += (tx - x) * 0.08;
    y += (ty - y) * 0.08;
    const key = [x, y, x * 0.8, y * 0.8, x * 0.55, y * 0.55].map(Math.round).join();
    const tick = time - lastTick >= tickMs - 0.01;
    if (tick) {
      lastTick = Math.floor(time / tickMs) * tickMs;
      art.tick(lastTick);
      lens.upload();
    }
    if (tick || (gl && key !== lastDraw) || lastDraw === null) {
      lens.frame(x, y);
      scene.dataset.ready = 'true';
      lastDraw = key;
    }
    animation = requestAnimationFrame(frame);
  }

  function recalculate() {
    audioVisibility();
    if (!moving()) {
      cancelAnimationFrame(animation);
      animation = 0;
      last = undefined;
      if (reduced.matches) scene.dataset.ready = 'false';
      return;
    }
    if (lens && !animation) animation = requestAnimationFrame(frame);
    else if (!lens && !canvas) void prepare();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    recalculate();
  });
  const dimensions = new ResizeObserver(resize);
  intersection.observe(scene);
  dimensions.observe(scene);
  scene.addEventListener('pointermove', ({clientX, clientY, pointerType}) => {
    if (pointerType === 'touch' || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    pointer = [
      -Math.max(-1, Math.min(1, (clientX - rect.left) / rect.width * 2 - 1)) * 9,
      -Math.max(-1, Math.min(1, (clientY - rect.top) / rect.height * 2 - 1)) * 3,
    ];
  });
  scene.addEventListener('pointerleave', () => { pointer = null; });
  reduced.addEventListener('change', recalculate);
  document.addEventListener('visibilitychange', recalculate);
  addEventListener('pagehide', () => {
    stopped = true;
    recalculate();
    stopAudio();
  });
  addEventListener('pageshow', () => {
    stopped = false;
    recalculate();
  });
}
