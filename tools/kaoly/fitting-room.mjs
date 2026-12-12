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
  const atlases = await Promise.all([[0,1],[0],[1]].map(rows => sharp({
    create:{width:size*2,height:size*rows.length,channels:3,background:'#dfded8'}
  }).composite(rows.flatMap((row,i) => posters.slice(row*2,row*2+2).map(p=>({...p,top:i*size}))))
    .webp({quality:79}).toBuffer()));
  const js = (await build({entryPoints:[join(dir,'fitting.js')], bundle:true, format:'esm',
    minify:true, target:'es2022', write:false})).outputFiles[0].text;
  if (Buffer.byteLength(js) > 15000) throw Error('Fitting room exceeds 15 KB of JS');
  const css = await readFile(join(dir,'fitting.css'), 'utf8');
  for (const fr of [true,false]) {
    const t = (a,b) => fr ? a : b;
    const page = (id,english=!fr) => '/merch/studio/'+id+(english?'-en':'')+'.html';
    const objects = '/merch/objets/'+(fr?'':'en.html');
    const prefix = t('/merch/ladder/','/merch/ladder/en.html');
    const radio = (group,value,label,checked) => '<label><input type="radio" name="'+group+'" value="'+value+'"'+(checked?' checked':'')+'><span>'+label+'</span></label>';
    const titles = ['Studio','Hack edition'];
    const ids = ['studio','hack'];
    const descriptions = [t('Petit ovale ton sur ton sur la poitrine. Dos uni.',
      'A small tonal oval on the chest. Plain back.'),t('Deux rayures par manche. « Need money for tokens » au dos.',
      'Two stripes per sleeve. “Need money for tokens” on the back.')];
    const sides = [t('Devant','Front'),t('Dos','Back')];
    const photos = ids.map((_,i)=>'/merch/ladder/images/'+imageKey(editions[i],i===0?'front':'back')+'-sm.webp');
    const header = other => `<header><a class="brand" href="/merch/shop/">kaoly</a><nav><a href="${objects}">${t('Objets 3D','3D objects')}</a><a href="/merch/shop/${fr?'':'en.html'}">${t('Boutique','Shop')}</a><a id="language" lang="${t('en','fr')}" href="${other}">${t('English','Français')}</a></nav></header>`;
    const head = title => `<!doctype html><html lang="${t('fr','en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f4ee"><link rel="icon" href="data:,"><title>${title} · Kaoly</title>`;
    const hoodie = t('Le hoodie marine','The navy hoodie');
    const cards = ids.map((id,i)=>`<a class="edition-card" href="${page('hoodie-'+id)}"><img src="${photos[i]}" width="450" height="450" alt="${sides[i]} · ${descriptions[i]}"><h2>${titles[i]} <span aria-hidden="true">↗</span></h2></a>`).join('');
    const landing = head(hoodie)+`<style>${css}</style></head><body>${header(fr?'en.html':'index.html')}<main>
<div class="heading"><h1>${t('Le hoodie <em>marine.</em>','The navy <em>hoodie.</em>')}</h1></div>
<div class="edition-grid">${cards}</div><footer><a href="${page('compare')}">${t('Comparer les éditions','Compare editions')}</a><a href="${objects}">${t('Objets à imprimer','Printable objects')} ↗</a></footer>
</main><script>const q=new URLSearchParams(location.search),id=q.get('edition');if(['studio','hack','both'].includes(id)){const u=new URL(id==='both'?'compare${fr?'':'-en'}.html':'hoodie-'+id+'${fr?'':'-en'}.html',location.href);if(['front','back'].includes(q.get('side')))u.searchParams.set('side',q.get('side'));location.replace(u)}</script></body></html>`;
    await writeFile(join(dir,fr?'index.html':'en.html'),landing);
    for(const [which,edition] of ['both',...ids].entries()){
      const solo=which!==0, idx=which-1;
      const slug=solo?'hoodie-'+edition:'compare';
      const firstSide=edition==='studio'?'front':'back';
      const title=solo?hoodie+' · '+titles[idx]:t('Comparer les éditions','Compare editions');
      const figures=ids.map((id,i)=>solo && i!==idx?'':`<figure data-edition="${id}"><div class="photo ${id}" role="img" aria-label="${descriptions[i]}"></div><figcaption>${titles[i]}</figcaption></figure>`).join('');
      const switches=solo?'':`<fieldset class="editions"><legend>${t('Édition','Edition')}</legend>${radio('edition','both',t('Comparer','Compare'),true)}${radio('edition','studio','Studio')}${radio('edition','hack','Hack edition')}</fieldset>`;
      const buy = '/merch/shop/hoodie-'+edition+(fr?'':'-en')+'.html';
      const footer=solo?`<a href="${buy}">${t('Réserver ma taille','Reserve my size')} ↗</a><a href="/merch/review/${editions[idx].id}/${editions[idx].id}-${fr?'fr':'en'}.pdf">${t('Fiche A4','A4 sheet')} ↓</a><a href="${page('hoodie-'+ids[1-idx])}">${titles[1-idx]} ↗</a>`:
        ids.map((id,i)=>`<a href="${page('hoodie-'+id)}">${titles[i]} ↗</a>`).join('');
      const html=head(title)+`<meta name="kaoly-pack" content="/merch/studio/immutable/${name}"><style>${css}
.photos{--atlas:url(data:image/webp;base64,${atlases[which].toString('base64')})}</style></head>
<body data-edition="${edition}" data-default-side="${firstSide}">${header(page(slug,fr))}<main>
<div class="heading"><h1>${solo?`${hoodie} <em>${titles[idx]}.</em>`:title}</h1>${solo?`<p>${descriptions[idx]}</p>`:''}</div>${switches}
<section class="stage"${edition==='studio'?' data-scroll-reveal':''} aria-label="${t('Cabine d’essayage','Fitting room')}"><div class="photos">${figures}</div><canvas hidden aria-hidden="true" aria-label="${t('Tourner avec les flèches du clavier','Rotate with the arrow keys')}"></canvas></section>
<div class="tools"><fieldset class="angles"><legend>Angle</legend>${radio('side','back',t('Dos','Back'),firstSide==='back')}${radio('side','front',t('Face','Front'),firstSide==='front')}</fieldset>
<div class="actions"><button id="detail" hidden aria-pressed="false">${t('Détail','Detail')}</button></div></div>
<p role="status" id="status"></p><footer><div>${footer}</div><a href="${prefix}">${t('Toutes les variantes','All variants')} ↗</a></footer>
</main><script type="module">${js}</script></body></html>`;
      await writeFile(join(dir,slug+(fr?'':'-en')+'.html'),html);
    }
  }
  console.log('Hoodie studio:',payload.length,'pack bytes,',Buffer.byteLength(js),'JS bytes');
}
