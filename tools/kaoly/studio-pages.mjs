import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {fittingRoom} from './fitting-room.mjs';
import {packStudio} from './studio-pack.mjs';
import {variants,imageKey} from '../../kaoly/merch/mock/catalog.mjs';
const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url)),dir=join(root,'studio');
const filename=await packStudio();
const pack='/merch/studio/immutable/'+filename;
const js=(await build({entryPoints:[join(dir,'studio.js')],bundle:true,format:'esm',target:'es2022',minify:true,write:false})).outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
if(Buffer.byteLength(js)>15000)throw Error('Studio JS over 15 KB');
const css=await readFile(join(dir,'studio.css'),'utf8');
for(const v of variants)for(const fr of [true,false]){
 const t=(a,b)=>fr?a:b,lang=t('fr','en');
 const route=(id,f)=>'/merch/studio/'+id+(f?'':'-en')+'.html';
 const short=async side=>'data:image/webp;base64,'+(await readFile(join(root,'ladder/images',imageKey(v,side)+'-sm.webp'))).toString('base64');
 const title=t('Atelier 3D','3D studio'),review='/merch/review/'+v.id+'/';
 const opts=variants.map(o=>'<option value="'+o.id+'" '+(o===v?'selected':'')+'>'+o.id.toUpperCase()+' · '+o[lang]+'</option>').join('');
 const links=variants.map(o=>'<a href="'+route(o.id,fr)+'">'+o.id.toUpperCase()+'</a>').join(' ');
 const html='<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="kaoly-pack" content="'+pack+'"><link rel="icon" href="data:,"><title>'+title+' · '+v.id.toUpperCase()+' · KAOLY</title><style>'+css+'</style></head><body data-initial="'+v.id+'"><header><a class="brand" href="/merch/ladder/'+t('','en.html')+'">kaoly</a><nav><a href="/merch/shop/">'+t('Boutique','Shop')+'</a><a href="/merch/ladder/'+t('','en.html')+'">'+t('Variantes','Variants')+'</a><a id="language" hreflang="'+t('en','fr')+'" href="'+route(v.id,!fr)+'">'+t('English','Français')+'</a></nav></header><main><div class="layout"><div><div class="stage" id="stage"><div class="stage-label"><strong id="code">'+v.id.toUpperCase()+'</strong><span id="name">'+v[lang]+'</span></div><div id="fallback" class="fallback"><figure><img width="450" height="450" src="'+await short('front')+'" alt="'+t('Vue de face','Front view')+'"><figcaption>'+t('Devant','Front')+'</figcaption></figure><figure><img width="450" height="450" src="'+await short('back')+'" alt="'+t('Vue de dos','Back view')+'"><figcaption>'+t('Dos','Back')+'</figcaption></figure></div><canvas id="viewport" hidden tabindex="0" aria-label="'+t('Vue en trois dimensions. Faites tourner la pièce avec les flèches.','Three-dimensional view. Use arrow keys to rotate the garment.')+'"></canvas></div><p id="help" class="hint" hidden>'+t('Faites glisser pour tourner la pièce.','Drag to rotate the garment.')+'</p><p id="status" role="status"></p></div><section><h1>'+title+'</h1><label>'+t('Pièce','Garment')+'<select id="variant">'+opts+'</select></label><div id="controls" class="controls" hidden><h2>'+t('Point de vue','View')+'</h2><nav id="angles"><button data-yaw="0">'+t('Face','Front')+'</button><button data-yaw="1.5708">'+t('Profil','Side')+'</button><button data-yaw="3.14159">'+t('Dos','Back')+'</button></nav><label class="field">Zoom<input id="zoom" type="range" min="75" max="170" value="100"></label><label class="field">'+t('Éclairage','Light angle')+'<input id="light" type="range" min="-180" max="180" value="-33"></label><div class="toggles"><button id="soft" aria-pressed="true">'+t('Lumière douce','Soft light')+'</button><button id="wire" aria-pressed="false">'+t('Maillage','Wireframe')+'</button><button id="spin" aria-pressed="false">'+t('Rotation auto','Auto rotate')+'</button></div></div><footer><a id="review" href="'+review+t('','en.html')+'">'+t('Fiche de la pièce','Review sheet')+'</a><a id="pdf" href="'+review+v.id+'-'+lang+'.pdf">PDF · A4</a></footer><noscript><div class="noscript">'+links+'</div></noscript></section></div></main><script type="module">'+js+'</script></body></html>';
 await writeFile(join(dir,v.id+(fr?'':'-en')+'.html'),html);

}
await fittingRoom(root, filename);
console.log('40 variant pages; '+Buffer.byteLength(js)+' bytes of JS per route');
