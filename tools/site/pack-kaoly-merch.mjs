import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {kaolyTask} from '../kaoly/compiler.mjs';

const root = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const scripts = {};
for (const [key, file] of [['lab', 'lab.js'], ['design', 'designs/email.js']]) {
  const bundle = await build({entryPoints:[join(root,file)],bundle:true,format:'esm',
    target:'es2022',minify:true,write:false});
  scripts[key] = bundle.outputFiles[0].text;
}
process.stdout.write(kaolyTask('design_pages', [root], JSON.stringify(scripts)));
await import('./kaoly-storefront.mjs');
await import('./kaoly-asset-library.mjs');
