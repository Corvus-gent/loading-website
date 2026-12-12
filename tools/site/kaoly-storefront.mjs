import {build} from 'esbuild';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {kaolyTask} from '../kaoly/compiler.mjs';

const source = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const root = process.argv[2] || source;
const items = fileURLToPath(new URL('../kaoly/storefront-items.json', import.meta.url));
const result = await build({entryPoints:[join(source,'shop/storefront.js')],bundle:true,
  format:'esm',target:'es2022',minify:true,write:false});
kaolyTask('storefront', [source, root, items, process.argv.includes('--unpacked') ? 'unpacked' : 'packed'],
  result.outputFiles[0].text);
