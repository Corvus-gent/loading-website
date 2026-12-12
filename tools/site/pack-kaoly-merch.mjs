import {createHash} from 'node:crypto';
import {readdir, readFile, mkdir, writeFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root = fileURLToPath(new URL('../../kaoly/merch/', import.meta.url));
const types = {'.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg',
  '.json':'application/json','.woff2':'font/woff2','.wav':'audio/wav','.mp3':'audio/mpeg',
  '.ogg':'audio/ogg','.mp4':'video/mp4','.pdf':'application/pdf','.zip':'application/zip'};
const index = Object.create(null), chunks = [];
let offset = 0;
async function collect(dir = '') {
  for (const name of (await readdir(join(root, dir), {withFileTypes:true})).sort((a,b)=>a.name < b.name ? -1 : 1)) {
    const key = dir + name.name;
    if (name.isDirectory()) {
      if (!['immutable','mock','ladder','ab','review','objets'].includes(key)) await collect(key + '/');
    } else if (name.isFile() && (types[extname(key)] || key.startsWith('library/'))) {
      const bytes = await readFile(join(root, key));
      index[key] = [offset, bytes.length, types[extname(key)] || 'application/octet-stream'];
      chunks.push(bytes);
      offset += bytes.length;
    }
  }
}
await collect();
const manifest = Buffer.from(JSON.stringify(index));
const header = Buffer.from('KAP1....');
header.writeUInt32LE(manifest.length, 4);
const packed = Buffer.concat([header, manifest, ...chunks]);
const hash = createHash('sha256').update(packed).digest('hex').slice(0,20);
const packPath = 'immutable/merch.' + hash + '.bin';
await mkdir(join(root, 'immutable'), {recursive:true});
await writeFile(join(root, packPath), packed);

const designCss = await readFile(join(root,'designs/designs.css'),'utf8');
const css = (await readFile(join(root, 'shop/style.css'),'utf8')).replace(/@font-face\s*\{[^}]*\}/g,'');
for (const [page, entry, name='index.html'] of [['','lab.js'],['designs/','designs/email.js'],['designs/','designs/email.js','en.html']]) {
  const file = join(root,page,name);
  let html = await readFile(file,'utf8');
  // Replace generated blocks as well, so consecutive builds use the latest sources.
  html = html.replace(/<script type="module" data-merch-entry>[\s\S]*?<\/script>/, '<script type="module"></script>');
  html = html.replace(/<meta name="kaoly-pack"[^>]*>/g,'').replace(/<link rel="icon" href="data:,">/g,'');
  html = html.replace('</head>', '<meta name="kaoly-pack" content="/merch/'+packPath+'"><link rel="icon" href="data:,"></head>');
  html = html.replace(/<link rel="stylesheet" href="\/merch\/designs\/designs\.css">|<style data-design-style>[\s\S]*?<\/style>/, () => '<style data-design-style>'+designCss+'</style>');
  html = html.replace(/<link rel="preload"[^>]*as="font"[^>]*>/g,'');
  html = html.replace(/<link rel="stylesheet" href="(?:shop\/)?style\.css">|<style data-merch-style>[\s\S]*?<\/style>/, () => '<style data-merch-style>'+css+'</style>');
  html = html.replace(/<img\b[^>]*?\ssrc="([^"]+)"[^>]*>/g,(tag,src,position) => {
    if (html.slice(position-10,position)==='<noscript>') return tag;
    const key = src.startsWith('/merch/') ? src.slice(7) : page+src;
    if (!index[key]) throw new Error('Unpacked image '+src);
    return tag.replace('src="'+src+'"','data-merch-asset="'+key+'"')+'<noscript>'+tag+'</noscript>';
  });
  const result = await build({entryPoints:[join(root,entry)],bundle:true,format:'esm',target:'es2022',minify:true,write:false});
  const js = result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
  const script = /<script\b[^>]*(?:type="module"|data-merch-entry)[^>]*>[\s\S]*?<\/script>/;
  if (!script.test(html)) throw new Error('Missing module in '+file);
  html = html.replace(script,()=>'<script type="module" data-merch-entry>'+js+'</script>');
  await writeFile(file,html);
}
console.log('Kaoly merch:',Object.keys(index).length,'assets,',packed.length,'bytes,',packPath);

await import('./kaoly-storefront.mjs');
await import('./kaoly-asset-library.mjs');
