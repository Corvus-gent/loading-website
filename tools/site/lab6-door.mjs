import {createHash} from 'node:crypto';
import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';

const root = new URL('../../', import.meta.url);

export async function buildDoor() {
  const out = new URL('public/lab6/door/', root);
  await mkdir(out, {recursive: true});
  const result = await build({
    absWorkingDir: fileURLToPath(root),
    entryPoints: ['js/site/lab6/door/loop.js', 'js/site/lab6/door/panel.js'],
    outdir: fileURLToPath(out),
    chunkNames: '[name]-[hash]',
    bundle: true,
    splitting: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    write: false,
  });
  const total = result.outputFiles.reduce((sum, file) => sum + gzipSync(file.contents).length, 0);
  if (total >= 25_000) throw Error(`Lab 6 door JS over budget: ${total} bytes gzip`);
  const glue = gzipSync(result.outputFiles.find(file => file.path.endsWith('/loop.js')).contents).length;
  if (glue >= 2000) throw Error(`Lab 6 GPU glue over budget: ${glue} bytes gzip`);
  console.log(`Lab 6 GPU glue: ${glue} bytes gzip`);
  const hash = createHash('sha256');
  const names = new Set();
  for (const {path, contents} of result.outputFiles) {
    names.add(path);
    hash.update(contents);
    await writeFile(path, contents);
  }
  for (const name of await readdir(out)) {
    const path = fileURLToPath(new URL(name, out));
    if (/^(chunk|fallback2d|fm|shader)-[A-Z0-9]+\.js$/.test(name) && !names.has(path)) await rm(path);
  }
  for (const name of ['door.css', 'door/atlas.png', 'door/atlas.json', 'door-wide.png', 'door-narrow.png', 'fonts/dotgothic16.woff2',
    'fonts/sans.woff2', 'fonts/mono.woff2', 'fonts/space.woff2']) {
    hash.update(await readFile(new URL('public/lab6/' + name, root)));
  }
  hash.update(await readFile(new URL('6/lab6-door-sw.js', root)));
  const version = hash.digest('hex').slice(0, 12);
  await writeFile(new URL('js/site/lab6/door-version.js', root), `export default '${version}';\n`);
  console.log(`Lab 6 door: ${total} bytes gzip across all JS chunks`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await buildDoor();
