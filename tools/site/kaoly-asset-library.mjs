import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {basename,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const dir=join(root,'designs');
const style=await readFile(join(dir,'designs.css'),'utf8');
const js=(await build({entryPoints:[join(dir,'library.js')],bundle:true,format:'esm',target:'es2022',minify:true,write:false})).outputFiles[0].text;
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const base='/merch/designs/';
const collections=[
  {page:'library',source:'shop/index.html',names:['Collection','Collection'],featured:[
    ['ladder/images/hoodie-front-chest-tonal.webp','Hoodie Studio','Studio hoodie'],
    ['ladder/images/hoodie-back-double-back-hood-full.webp','Hoodie Hack','Hack hoodie'],
    ['ladder/images/tee-front-tee-signature.webp','T-shirt Studio','Studio tee'],
    ['ladder/images/tee-back-tee-full.webp','Long Way Home','Long Way Home']
  ]},
  {page:'design-files',source:'designs/index.html',names:['Motifs et ressources','Designs and resources'],featured:[
    ['designs/long-way-front.webp','Long Way Home · devant','Long Way Home · front'],
    ['designs/long-way-back.webp','Long Way Home · dos','Long Way Home · back'],
    ['designs/ink-A.svg','Ink blur · A','Ink blur · A'],
    ['designs/ink-B.svg','Ink blur · B','Ink blur · B']
  ]}
];

// Read the exact pack declared by each built page, including its byte offsets.
async function readCollection(source){
  const html=await readFile(join(root,source),'utf8');
  const url=html.match(/<meta name="kaoly-pack" content="(\/merch\/immutable\/[\w.-]+\.bin)">/)?.[1];
  if(!url)throw new Error('Missing built asset pack for '+source);
  const bytes=await readFile(join(root,url.slice('/merch/'.length)));
  if(bytes.toString('ascii',0,4)!=='KAP1')throw new Error('Unexpected asset format');
  const payloadStart=8+bytes.readUInt32LE(4);
  const manifest=JSON.parse(bytes.toString('utf8',8,payloadStart));
  const files=new Map();
  for(const [key,[offset,size,type]] of Object.entries(manifest)){
    if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(size)||offset<0||size<0||payloadStart+offset+size>bytes.length)throw new Error('Invalid asset window '+key);
    const filename=basename(key);
    let href='/merch/'+key;
    if(!/^(?:designs|prints|ladder)\//.test(key)){
      // Some source paths are outside the public merch routes. Export identical
      // bytes for shareable downloads that also work without JavaScript.
      const content=bytes.subarray(payloadStart+offset,payloadStart+offset+size);
      const hash=createHash('sha256').update(content).digest('hex').slice(0,20);
      const folder=join(root,'immutable','files',hash);
      await mkdir(folder,{recursive:true});
      await writeFile(join(folder,filename),content);
      href='/merch/immutable/files/'+hash+'/'+encodeURIComponent(filename);
    }
    files.set(key,{key,filename,href,offset,size,type});
  }
  return {url,total:bytes.length,payloadStart,files};
}

for(const collection of collections){
  const {url,total,payloadStart,files}=await readCollection(collection.source);
  for(const en of [false,true]){
    const l=(fr,english)=>en?english:fr;
    const lang=l('fr','en'), suffix=en?'-en':'';
    const pageFor=(page,english=en)=>base+page+(english?'-en':'')+'.html';
    const home='/merch/shop/'+(en?'en.html':'');
    const designs=base+(en?'en.html':'');
    const number=n=>n.toLocaleString(lang);
    const unit=l('octets','bytes');
    const title=l('Bibliothèque','Asset library');
    const anchor=(file,inside)=>`<a data-file-key="${escape(file.key)}" href="${escape(file.href)}" download="${escape(file.filename)}">${inside}</a>`;
    const tabs=collections.map(c=>`<a href="${pageFor(c.page)}"${c===collection?' aria-current="page"':''}>${c.names[+en]}</a>`).join('');
    const cards=collection.featured.map(([key,fr,english])=>{
      const file=files.get(key);if(!file)throw new Error('Featured file missing: '+key);
      const caption=en?english:fr;
      return `<figure class="tile"><img width="520" height="520" data-merch-asset="${escape(key)}" alt="${escape(caption)}"><noscript><img width="520" height="520" src="${escape(file.href)}" alt="${escape(caption)}"></noscript><figcaption>${anchor(file,`<strong>${escape(caption)}</strong><small>${extname(key).slice(1).toUpperCase()} ↓</small>`)}</figcaption></figure>`;
    }).join('');
    const rows=[...files.values()].map(file=>`<li class="entry" data-key="${escape(file.key+' '+file.type)}">${anchor(file,escape(file.key))}<small>${number(file.size)} ${unit}</small><small class="range">[${number(file.offset)}, ${number(file.offset+file.size)})</small></li>`).join('');
    const summary=l('Index des fichiers','File index');
    const info=l('Les plages sont mesurées depuis le début des données, après l’index.','Byte ranges start at the beginning of the data, after the index.');
    const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ${collection.names[+en]} · Kaoly</title><link rel="canonical" href="https://kaoly.corvus.gent${pageFor(collection.page)}"><link rel="alternate" hreflang="${en?'fr':'en'}" href="${pageFor(collection.page,!en)}"><link rel="icon" href="data:,"><meta name="kaoly-pack" content="${url}"><style>${style}</style><noscript><style>[data-merch-asset]{display:none}</style></noscript></head><body><header><a class="brand" href="${home}" aria-label="Kaoly — ${l('Boutique','Shop')}">kaoly</a><nav><a href="${home}">${l('Boutique','Shop')}</a><a href="${designs}">Designs</a><a hreflang="${en?'fr':'en'}" href="${pageFor(collection.page,!en)}">${en?'FR':'EN'}</a></nav></header><main><div class="intro"><h1>${title}</h1><p>${l('Les fichiers utilisés sur la boutique et la page des motifs.','The files used in the shop and on the designs page.')}</p><nav class="library-tabs" aria-label="${l('Paquets','Packs')}">${tabs}</nav></div><div class="pack-head"><p>${files.size} ${l('fichiers','files')} · ${number(total)} ${unit}</p><a class="action" download href="${url}">↓ ${l('Télécharger le paquet','Download pack')} · BIN</a></div><div class="tiles collection">${cards}</div><details class="manifest"${files.size<=4?' open':''}><summary>${summary} (${files.size})</summary><p class="manifest-note">${info} KAP1 · ${l('début des données','data starts at')} ${number(payloadStart)}.</p><label class="search" hidden>${l('Rechercher','Search')}<input type="search" placeholder="${l('Nom ou format','Name or format')}"></label><ul class="files">${rows}</ul><p class="empty" role="status" hidden>${l('Aucun fichier trouvé.','No matching files.')}</p></details></main><footer><nav><a href="${designs}">${l('Fichiers des motifs','Design files')}</a><a href="${home}">${l('Retour à la boutique','Back to shop')} →</a></nav></footer><script type="module">${js}</script></body></html>`;
    await writeFile(join(dir,collection.page+suffix+'.html'),html);
  }
}
