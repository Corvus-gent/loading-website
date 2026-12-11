import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {project, shade, viewFor} from '../../js/site/lab6/door/lens.js';

export const root = fileURLToPath(new URL('../../', import.meta.url));

export async function scratch(run) {
  const dir = await mkdtemp(join(tmpdir(), 'lab6-kernel-'));
  try {
    return await run(dir);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
}

export function lensFixture(dir) {
  execFileSync(process.execPath, ['tools/lab6-bake/capture.mjs', dir], {cwd: root});
  return readFile(join(dir, 'source.rgba'));
}

export function lookup(containerWidth, scale, source) {
  const view = viewFor(containerWidth, scale);
  const width = view.width * view.scale, height = view.height * view.scale;
  const map = new Uint32Array(width * height), weights = new Uint16Array(map.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = (x + 0.5) / view.scale, py = (y + 0.5) / view.scale;
      const [sx, sy] = project(px, py, view);
      const i = y * width + x;
      map[i] = sy * 872 + sx;
      weights[i] = shade(px, py, view);
    }
  }
  return {width, height, map, weights, source};
}

export function jsRemap(source, map, weights, output, pixels = map.length) {
  for (let i = 0; i < pixels; i++) {
    const p = source[map[i]], v = weights[i];
    const red = ((p & 255) * v) >> 8;
    const green = (((p >>> 8) & 255) * v) >> 8;
    const blue = (((p >>> 16) & 255) * v) >> 8;
    output[i] = 0xff000000 | red | (green << 8) | (blue << 16);
  }
}
