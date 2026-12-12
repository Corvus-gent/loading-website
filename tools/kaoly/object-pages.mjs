import {writeFile} from 'node:fs/promises';
const dir = new URL('../../kaoly/merch/objets/', import.meta.url);

const objects=[
  {id:'ovale',title:['Vide-poche Ovale','Oval valet tray'],size:'98 × 64 × 13 mm',
    detail:['Un bord abaissé pour faire glisser les clés ou une bague au creux de la main.',
      'A low lip lets you slide keys or a ring into your hand.'],alt:['Coupelle ovale marine vue de trois quarts.','Navy oval tray seen at an angle.']},
  {id:'double-trait',title:['Porte-clés Double Trait','Twin-stripe key tag'],size:'44 × 24 × 4,2 mm',
    detail:['Deux traits en relief reprennent les manches du hoodie Hack. Œillet de 5,2 mm pour un anneau.',
      'Two raised stripes echo the Hack hoodie sleeves. A 5.2 mm eyelet takes a split ring.'],alt:['Porte-clés ocre percé, avec deux traits parallèles en relief.','Ochre key tag with an eyelet and two raised stripes.']}
];
const css=`
:root{color:#1b2230;background:#f6f4ee;font:16px/1.45 "Helvetica Neue",Arial,sans-serif}
*{box-sizing:border-box}body,h1,h2,p,figure,dl,dd{margin:0}header,main{max-width:1300px;margin:auto;padding-inline:clamp(16px,5vw,72px)}
header{border-bottom:1px solid #c9c7c0;display:flex;justify-content:space-between;align-items:center;padding-block:16px}
nav,.files{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.brand{font-weight:750;font-size:1.75rem;line-height:1;letter-spacing:-.08em;text-decoration:none}
a{color:inherit;text-underline-offset:.2em}a:focus-visible{outline:3px solid #405baa;outline-offset:4px}nav{font-size:.875rem}
.intro{display:flex;align-items:end;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:clamp(26px,5vw,64px) 0 20px}
h1{font-size:clamp(2.6rem,6vw,5.5rem);line-height:1;font-weight:500;letter-spacing:-.07em}h1 em{font-family:Georgia,serif;font-weight:400}
.status{font-size:.91rem;display:flex;gap:9px;align-items:center}.status::before{content:'';width:.55rem;height:.55rem;background:#ab7013;border-radius:100%}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(18px,3vw,40px)}img{display:block;width:100%;height:auto;border-radius:5px}
h2{font-size:clamp(1.5rem,3vw,2.4rem);line-height:1.1;letter-spacing:-.045em;font-weight:500;margin:14px 0 6px}
.measure{font-variant-numeric:tabular-nums;color:#4b505b;font-size:.88rem}.description{max-width:45ch;margin:9px 0 15px}
.files a{display:inline-flex;align-items:center;min-height:44px;padding:8px 18px;border:1px solid #87909a;border-radius:2rem;font-size:.9rem;text-decoration:none}
.files a:first-child{background:#1b2230;color:white;border-color:#1b2230}.files a:hover{text-decoration:underline}
.note{margin:32px 0;padding:16px 0 24px;border-top:1px solid #c9c7c0;font-size:.9rem;color:#484c56}
@media(max-width:640px){.grid{grid-template-columns:1fr;gap:32px}.intro{display:grid}nav{gap:10px}}
`;
for(const i of [0,1]){
 const fr=i===0, t=(a,b)=>fr?a:b;
 const status=t('En liste d’attente pour l’impression 3D','On the 3D print waitlist');
 const cards=objects.map(o=>`<article><img src="${o.id}.webp" width="800" height="600" alt="${o.alt[i]}"><h2>${o.title[i]}</h2><p class="measure">${fr?o.size:o.size.replace(',','.')}</p><p class="description">${o.detail[i]}</p><div class="files">${['3mf','stl'].map(ext=>`<a href="${o.id}.${ext}" download aria-label="${o.title[i]}, ${ext.toUpperCase()}">${t('Télécharger','Download')} ${ext.toUpperCase()} ↓</a>`).join('')}</div></article>`).join('');
 const title=t('Objets à imprimer','Printable objects');
 await writeFile(new URL(fr?'index.html':'en.html',dir),`<!doctype html><html lang="${t('fr','en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f4ee"><link rel="icon" href="data:,"><title>${title} · Kaoly</title><style>${css}</style></head>
<body><header><a class="brand" href="/merch/shop/">kaoly</a><nav><a href="/merch/studio/${fr?'':'en.html'}">Hoodies</a><a href="/merch/shop/">${t('Boutique','Shop')}</a><a lang="${t('en','fr')}" href="${fr?'en.html':'index.html'}">${t('English','Français')}</a></nav></header>
<main><div class="intro"><h1>${t('Objets <em>à imprimer.</em>','Printable <em>objects.</em>')}</h1><p class="status">${status}</p></div><div class="grid">${cards}</div>
<p class="note">${t('Premier essai conseillé en PLA, fond plat sur le plateau, couches de 0,2 mm. Géométrie vérifiée. Le premier tirage physique reste à valider.','Suggested first print in PLA, flat side down, with 0.2 mm layers. Geometry checked. The first physical print still needs testing.')}</p></main></body></html>`);
}
