import {execFileSync} from 'node:child_process';
// Resolve drop-in artwork at build time so missing logos never cause browser requests.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const stackPage = new URL('../../the6cube/stack/index.html', import.meta.url);
const html = readFileSync(stackPage, 'utf8');
const optional = /<template data-stack-logo="([a-z]+)"><\/template>/g;
const output = html.replace(optional, (placeholder, name) => {
  const src = 'logos/' + name + '.svg';
  return existsSync(new URL(src, stackPage)) ? `<img src="${src}" alt="">` : placeholder;
});
if (output !== html) writeFileSync(stackPage, output);

// Keep the generator order: discovery and search read previously generated pages.
// Import generators in one Node process to share startup and module initialization.
await import('./build-hall-shader.mjs');
await import('../plethora/verify-routes.mjs');
await import('../build-gabinho-rolls.mjs');
await import('../build-battle.mjs');
await (await import('../build-hackathons.mjs')).build();
await import('../build-plethora.mjs');
await import('../cv/build-bougie.mjs');
await import('../cv/build-hospitality.mjs');
await import('../cv/build.mjs');
await (await import('./build.mjs')).build();
execFileSync('python3', ['tools/build-search.py'], {stdio:'inherit'});
await import('../forms/build.mjs');
await import('../philosophy/build.mjs');
await import('../../lib/hackersbay/build-landing.js');
await import('../../app/raygifts/build.mjs');
await (await import('./performance.mjs')).optimizeImages();
await import('./loading-tips.mjs');
execFileSync(process.execPath, ['tools/site/build-camo-lookup.mjs', '--check'], {stdio:'inherit'});
