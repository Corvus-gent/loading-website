import {kaolyTask} from './compiler.mjs';
import {writeAssetPack} from './asset-pack.mjs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {build} from 'esbuild';
import {garmentMesh} from './studio-mesh.mjs';
import {findVariant, imageKey} from '../../kaoly/merch/mock/catalog.mjs';

export async function fittingRoom(root, studioPack) {
  const dir = join(root, 'studio');
  const editions = [findVariant('h1-tonal'), findVariant('h4')];
  const full = await readFile(join(dir, 'immutable', studioPack));
  const start = 8 + full.readUInt32LE(4);
  const index = JSON.parse(full.toString('utf8', 8, start));
  const entries = {'hoodie.mesh': [garmentMesh('hoodie', {segments:40, steps:2}), 'application/octet-stream']};
  const posters = [];
  const models = [];
  const size = 552;
  for (const [row, v] of editions.entries()) {
    const model = {kind:'hoodie'};
    for (const [column, side] of ['back', 'front'].entries()) {
      const key = imageKey(v, side) + '.webp';
      const [offset, bytes, type] = index[key];
      entries[key] = [full.subarray(start + offset, start + offset + bytes), type];
      model[side] = key;
      posters.push({input:await sharp(join(root, 'ladder/images', key)).resize(size, size).toBuffer(), left:column*size, top:row*size});
    }
    models.push(model);
  }
  entries['models.json'] = [Buffer.from(JSON.stringify(models)), 'application/json'];
  const pack = writeAssetPack(join(dir, 'immutable'), 'hoodie.', 16, {
    entries: Object.entries(entries).map(([key, [bytes, mime]]) => [key, mime, bytes])
  });
  const name = pack.name;
  const atlases = await Promise.all([[0,1],[0],[1]].map(rows => sharp({
    create:{width:size*2,height:size*rows.length,channels:3,background:'#dfded8'}
  }).composite(rows.flatMap((row,i) => posters.slice(row*2,row*2+2).map(p=>({...p,top:i*size}))))
    .webp({quality:79}).toBuffer()));
  const js = (await build({entryPoints:[join(dir,'fitting.js')], bundle:true, format:'esm',
    minify:true, target:'es2022', write:false})).outputFiles[0].text;
  if (Buffer.byteLength(js) > 15000) throw Error('Fitting room exceeds 15 KB of JS');
  const input = {
    editions: editions.map((variant, index) => ({
      id: variant.id,
      photo: '/merch/ladder/images/' + imageKey(variant, index === 0 ? 'front' : 'back') + '-sm.webp'
    })),
    atlases: atlases.map(bytes => bytes.toString('base64')),
    script: js
  };
  kaolyTask('fitting_pages', [dir, name], JSON.stringify(input));
  console.log('Hoodie studio:',pack.bytes,'pack bytes,',Buffer.byteLength(js),'JS bytes');
}
