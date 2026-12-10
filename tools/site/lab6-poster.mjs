import {createCanvas, GlobalFonts, ImageData} from '@napi-rs/canvas';
import optimise, {init} from '@jsquash/oxipng/optimise.js';
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = new URL('../../', import.meta.url);

export async function buildDoorPosters() {
  const font = fileURLToPath(new URL('public/lab6/fonts/dotgothic16.woff2', root));
  if (!GlobalFonts.registerFromPath(font, 'DotGothic16')) throw Error('Lab 6 poster font unavailable');
  const require = createRequire(import.meta.url);
  const codec = resolve(dirname(require.resolve('@jsquash/oxipng')), 'codec/pkg/squoosh_oxipng_bg.wasm');
  await init(await readFile(codec));
  globalThis.ImageData ??= ImageData;
  const file = new URL('docs/lab6/lab6-door-scene.reference.js', root);
  const source = await readFile(file, 'utf8');
  const window = {};
  const document = {createElement: () => createCanvas(1, 1)};
  const start = runInNewContext(source + '\nstartHarbour', {window, document}, {filename: file.pathname});
  for (const [name, clientWidth] of [['wide', 700], ['narrow', 699]]) {
    const canvas = createCanvas(1, 1);
    canvas.parentElement = {clientWidth, addEventListener() {}};
    start(canvas, {still: true, t: 4000});
    const bytes = Buffer.from(await optimise(canvas.toBuffer('image/png'), {level: 4}));
    if (bytes.length >= 60_000) throw Error(`Lab 6 ${name} poster over budget: ${bytes.length}`);
    await writeFile(new URL(`public/lab6/door-${name}.png`, root), bytes);
    console.log(`Lab 6 poster ${name}: ${bytes.length} bytes`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildDoorPosters();
