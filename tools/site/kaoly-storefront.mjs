import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import sharp from 'sharp';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {kaolyTask} from '../kaoly/compiler.mjs';

const source = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const root = process.argv[2] || source;
const items = fileURLToPath(new URL('../kaoly/storefront-items.json', import.meta.url));
const result = await build({entryPoints:[join(source,'shop/storefront.js')],bundle:true,
  format:'esm',target:'es2022',minify:true,write:false});
// The four garment photographs share a native, responsive image sheet on the collection.
async function collectionSheet() {
  const catalog = JSON.parse(await readFile(items, 'utf8'));
  const keys = catalog.filter(p => !p.single).map(p => 'ladder/images/' + p[p.cover] + '.webp');
  const columns = Math.ceil(Math.sqrt(keys.length));
  const folder = join(root, 'immutable');
  await mkdir(folder, {recursive:true});
  const variants = [];
  for (const tile of [450, 900, 1600]) {
    const layers = await Promise.all(keys.map(async (key, i) => ({
      input: await sharp(join(root,key)).resize(tile,tile).png().toBuffer(),
      left: (i % columns) * tile,
      top: Math.floor(i / columns) * tile
    })));
    const width = tile * columns;
    const bytes = await sharp({create:{width,height:width,channels:3,background:'#c8c0b9'}})
      .composite(layers).webp({quality:87,smartSubsample:true}).toBuffer();
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16);
    const file = 'collection-' + hash + '.webp';
    await writeFile(join(folder,file),bytes);
    variants.push({width,url:'/merch/immutable/' + file});
  }
  return {keys,columns,variants};
}

const unpacked = process.argv.includes('--unpacked');
const sheet = unpacked ? null : await collectionSheet();
kaolyTask('storefront', [source, root, items, unpacked ? 'unpacked' : 'packed'],
  JSON.stringify({js:result.outputFiles[0].text, sheet}));
