import {build} from 'esbuild';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {kaolyTask} from '../kaoly/compiler.mjs';

const root = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const catalog = fileURLToPath(new URL('../kaoly/library-collections.json', import.meta.url));
const result = await build({entryPoints:[join(root,'designs/library.js')],bundle:true,
  format:'esm',target:'es2022',minify:true,write:false});
kaolyTask('library', [root, catalog], result.outputFiles[0].text);
