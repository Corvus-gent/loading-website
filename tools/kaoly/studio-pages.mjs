import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {kaolyTask} from './compiler.mjs';
import {fittingRoom} from './fitting-room.mjs';
import {packStudio} from './studio-pack.mjs';

const root = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const pack = await packStudio();
const bundle = await build({entryPoints:[join(root, 'studio/studio.js')], bundle:true,
  format:'esm', target:'es2022', minify:true, write:false});
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const bytes = Buffer.byteLength(script);
if (bytes > 15000) throw Error('Studio JS over 15 KB');
const count = kaolyTask('studio_pages', [root, pack], script).toString().trim();
await fittingRoom(root, pack);
console.log(count + ' variant pages; ' + bytes + ' bytes of JS per route');
