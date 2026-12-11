import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {jsRemap, lensFixture, lookup, root, scratch} from './fixture.mjs';

async function kernel(dir, simd) {
  const file = join(dir, simd ? 'simd.wasm' : 'scalar.wasm');
  execFileSync(process.env.RUSTC || 'rustc', [
    '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib',
    '-C', 'opt-level=3', '-C', 'panic=abort', '-C', 'strip=symbols',
    '-C', `target-feature=${simd ? '+' : '-'}simd128`,
    'tools/lab6-kernel-lab/remap.rs', '-o', file,
  ], {cwd: root});
  const binary = await readFile(file);
  const {instance} = await WebAssembly.instantiate(binary);
  return {instance, bytes: binary.length};
}

function bind({instance}, {source, map, weights}, pixels) {
  const {memory, remap, __heap_base: heap} = instance.exports;
  const inputAt = heap.value, lookupAt = inputAt + source.byteLength;
  const weightAt = lookupAt + map.byteLength;
  const outAt = Math.ceil((weightAt + weights.byteLength) / 4) * 4;
  const bytes = outAt + pixels * 4;
  if (bytes > memory.buffer.byteLength) memory.grow(Math.ceil((bytes - memory.buffer.byteLength) / 65536));
  const input = new Uint32Array(memory.buffer, inputAt, source.length);
  const output = new Uint32Array(memory.buffer, outAt, pixels);
  new Uint32Array(memory.buffer, lookupAt, map.length).set(map);
  new Uint16Array(memory.buffer, weightAt, weights.length).set(weights);
  const result = new Uint32Array(pixels);
  return {
    result,
    run(frame = source) {
      input.set(frame);
      remap(inputAt, lookupAt, weightAt, outAt, pixels);
      result.set(output);
    },
  };
}

function median(fn) {
  for (let i = 0; i < 40; i++) fn();
  const values = Array.from({length: 9}, () => {
    const start = performance.now();
    for (let i = 0; i < 50; i++) fn();
    return (performance.now() - start) / 50;
  }).sort((a, b) => a - b);
  return Number(values[4].toFixed(3));
}

await scratch(async dir => {
  const rgba = await lensFixture(dir);
  const source = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
  const scalar = await kernel(dir, false), simd = await kernel(dir, true);
  console.log(`Wasm scalar ${scalar.bytes} B, SIMD ${simd.bytes} B`);
  for (const [view, scale] of [[699, 1], [700, 1], [699, 2], [700, 2]]) {
    const fixture = lookup(view, scale, source);
    const {map, weights, width, height} = fixture;
    for (const pixels of [map.length, map.length - 1, map.length - 2, map.length - 3]) {
      const expected = new Uint32Array(pixels);
      const js = () => jsRemap(source, map, weights, expected, pixels);
      const a = bind(scalar, fixture, pixels), b = bind(simd, fixture, pixels);
      js();
      a.run();
      b.run();
      assert.deepEqual(a.result, expected);
      assert.deepEqual(b.result, expected);
      if (pixels === map.length && !process.argv.includes('--check')) {
        console.log(`${width}×${height} byte-identical; median ms/frame including Wasm copies`, {
          js: median(js), scalar: median(a.run), simd: median(b.run),
        });
      }
    }
  }
  console.log('JS, scalar Wasm and SIMD Wasm are byte-identical across four view sizes and all tails');
});
