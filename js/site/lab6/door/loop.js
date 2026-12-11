import {viewFor} from './lens.js';
import {gpu} from './gpu.js';

const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), {width, height});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tickMs = 1000 / 12;
const host = document.querySelector('[data-lab6-scene]');
if (host) mount(host);

function mount(scene) {
  let visible = false, canvas, gl, lens, measured, animation = 0, last;
  let time = 4000, x = 0, y = 0, pointer = null, lastDraw;
  let stopped = false, unavailable = false;
  const moving = () => !stopped && visible && !document.hidden && !reduced.matches && !unavailable;

  function resize() {
    if (!lens) return;
    const next = viewFor(scene.clientWidth, devicePixelRatio);
    if (next.width === measured?.width && next.scale === measured?.scale) return;
    measured = next;
    canvas.width = next.width * next.scale;
    canvas.height = next.height * next.scale;
    lens.resize(next);
    lastDraw = null;
  }

  async function prepare() {
    canvas = makeCanvas(1, 1);
    try {
      gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false});
      if (!gl) {
        unavailable = true;
        return;
      }
      const version = new URL(import.meta.url).search;
      const image = new Image();
      image.src = '/lab6/door/atlas.png' + version;
      const [{default: shader}] = await Promise.all([import('./shader.js'), image.decode()]);
      canvas.setAttribute('aria-hidden', 'true');
      scene.querySelector('.scene-frame').append(canvas);
      const restore = () => {
        try {
          lens = gpu(gl, shader, image);
          measured = null;
          scene.dataset.renderer = 'webgl2';
          resize();
          recalculate();
        } catch {
          unavailable = true;
          lens = null;
        }
      };
      canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        lens = null;
        scene.dataset.ready = 'false';
        recalculate();
      });
      canvas.addEventListener('webglcontextrestored', restore);
      restore();
    } catch {
      unavailable = true;
      canvas.remove();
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
    const tick = Math.floor(time / tickMs);
    const frameKey = key + '/' + tick;
    if (frameKey !== lastDraw) {
      lens.frame(x, y, time);
      if (scene.dataset.ready !== 'true') scene.dataset.ready = 'true';
      lastDraw = frameKey;
    }
    animation = requestAnimationFrame(frame);
  }

  function recalculate() {
    if (!moving() || !lens) {
      cancelAnimationFrame(animation);
      animation = 0;
      last = undefined;
      lastDraw = null;
      if (reduced.matches) scene.dataset.ready = 'false';
      if (!canvas && moving()) void prepare();
      return;
    }
    if (!animation) animation = requestAnimationFrame(frame);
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
  });
  addEventListener('pageshow', () => {
    stopped = false;
    recalculate();
  });
}
