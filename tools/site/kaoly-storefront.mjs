import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {build} from 'esbuild';

const source=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const root=process.argv[2]||source;
const shop=join(root,'shop');
const unpacked=process.argv.includes('--unpacked');
const css=await readFile(join(source,'shop/storefront.css'),'utf8');
const config=JSON.parse(await readFile(join(source,'shop/config.json'),'utf8'));
const js=(await build({entryPoints:[join(source,'shop/storefront.js')],bundle:true,format:'esm',target:'es2022',minify:true,write:false})).outputFiles[0].text;
const items=[
  {id:'hoodie-hack',fr:'Le Hoodie Hack',en:'The Hack Hoodie',edition:'Hack edition',colour:['Marine / jaune','Navy / yellow'],story:['Deux lignes jaunes le long des manches. « Need money for tokens » au dos.','Two yellow lines down the sleeves. “Need money for tokens” across the back.'],front:'hoodie-front-double-front-chest-yellow',back:'hoodie-back-double-back-hood-full',cover:'back'},
  {id:'tee',slug:'long-way-home',fr:'Long Way Home',en:'Long Way Home',edition:'Studio',colour:['T-shirt écru / cobalt','Ecru tee / cobalt'],story:['Une signature cobalt sur la poitrine. Au dos, trois mots sur deux lignes.','A small cobalt signature on the chest. Three words across two lines on the back.'],front:'tee-front-tee-signature',back:'tee-back-tee-full',cover:'back'},
  {id:'hoodie-studio',fr:'Le Hoodie Studio',en:'The Studio Hoodie',edition:'Studio',colour:['Marine / ton sur ton','Navy / tonal'],story:['Un ovale marine sur la poitrine. Manches et dos unis.','A tonal navy oval on the chest. Plain sleeves and back.'],front:'hoodie-front-chest-tonal',back:'hoodie-back',cover:'front'},
  {id:'tee-studio',fr:'Le T-shirt Studio',en:'The Studio Tee',edition:'Studio',colour:['Écru / cobalt','Ecru / cobalt'],story:['Un signe cobalt sur la poitrine et un dos entièrement uni.','A single cobalt signature on the chest and a plain back.'],front:'tee-front-tee-signature',back:'tee-back',cover:'front'},
  {id:'socks',fr:'Chaussettes Décembre',en:'December socks',edition:'Studio',colour:['Taille unique','One size'],story:['Les rayures Décembre, en taille unique.','December stripes, in one size.'],single:'shop/socks.svg'},
  {id:'stickers',fr:'Planche de stickers',en:'Sticker sheet',edition:'Hack edition',colour:['Six motifs','Six designs'],story:['Six stickers découpés, dont le koala et « Ça va ».','Six die-cut stickers, including the koala and “Ça va”.'],single:'shop/sheet.svg'}
].map(p=>({...p,slug:p.slug||p.id,sizes:config.products.find(x=>x.id===p.id).sizes}));
const asset=(p,side)=>p.single||'ladder/images/'+p[side]+'.webp';
const packs=new Map(),meshes=new Map();
if(!unpacked) {
  const dir=join(root,'studio/immutable');
  const name=(await readdir(dir)).find(file=>/^studio\.[0-9a-f]+\.bin$/.test(file));
  const binary=await readFile(join(dir,name)), offset=8+binary.readUInt32LE(4);
  const manifest=JSON.parse(binary.toString('utf8',8,offset));
  for (const kind of ['hoodie','tee']){
    const key=kind+'.mesh',[start,size]=manifest[key];
    meshes.set(key,binary.subarray(offset+start,offset+start+size));
  }
}
async function pack(keys){
  const unique=[...new Set(keys)].sort();
  const id=unique.join('|');
  if(packs.has(id))return packs.get(id);
  const chunks=[],entries={};let offset=0;
  for(const key of unique){
    const bytes=meshes.get(key)??await readFile(join(root,key));
    entries[key]=[offset,bytes.length,meshes.has(key)?'application/octet-stream':key.endsWith('.svg')?'image/svg+xml':'image/webp'];
    chunks.push(bytes);offset+=bytes.length;
  }
  const index=Buffer.from(JSON.stringify(entries)),header=Buffer.from('KAP1....');
  header.writeUInt32LE(index.length,4);
  const block=Buffer.concat([header,index,...chunks]);
  const name='shop-'+createHash('sha256').update(block).digest('hex').slice(0,16)+'.bin';
  await mkdir(join(root,'immutable'),{recursive:true});await writeFile(join(root,'immutable',name),block);
  const path='/merch/immutable/'+name;packs.set(id,path);return path;
}
const img=(key,alt)=>unpacked
  ? `<img width="720" height="720" src="/merch/${key}" alt="${alt}">`
  : `<img width="720" height="720" data-merch-asset="${key}" alt="${alt}"><noscript><img width="720" height="720" src="/merch/${key}" alt="${alt}"></noscript>`;
