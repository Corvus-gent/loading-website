import {createCanvas, GlobalFonts} from '@napi-rs/canvas';
import {existsSync} from 'node:fs';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';

const work = process.argv[2];
const subset = join(work, 'dotgothic16.woff2');
if (!GlobalFonts.registerFromPath(existsSync(subset) ? subset : 'public/lab6/fonts/dotgothic16.woff2', 'DotGothic16')) {
  throw Error('DotGothic16 unavailable');
}

const reference = await readFile('docs/lab6/lab6-door-scene.reference.js', 'utf8');
const layerHook = '\n  buildFg();';
if (!reference.includes(layerHook)) throw Error('Lab 6 reference layer hook moved');
const extract = reference.replace(layerHook, layerHook + '\n  return {sky, mtn, city, fg, lights};');
const document = {createElement: () => createCanvas(1, 1)};
const {sky, mtn, city, fg, lights} = runInNewContext(extract + '\nstartHarbour', {window: {}, document})(createCanvas(1, 1), {});
const atlas = createCanvas(936, 1288);
const ctx = atlas.getContext('2d');
const layers = {
  sky: [0, 0, 250],
  mountains: [250, 132, 124],
  city: [374, 132, 140],
  foreground: [514, 0, 536],
  windows: [1050, 88, 34],
  windowData: 1084,
};
for (const [image, [offset, top, height]] of [[sky, layers.sky], [mtn, layers.mountains],
  [city, layers.city], [fg, layers.foreground]]) {
  ctx.drawImage(image, 0, top, image.width, height, 0, offset, image.width, height);
}
for (const [index, [x, y, color, phase]] of lights.entries()) {
  const column = x + 40, row = y + 16 - layers.windows[1];
  if (row < 0 || row >= layers.windows[2]) throw Error('A window is outside the atlas band');
  ctx.fillStyle = color;
  ctx.fillRect(column, row + layers.windows[0], 1, 1);
  // One palette colour per hex digit keeps sparse IDs and full 32-bit seeds lossless.
  const digits = index.toString(16).padStart(3, '0') + (phase * 2 ** 32).toString(16).padStart(8, '0');
  for (const [digit, value] of [...digits].entries()) {
    ctx.fillStyle = `rgb(${parseInt(value, 16) * 17},0,0)`;
    ctx.fillRect(column + (digit % 2) * 468, layers.windowData + row + Math.floor(digit / 2) * layers.windows[2], 1, 1);
  }
}
const rainBins = Array(60).fill(0);
for (let drop = 0; drop < 28; drop++) {
  let hash = (drop * 374761393 + 668265263) | 0;
  hash = Math.imul(hash ^ hash >>> 13, 1274126177);
  const x = ((hash ^ hash >>> 16) >>> 0) / 2 ** 32 * 476;
  // Reverse the shear in the fragment and leave room for rounding and the three-pixel drop.
  for (let bin = Math.max(0, Math.floor((x - 1.5) / 8)); bin <= Math.floor((x + 1.5) / 8); bin++) {
    if (bin >= rainBins.length || rainBins[bin] >= 2 ** 27) throw Error('Rain bin exceeds shader capacity');
    rainBins[bin] = rainBins[bin] * 32 + drop + 1;
  }
}
await writeFile(join(work, 'atlas.rgba'), ctx.getImageData(0, 0, atlas.width, atlas.height).data);
await writeFile(join(work, 'atlas.json'), JSON.stringify({width: atlas.width, height: atlas.height, layers, rainBins}) + '\n');

for (const [name, clientWidth] of [['wide', 700], ['narrow', 699]]) {
  let source;
  const document = {createElement() {
    const canvas = createCanvas(1, 1);
    const getContext = canvas.getContext.bind(canvas);
    canvas.getContext = (type, options) => {
      const ctx = getContext(type, options);
      if (options?.willReadFrequently) source = canvas;
      return ctx;
    };
    return canvas;
  }};
  const start = runInNewContext(reference + '\nstartHarbour', {window: {}, document});
  const out = createCanvas(1, 1);
  out.parentElement = {clientWidth, addEventListener() {}};
  start(out, {still: true, t: 4000});
  await writeFile(join(work, 'source.rgba'), source.getContext('2d').getImageData(0, 0, 872, 536).data);
  await writeFile(join(work, name + '.rgba'), out.getContext('2d').getImageData(0, 0, out.width, out.height).data);
}
