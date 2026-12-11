import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {build} from 'esbuild';
import {project, shade, viewFor} from '../js/site/lab6/door/lens.js';

const {outputFiles} = await build({
  entryPoints: ['js/site/lab6/door/remap.js'],
  loader: {'.wasm': 'base64'},
  bundle: true,
  format: 'esm',
  write: false,
});
const {makeRasterizer, remapJs} = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'));

const sourceWidth = 872, sourceHeight = 536;
const source = new Uint8ClampedArray(sourceWidth * sourceHeight * 4);
let seed = 0x12345678;
for (let i = 0; i < source.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  source[i] = seed >>> 24;
}
const factory = await makeRasterizer(source.length);
assert.ok(factory, 'Rust WASM must load');

for (const [width, scale] of [[699, 1], [700, 2], [699, 2], [700, 1]]) {
  const view = viewFor(width, scale);
  const outputWidth = view.width * scale, outputHeight = view.height * scale;
  const map = new Uint32Array(outputWidth * outputHeight);
  const weights = new Uint16Array(map.length);
  for (let y = 0; y < outputHeight; y++) {
    for (let x = 0; x < outputWidth; x++) {
      const px = (x + 0.5) / scale, py = (y + 0.5) / scale;
      const [sx, sy] = project(px, py, view);
      const index = y * outputWidth + x;
      map[index] = (sy * sourceWidth + sx) * 4;
      weights[index] = shade(px, py, view);
    }
  }
  const image = {data: new Uint8ClampedArray(map.length * 4)};
  const expected = new Uint8ClampedArray(image.data.length);
  const js = () => remapJs(source, map, weights, expected);
  const raster = factory(map, weights, image);
  const wasm = () => raster(source);
  js();
  wasm();
  assert.deepEqual(image.data, expected, `RGBA parity at ${outputWidth}×${outputHeight}`);
  const hash = createHash('sha256').update(image.data).digest('hex').slice(0, 12);
  console.log(`Lab 6 RGBA parity ${outputWidth}×${outputHeight} ${hash}`);

  if (process.argv.includes('--bench')) {
    const median = fn => {
      for (let i = 0; i < 50; i++) fn();
      const timings = Array.from({length: 9}, () => {
        const start = performance.now();
        for (let i = 0; i < 80; i++) fn();
        return (performance.now() - start) / 80;
      }).sort((a, b) => a - b);
      return timings[4].toFixed(3);
    };
    console.log(`  JS ${median(js)} ms, Rust WASM including copies ${median(wasm)} ms`);
  }
}
