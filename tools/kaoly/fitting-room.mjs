import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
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
  const windows = {}, chunks = [];
  let offset = 0;
  for (const [key, [bytes, type]] of Object.entries(entries)) {
    windows[key] = [offset, bytes.length, type]; chunks.push(bytes); offset += bytes.length;
  }
  const header = Buffer.from('KAP1....'), manifest = Buffer.from(JSON.stringify(windows));
  header.writeUInt32LE(manifest.length, 4);
  const payload = Buffer.concat([header, manifest, ...chunks]);
  const name = 'hoodie.' + createHash('sha256').update(payload).digest('hex').slice(0,16) + '.bin';
  await writeFile(join(dir, 'immutable', name), payload);
  const atlas = await sharp({create:{width:size*2,height:size*2,channels:3,background:'#dfded8'}})
    .composite(posters).webp({quality:79}).toBuffer();
  const js = (await build({entryPoints:[join(dir,'fitting.js')], bundle:true, format:'esm',
    minify:true, target:'es2022', write:false})).outputFiles[0].text;
  if (Buffer.byteLength(js) > 15000) throw Error('Fitting room exceeds 15 KB of JS');
  const css = await readFile(join(dir,'fitting.css'), 'utf8');
  for (const fr of [true,false]) {
    const t = (a,b) => fr ? a : b;
    const variantLink = id => '/merch/studio/'+id+(fr?'':'-en')+'.html';
    const prefix = t('/merch/ladder/','/merch/ladder/en.html');
    const radio = (group,value,label,checked) => '<label><input type="radio" name="'+group+'" value="'+value+'"'+(checked?' checked':'')+'><span>'+label+'</span></label>';
    const html = `<!doctype html><html lang="${t('fr','en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f4ee"><meta name="kaoly-pack" content="/merch/studio/immutable/${name}"><link rel="icon" href="data:,"><title>${t('Le hoodie marine','The navy hoodie')} · Kaoly</title><style>${css}
.photos{--atlas:url(data:image/webp;base64,${atlas.toString('base64')})}</style></head>
<body><header><a class="brand" href="/merch/shop/">kaoly</a><nav><a href="/merch/shop/">${t('Boutique','Shop')}</a><a id="language" lang="${t('en','fr')}" href="${t('en.html','index.html')}">${t('English','Français')}</a></nav></header>
<main><div class="heading"><h1>${t('Le hoodie <em>marine.</em>','The navy <em>hoodie.</em>')}</h1>
<p>${t('Une coupe, deux éditions.','One cut, two editions.')}</p></div>
<fieldset class="editions"><legend>${t('Édition','Edition')}</legend>
${radio('edition','both',t('Comparer','Compare'),true)}${radio('edition','studio','Studio')}${radio('edition','hack','Hack edition')}</fieldset>
<section class="stage" aria-label="${t('Cabine d’essayage','Fitting room')}">
<div class="photos"><figure data-edition="studio"><div class="photo studio" role="img" aria-label="${t('Sweat marine, poitrine ton sur ton et dos uni','Navy hoodie, tonal chest and plain back')}"></div><figcaption>Studio</figcaption></figure><figure data-edition="hack"><div class="photo hack" role="img" aria-label="${t('Sweat marine, rayures jaunes et lettrage au dos','Navy hoodie, yellow sleeve stripes and back lettering')}"></div><figcaption>Hack edition</figcaption></figure></div>
<canvas hidden tabindex="0" aria-label="${t('Tourner avec les flèches du clavier','Rotate with the arrow keys')}"></canvas></section>
<div class="tools"><fieldset class="angles"><legend>${t('Angle','Angle')}</legend>${radio('side','back',t('Dos','Back'),true)}${radio('side','front',t('Face','Front'))}</fieldset>
<div class="actions"><button id="detail" hidden aria-pressed="false">${t('Détail','Detail')}</button><button id="enter" class="enter" hidden>${t('Tourner en 3D','Rotate in 3D')}</button></div></div>
<p role="status" id="status"></p><footer><div><a href="${variantLink('h1-tonal')}">Studio ↗</a><a href="${variantLink('h4')}">Hack edition ↗</a></div><a href="${prefix}">${t('Toutes les variantes','All variants')} ↗</a></footer>
</main><script type="module">${js}</script></body></html>`;
    await writeFile(join(dir,fr?'index.html':'en.html'),html);
  }
  console.log('Fitting room:',payload.length,'pack bytes,',atlas.length,'poster bytes,',Buffer.byteLength(js),'JS bytes');
}
