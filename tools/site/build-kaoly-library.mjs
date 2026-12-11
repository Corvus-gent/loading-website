import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, stat, writeFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../kaoly/assets/', import.meta.url));
const page = join(root, 'library/index.html');
const origin = 'https://kaoly.corvus.gent';
const types = {png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp',
  gif:'image/gif', svg:'image/svg+xml', avif:'image/avif', tiff:'image/tiff',
  mp4:'video/mp4', webm:'video/webm', pdf:'application/pdf', zip:'application/zip',
  json:'application/json', txt:'text/plain', mp3:'audio/mpeg', wav:'audio/wav'};
const escape = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

async function* files(prefix = '') {
  for (const entry of await readdir(join(root, prefix), {withFileTypes:true})) {
    const name = prefix + entry.name;
    if (entry.name.startsWith('.') || name === 'library' || name === 'manifest.json') continue;
    if (entry.isDirectory()) yield* files(name + '/');
    else if (entry.isFile()) yield name;
  }
}

async function dimensions(path, type) {
  if (type.startsWith('image/')) {
    const m = await sharp(path).metadata();
    return [m.autoOrient?.width ?? m.width, m.pages > 1 ? m.pageHeight || m.height : m.autoOrient?.height ?? m.height];
  }
  if (type.startsWith('video/')) {
    const {Input, FilePathSource, MP4, WEBM} = await import('mediabunny');
    const input = new Input({source:new FilePathSource(path), formats:[MP4, WEBM]});
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error('Missing video track in ' + path);
      return await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
    } finally { input.dispose(); }
  }
  return [null, null];
}

async function tile({name,url,type,w,h,bytes}) {
  const size = bytes < 1000 ? bytes + ' B' : bytes < 1e6 ? Math.round(bytes/1000) + ' KB' : (bytes/1e6).toFixed(1) + ' MB';
  const original = '/kaoly' + new URL(url).pathname;
  let media;
  if (type.startsWith('image/')) {
    let source = '';
    if (['image/jpeg','image/png','image/tiff','image/avif'].includes(type) && (w > 560 || h > 700 || type === 'image/tiff')) {
      const preview = await sharp(join(root,name)).rotate().resize({width:480,height:600,fit:'inside',withoutEnlargement:true}).avif({quality:52}).toBuffer();
      const file = createHash('sha256').update(preview).digest('hex').slice(0,20) + '.avif';
      if (preview.length < bytes || type === 'image/tiff') {
        await writeFile(join(root,'library/previews',file),preview);
        source = `<source type="image/avif" width="${w}" height="${h}" srcset="/kaoly/assets/library/previews/${file}">`;
      }
    }
    media = `<img src="${original}" width="${w}" height="${h}" loading="lazy" decoding="async" alt="">`;
    if (source) media = '<picture>' + source + media + '</picture>';
  } else if (type.startsWith('video/')) {
    media = `<video src="${original}" width="${w}" height="${h}" muted loop playsinline preload="metadata"></video>`;
  } else {
    media = `<span class="file">${escape(extname(name).slice(1) || 'FILE')}</span>`;
  }
  const copyLabel = type.startsWith('image/') ? 'Copy image' : 'Copy link';
  const details = w && h ? `${w}×${h} · ${size}` : size;
  return `<div class="asset"><a class="tile" href="${escape(url)}" aria-describedby="copy-help"><span class="frame">${media}<span class="hint" aria-hidden="true"><span class="copy-icon"></span><span class="copy-label">${copyLabel}</span></span><span class="handles" aria-hidden="true"><i></i><i></i></span></span><span class="caption">${escape(name)}<span class="file-meta"> · ${details}</span></span></a><a class="save" href="${original}" download="${escape(name.split('/').pop())}" aria-label="Download ${escape(name)}" title="Download original">↓</a></div>`;
}

const manifest = [];
for await (const name of files()) {
  const type = types[extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream';
  const path = join(root, name);
  const [w,h] = await dimensions(path, type);
  const url = origin + '/assets/' + name.split('/').map(encodeURIComponent).join('/');
  manifest.push({name,url,type,w,h,bytes:(await stat(path)).size});
}
manifest.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
await mkdir(join(root,'library/previews'), {recursive:true});
const tiles = [];
for (const item of manifest) tiles.push(await tile(item));
const html = await readFile(page, 'utf8');
const range = /<!-- assets:start -->[\s\S]*?<!-- assets:end -->/;
if (!range.test(html)) throw new Error('Missing KAOLY library template markers');
await writeFile(page, html.replace(range, () => ['<!-- assets:start -->', ...tiles, '<!-- assets:end -->'].join('\n')));
await writeFile(join(root,'manifest.json'), JSON.stringify(manifest,null,2)+'\n');
