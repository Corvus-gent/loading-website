import {createCanvas, ImageData} from '@napi-rs/canvas';
import optimise, {init} from '@jsquash/oxipng/optimise.js';
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';

const work = process.argv[2];
const require = createRequire(import.meta.url);
const codec = resolve(dirname(require.resolve('@jsquash/oxipng')), 'codec/pkg/squoosh_oxipng_bg.wasm');
await init(await readFile(codec));
globalThis.ImageData ??= ImageData;
for (const [name, width, height] of [['wide', 640, 360], ['narrow', 400, 472]]) {
  const rgba = await readFile(join(work, `rust-${name}.rgba`));
  const canvas = createCanvas(width, height);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  const bytes = Buffer.from(await optimise(canvas.toBuffer('image/png'), {level: 4}));
  if (bytes.length >= 60_000) throw Error(`Lab 6 ${name} poster over budget`);
  await writeFile(join(work, `door-${name}.png`), bytes);
}
