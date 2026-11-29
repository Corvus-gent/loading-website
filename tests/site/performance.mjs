import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {optimizeImages} from '../../tools/site/performance.mjs';
const files=['index.html','public/realm-entry.html',...['realm','legion','gabe','daily','sf/larp'].map(p=>p+'/index.html')];
const read=(tag,key)=>new RegExp('\\s'+key+'=["\']([^"\']*)["\']','i').exec(tag)?.[1];
const images=html=>[...html.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]);
const content=html=>html.replace(/<img\b[^>]*>/gi,'').replace(/<link\b[^>]*>/gi,t=>read(t,'rel')==='icon'?'':t);
const before=await Promise.all(files.map(f=>fs.readFile(f,'utf8')));
const result=await optimizeImages();
assert(result.logos.reduce((n,a)=>n+a.bytes,0)+result.icon.bytes<(await fs.stat('logo.png')).size/8,'small logo assets replace the oversized PNG');
for(let i=0;i<files.length;i++){
 const html=await fs.readFile(files[i],'utf8');
 assert.equal(content(html),content(before[i]),files[i]+': gate, scripts, metadata and page content preserved');
 assert.deepEqual(images(html).map(t=>['alt','id','class','title'].map(k=>read(t,k))),images(before[i]).map(t=>['alt','id','class','title'].map(k=>read(t,k))));
 assert(!images(html).some(t=>read(t,'src')==='/logo.png'));
 const icons = source => [...source.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]).filter(tag => read(tag,'rel') === 'icon');
 const expectedIcons = icons(before[i]).map(tag => read(tag,'href') === '/logo.png' || read(tag,'data-perf-icon') === 'true' ? result.icon.url : read(tag,'href'));
 assert.deepEqual(icons(html).map(tag => read(tag,'href')), expectedIcons, files[i] + ': preserve custom and rotating icons');
}
const gallery=(await fs.readFile('sf/larp/index.html','utf8')).match(/<div class="site-grid sf-photos"[^>]*>([\s\S]*?)<\/div>/)[1];
const tags=images(gallery);assert.equal(tags.length,result.photos.size);
for(let i=0;i<tags.length;i++){
 assert(Number(read(tags[i],'width'))>0&&Number(read(tags[i],'height'))>0);
 assert.equal(read(tags[i],'loading'),i===0?'eager':'lazy');
 assert.equal(read(tags[i],'fetchpriority'),i===0?'high':'low');
 assert(read(tags[i],'style').includes('height:auto'));
}
for(const [src,photo]of result.photos)for(const variant of photo.variants){
 const info=await sharp(variant.file).metadata();assert.equal(info.width,variant.width);assert(variant.width<=photo.dimensions.width);assert.equal(info.format,'webp');assert(Math.abs(info.width/info.height-photo.dimensions.width/photo.dimensions.height)<0.001,'photo aspect ratio preserved');
 assert(variant.bytes<(await fs.stat('.'+src)).size);
}
const once=await Promise.all(files.map(f=>fs.readFile(f,'utf8')));await optimizeImages();assert.deepEqual(await Promise.all(files.map(f=>fs.readFile(f,'utf8'))),once,'repeatable output');
console.log('PASS: asset budgets, unchanged content/controls/alt text, explicit dimensions, eager first photo, lazy below-fold photos, no upscaling and idempotence.');

// Exercise the build without network access or a running image worker.
const fixture = await fs.mkdtemp(join(tmpdir(), 'corvus-image-cache-'));
try {
  for (const file of [...files, 'logo.png', 'sf/larp/photos.json']) {
    const target = join(fixture, file);
    await fs.mkdir(dirname(target), {recursive: true});
    await fs.copyFile(file, target);
  }
  await fs.cp('sf/larp/photos', join(fixture, 'sf/larp/photos'), {recursive: true});
  await fs.mkdir(join(fixture, 'tools/site'), {recursive: true});
  const optimizer = fileURLToPath(new URL('../../tools/site/performance.mjs', import.meta.url));
  const build = (...args) => execFileSync(process.execPath, [optimizer, ...args], {cwd: fixture, encoding: 'utf8'});
  build('--prepare-assets');
  const outputDir = join(fixture, 'img/performance');
  const encodedFiles = await fs.readdir(outputDir);
  const count = encodedFiles.length;
  assert(count >= 3);
  assert(build().includes('Image variants: ' + count + ' reused, 0 encoded.'));
  const [missing, damaged] = encodedFiles.map(file => join(outputDir, file));
  const expected = await Promise.all([fs.readFile(missing), fs.readFile(damaged)]);
  await fs.unlink(missing);
  await fs.writeFile(damaged, 'invalid image');
  assert(build().includes('Image variants: ' + (count - 2) + ' reused, 2 encoded.'));
  assert.deepEqual(await Promise.all([fs.readFile(missing), fs.readFile(damaged)]), expected);
  await sharp({create: {width: 80, height: 80, channels: 3, background: '#ef8432'}})
    .png().toFile(join(fixture, 'logo.png'));
  assert(build().includes('Image variants: ' + (count - 3) + ' reused, 3 encoded.'));
  await fs.unlink(join(fixture, 'tools/site/prepared-images.json'));
  assert(build().includes('Image variants: 0 reused, ' + count + ' encoded.'));
  console.log('PASS: prepared variants, missing and corrupt files, changed source, and offline build fallback.');
} finally {
  await fs.rm(fixture, {recursive: true, force: true});
}