const languages=['fr','en'];
for(const lang of languages){
  const en=lang==='en',l=(fr,english)=>en?english:fr;
  const shopUrl='/merch/shop/',home=shopUrl+(en?'en.html':'');
  const link=(p,english=en)=>shopUrl+p.slug+(english?'-en':'')+'.html';
  const design='/merch/designs/'+(en?'en.html':'');
  const page=async (filename,title,alternate,body,keys=[])=>{
    const packed=!unpacked&&keys.length?await pack(keys):'';
    const styles=unpacked?'<link rel="stylesheet" href="/merch/shop/storefront.css">':`<style>${css}</style>`;
    const script=unpacked?'<script type="module" src="/merch/shop/storefront.js"></script>':`<script type="module">${js}</script>`;
    const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Kaoly</title><link rel="icon" href="data:,"><link rel="alternate" hreflang="${en?'fr':'en'}" href="${alternate}"><link rel="canonical" href="https://kaoly.corvus.gent/merch${filename==='index.html'?'':'/shop/'+filename}">${packed?`<meta name="kaoly-pack" content="${packed}"><link rel="preload" as="fetch" crossorigin href="${packed}">`:''}${styles}<noscript><style>img[data-merch-asset]{display:none}</style></noscript></head><body><header><a class="logo" href="${home}" aria-label="Kaoly — ${l('Boutique','Shop')}">kaoly</a><nav class="toplinks"><a href="${home}">${l('Boutique','Shop')}</a><a href="${design}">Designs</a><a href="${alternate}" lang="${en?'fr':'en'}" hreflang="${en?'fr':'en'}" aria-label="${en?'Français':'English'}">${en?'FR':'EN'}</a></nav></header>${body}<footer><nav><a href="${home}">${l('La collection','Collection')}</a><a href="${design}">${l('Fichiers des designs','Design files')}</a><a href="${config.privacyUrl}">${l('Confidentialité','Privacy')}</a></nav></footer>${keys.length?script:''}</body></html>`;
    await writeFile(join(shop,filename),html);
  };
  const garments=items.filter(p=>!p.single);
  const cards=garments.map(p=>`<a class="card" href="${link(p)}"><div class="photo">${img(asset(p,p.cover),p[lang]+' · '+p.colour[+en])}</div><div class="info"><div><h3>${p[lang]}</h3><small>${p.edition} · ${p.colour[+en]}</small></div><span class="arrow" aria-hidden="true">↗</span></div></a>`).join('');
  const extras=items.filter(p=>p.single).map(p=>`<a href="${link(p)}">${p[lang]}</a>`).join('');
  await page(en?'en.html':'index.html',l('La collection','Collection'),shopUrl+(en?'':'en.html'),`<main><div class="intro"><h1>${l('La collection','The collection')}</h1></div><section class="cards" aria-label="${l('Sweats et t-shirts','Hoodies and tees')}">${cards}</section><section class="accessories"><h2>${l('Accessoires','Accessories')}</h2><div class="extras">${extras}</div></section></main>`,garments.map(p=>asset(p,p.cover)));
  for(const p of items){
    const keys=p.single?[p.single]:[asset(p,'front'),asset(p,'back')];
    const kind=p.id.startsWith('hoodie')?'hoodie':'tee';
    const viewer=p.single?'':`data-kind="${kind}"${p.id==='hoodie-studio'?' data-scroll-reveal':''} data-front="${keys[0]}" data-back="${keys[1]}"`;
    if(!p.single)keys.push(kind+'.mesh');
    const sides=[l('Devant','Front'),l('Dos','Back')];
    const gallery=p.single?`<div class="photo single">${img(p.single,p[lang])}</div>`:`<input type="radio" id="front" name="side" ${p.cover==='front'?'checked':''}><input type="radio" id="back" name="side" ${p.cover==='back'?'checked':''}><div class="photo front">${img(keys[0],p[lang]+' · '+sides[0])}</div><div class="photo rear">${img(keys[1],p[lang]+' · '+sides[1])}</div><div class="views"><label for="front">${sides[0]}</label><label for="back">${sides[1]}</label></div>`;
    const sizes=p.sizes.length?`<fieldset><legend>${l('Ta taille','Your size')}</legend><div class="sizes">${p.sizes.map(size=>`<input id="size-${size}" name="size" type="radio" required value="${size}"><label class="choice" for="size-${size}">${size}</label>`).join('')}</div></fieldset>`:'';
    const form=`<form data-reservation method="post" action="${config.apiBase}"><input type="hidden" name="product" value="${p.id}"><input type="hidden" name="language" value="${lang}">${sizes}<div class="fields"><label>${l('Prénom','First name')}<input name="name" autocomplete="given-name" maxlength="100" required></label><label>E-mail<input name="email" type="email" autocomplete="email" maxlength="254" required></label><label class="wide">${l('Remise','Delivery')}<select name="pickup" required><option value="" selected disabled>${l('Choisir une option','Choose an option')}</option><option value="paris">${l('Retrait à Paris','Paris pickup')}</option><option value="eu">${l('Envoi dans l’UE','EU delivery')}</option></select></label></div><label class="consent"><input type="checkbox" name="consent" value="yes" required><span>${l('Kaoly peut me contacter au sujet de cette demande.','Kaoly may contact me about this request.')}</span></label><p class="note">${l('Sans paiement. Le prix et la disponibilité seront confirmés avant commande.','No payment now. Price and availability will be confirmed before ordering.')}</p><button class="cta" type="submit">${l('Demander une réservation','Request a reservation')} <span aria-hidden="true">→</span></button><div class="feedback" aria-live="polite" role="status"></div></form>`;
    await page(p.slug+(en?'-en':'')+'.html',p[lang],link(p,!en),`<main><a class="back" href="${home}">← ${l('La collection','Collection')}</a><div class="detail"><div class="gallery" ${viewer} role="group" aria-label="${l('Vues de la pièce','Product views')}">${gallery}${p.single?'':'<canvas aria-hidden="true"></canvas>'}</div><section><p class="caption">${p.edition} · ${p.colour[+en]}</p><h1>${p[lang]}</h1><p class="desc">${p.story[+en]}</p>${form}</section></div></main>`,keys);
  }
  const confirmed=en?'received-en.html':'recu.html';
  await page(confirmed,l('Demande reçue','Request received'),shopUrl+(en?'recu.html':'received-en.html'),`<main class="received"><h1>${l('Demande reçue.','Request received.')}</h1><p>${l('Ta demande est enregistrée. Kaoly te contactera par e-mail pour confirmer le prix et la disponibilité.','Your request is saved. Kaoly will contact you by email to confirm the price and availability.')}</p><a class="cta" href="${home}">${l('Retour à la collection','Back to the collection')} →</a></main>`);
}
