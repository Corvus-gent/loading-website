import {ATLAS_WIDTH, M, Q, SW, SH, liveRects} from './art.js';
import {project, shade} from './lens.js';

// The reference CPU remap, used only if WebGL2 is unavailable.
export function cpuLens(out, art, makeCanvas) {
  const target = out.getContext('2d');
  const source = makeCanvas(SW * Q, SH * Q);
  const ctx = source.getContext('2d', {willReadFrequently: true});
  ctx.imageSmoothingEnabled = false;
  let image, map, vignette;

  function live(row, x = 0, y = 0) {
    const {top, height, offset} = liveRects[row];
    ctx.drawImage(art.live, 0, offset, ATLAS_WIDTH, height, (x - M) * Q, (y + top) * Q, ATLAS_WIDTH * Q, height * Q);
  }

  return {
    resize(view) {
      const {scale} = view;
      image = target.createImageData(out.width, out.height);
      map = new Uint32Array(out.width * out.height);
      vignette = new Uint16Array(map.length);
      for (let y = 0; y < out.height; y++) {
        for (let x = 0; x < out.width; x++) {
          const i = y * out.width + x, ax = (x + 0.5) / scale, ay = (y + 0.5) / scale;
          const [sx, sy] = project(ax, ay, view);
          map[i] = (sy * source.width + sx) * 4;
          vignette[i] = shade(ax, ay, view);
        }
      }
    },
    frame(x, y) {
      const farX = Math.round(x), farY = Math.round(y);
      const cityX = Math.round(x * 0.55), cityY = Math.round(y * 0.55);
      ctx.clearRect(0, 0, source.width, source.height);
      ctx.drawImage(art.sky, (farX - M) * Q, farY * Q);
      live(0, farX, farY);
      ctx.drawImage(art.mtn, (Math.round(x * 0.8) - M) * Q, Math.round(y * 0.8) * Q);
      live(1, cityX, cityY);
      ctx.drawImage(art.city, (cityX - M) * Q, cityY * Q);
      live(2, cityX, cityY);
      ctx.drawImage(art.fg, 0, 0);
      live(3);
      const {data} = ctx.getImageData(0, 0, source.width, source.height);
      for (let i = 0, p = 0; i < map.length; i++, p += 4) {
        const s = map[i], v = vignette[i];
        image.data[p] = data[s] * v >> 8;
        image.data[p + 1] = data[s + 1] * v >> 8;
        image.data[p + 2] = data[s + 2] * v >> 8;
        image.data[p + 3] = 255;
      }
      target.putImageData(image, 0, 0);
    },
    upload() {},
    dispose() {},
  };
}
