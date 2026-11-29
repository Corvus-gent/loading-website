import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
const output = 'img/performance';
const files = ['index.html','public/realm-entry.html',...['realm','legion','gabe','daily','sf/larp'].map(p=>p+'/index.html')];
const attr = (tag,key) => new RegExp('\\s'+key+'\\s*=\\s*(["\'])(.*?)\\1','i').exec(tag)?.[2];
function set(tag,key,value) {
  const re = new RegExp('\\s'+key+'\\s*=\\s*(["\'])(.*?)\\1','i');
  const field = ' '+key+'="'+String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')+'"';
  return re.test(tag) ? tag.replace(re,()=>field) : tag.replace(/\s*\/?>$/,end=>field+end);
}
const manifestPath = 'tools/site/prepared-images.json';
const sha256 = data => createHash('sha256').update(data).digest('hex');

async function readPreparedImages() {
  try {
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    return manifest && typeof manifest === 'object' ? manifest : {};
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
    throw error;
  }
}

async function encode(image, name, width, png) {
  const isLogo = name === 'logo';
  const size = isLogo ? {width, height: width, fit: 'fill'} : {width};
  const resized = sharp(image).resize({...size, withoutEnlargement: true});
  return png ? resized.png({compressionLevel: 9}).toBuffer()
             : resized.webp(isLogo ? {lossless: true} : {quality: 82}).toBuffer();
}

async function prepareImages(refresh = false) {
  await fs.mkdir(output, {recursive: true});
  const prepared = refresh ? {} : await readPreparedImages();
  const entries = {};
  // Include the encoder source and codec versions so recipe changes miss the cache.
  const recipe = sha256(await fs.readFile(new URL(import.meta.url)));
  const versions = [sharp.versions.sharp, sharp.versions.vips, sharp.versions.webp, sharp.versions.png];
  let reused = 0;
  let encoded = 0;

  async function asset(name, image, width, png = false) {
    const key = sha256(JSON.stringify([recipe, versions, sha256(image), name, width, png]));
    const prefix = output + '/' + name + '-' + width + '-';
    const suffix = png ? '.png' : '.webp';
    const filename = hash => prefix + hash.slice(0,12) + suffix;
    let hash = prepared[key];
    let bytes;
    if (typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)) {
      try {
        const stored = await fs.readFile(filename(hash));
        if (sha256(stored) === hash) bytes = stored.length;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    if (bytes === undefined) {
      const data = await encode(image, name, width, png);
      hash = sha256(data);
      await fs.writeFile(filename(hash), data);
      bytes = data.length;
      encoded++;
    } else {
      reused++;
    }
    entries[key] = hash;
    const file = filename(hash);
    return {url: '/' + file + '?v=' + hash.slice(0,12), file, width, bytes};
  }

  const logo = await fs.readFile('logo.png');
  const logos = await Promise.all([asset('logo',logo,32),asset('logo',logo,64)]);
  const icon = await asset('logo',logo,64,true), photos = new Map();
  for (const row of JSON.parse(await fs.readFile('sf/larp/photos.json','utf8'))) {
    const src='/sf/larp/'+row.photo, input=await fs.readFile('.'+src), dimensions=await sharp(input).metadata();
    const variants=[];
    // Existing 360px WebPs are already appropriately sized. Never upscale them.
    if (dimensions.width>720) for (const width of [360,720]) variants.push(await asset(row.photo.split('/').at(-1).replace(/\.\w+$/,''),input,width));
    photos.set(src,{dimensions,variants});
  }
  if (refresh) {
    await fs.writeFile(manifestPath, JSON.stringify(entries, null, 2) + '\n');
  }
  console.log('Image variants: ' + reused + ' reused, ' + encoded + ' encoded.');
  return {logos, icon, photos, reused, encoded};
}

export async function optimizeImages() {
  const result = await prepareImages();
  const {logos, icon, photos} = result;
  for (const file of files) {
    let photoIndex=0, html=await fs.readFile(file,'utf8');
    html=html.replace(/<link\b[^>]*>/gi,tag => attr(tag,'rel')==='icon' && (attr(tag,'href')==='/logo.png' || attr(tag,'data-perf-icon')==='true') ? set(set(tag,'data-perf-icon','true'),'href',icon.url) : tag);
    html=html.replace(/<img\b[^>]*>/gi,tag => {
      const src=attr(tag,'data-perf-src') || attr(tag,'src');
      if (src==='/logo.png') {
        tag=set(tag,'data-perf-src',src);
        tag=set(tag,'src',logos[0].url); tag=set(tag,'srcset',logos.map(a=>a.url+' '+a.width+'w').join(', '));
        tag=set(tag,'sizes',(attr(tag,'width') || '28')+'px');
        tag=set(tag,'loading','lazy'); return set(tag,'decoding','async');
      }
      const photo=photos.get(src);if (!photo) return tag;
      const first=photoIndex++===0, {dimensions,variants}=photo;
      tag=set(tag,'data-perf-src',src);
      tag=set(tag,'width',dimensions.width); tag=set(tag,'height',dimensions.height);
      // Keep the gallery's existing CSS aspect-ratio/object-fit crop unchanged.
      const style=(attr(tag,'style') || '').replace(/(?:^|;)\s*height\s*:[^;]*/gi,'').replace(/^;+|;+$/g,'');
      tag=set(tag,'style',(style?style+';':'')+'height:auto');
      tag=set(tag,'loading',first?'eager':'lazy'); tag=set(tag,'fetchpriority',first?'high':'low');tag=set(tag,'decoding','async');
      if (variants.length) {
        tag=set(tag,'src',variants[0].url);tag=set(tag,'srcset',variants.map(a=>a.url+' '+a.width+'w').join(', '));
        tag=set(tag,'sizes','(max-width:700px) calc(100vw - 36px), (max-width:833px) calc((100vw - 66px) / 2), (max-width:1120px) calc((100vw - 84px) / 3), 346px');
      }
      return tag;
    });
    await fs.writeFile(file,html);
  }
  console.log('Performance: small content-hashed logo/favicon, responsive SF photos, explicit dimensions and lazy below-fold images.');
  return {files, ...result};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--prepare-assets') await prepareImages(true);
  else await optimizeImages();
}
