import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {variants,ladder,comparisons,findVariant,imageKey} from '../../kaoly/merch/mock/catalog.mjs';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const imgs='/merch/ladder/images/';
const local=path=>join(root,path.slice('/merch/'.length));
const shot=(v,side,small=false)=>imgs+imageKey(v,side)+(small?'-sm':'')+'.webp';
const review=id=>'/merch/review/'+id+'/';
const crop=new Map();
for(const v of variants) {
  let box;
  if(v.id.includes('neck'))box=[137,v.garment==='tee'?31:101,36,19];
  else if(['h1','h1-tonal'].includes(v.id))box=[158,115,46,26];
  else if(v.id==='h3')box=[129,111,52,21];
  if(box){
    const path=imgs+v.id+'-detail.webp';
    const [left,top,width,height]=box.map(n=>Math.round(n*1600/310));
    await sharp(local(shot(v,v.focus))).extract({left,top,width,height}).resize(440).webp({quality:90}).toFile(local(path));
    crop.set(v.id,path);
  }
}
for(const lang of ['fr','en']){
  const t=(fr,en)=>lang==='fr'?fr:en, langFile=t('index.html','en.html');
  const pageLink=url=>url+t('','en.html');
  const testFile=(test,l)=>test.id==='ab1'?(l==='fr'?'':'en.html'):test.id+(l==='fr'?'':'-en')+'.html';
  function shell(title,alternate,body){
    return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · Kaoly</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/merch/ladder/style.css"><header><a class="brand" href="'+pageLink('/merch/ladder/')+'">kaoly</a><nav><a href="'+pageLink('/merch/ladder/')+'">'+t('Variantes','Variants')+'</a><a href="'+pageLink('/merch/ab/')+'">'+t('Voter','Vote')+'</a><a href="/merch/studio/'+t('','en.html')+'">'+t('Atelier 3D','3D studio')+'</a><a href="/merch/shop/">'+t('Boutique','Shop')+'</a><a href="/merch/designs/">Designs</a></nav><a class="language" hreflang="'+t('en','fr')+'" href="'+alternate+'">'+t('English','Français')+'</a></header><main>'+body+'</main></html>';
  }
  async function save(dir,file,content){await mkdir(local(dir),{recursive:true});await writeFile(join(local(dir),file),content)}
  const other=t('en.html','index.html');
  const img=(url,alt,attrs='')=>'<img src="'+url+'" alt="'+alt+'" '+attrs+'>';
  const face=side=>side==='front'?t('Devant','Front'):t('Dos','Back');
  const garment=v=>v.garment==='tee'?'T-shirt':t('Sweat à capuche','Hoodie');
  const card=v=>'<a href="'+pageLink(review(v.id))+'">'+img(shot(v,v.focus,true),v[lang],'width="450" height="450" loading="lazy"')+'<strong>'+v.id.toUpperCase()+'</strong><span>'+v[lang]+'</span></a>';
  const grid=ids=>'<div class="grid">'+ids.map(id=>card(findVariant(id))).join('')+'</div>';
  let body='<h1>'+t('Les variantes','The variants')+'</h1><p>'+t('Du vêtement vierge au dos imprimé. Chaque étape change un seul détail.','From blank cloth to a full back print. Each step changes one detail.')+'</p><div class="actions"><a href="'+pageLink('/merch/ab/')+'">'+t('Comparer et voter','Compare and vote')+'</a><a href="/merch/ladder/contact.webp">'+t('Planche complète','Contact sheet')+'</a></div>';
  for(const ids of ladder)body+='<h2>'+garment(findVariant(ids[0]))+'</h2>'+grid(ids);
  body+='<h2>'+t('Variantes de comparaison','Comparison variants')+'</h2>'+grid(variants.map(v=>v.id).filter(id=>!ladder.flat().includes(id)));
  await save('/merch/ladder/',langFile,shell(t('Les variantes','The variants'),'/merch/ladder/'+other,body));
  for(const v of variants){
    const title=v.id.toUpperCase()+' · '+v[lang];
    const pdf=v.id+'-'+lang+'.pdf';
    let html='<h1>'+v[lang]+'</h1><p>'+v.id.toUpperCase()+' · '+garment(v)+'</p><div class="pair review-grid">';
    for(const side of ['front','back'])html+='<figure>'+img(shot(v,side),garment(v)+' · '+face(side),'width="1600" height="1600"')+'<figcaption>'+face(side)+'</figcaption></figure>';
    html+='</div>';
    if(crop.has(v.id))html+='<figure>'+img(crop.get(v.id),v[lang],'class="zoom"')+'</figure>';
    html+='<div class="actions"><a href="/merch/studio/'+v.id+t('','-en')+'.html">'+t('Voir en 3D','View in 3D')+'</a><a download href="'+review(v.id)+pdf+'">PDF · A4</a>'+['front','back'].map(side=>'<a download href="'+shot(v,side)+'">'+face(side)+' · WebP</a>').join('')+'</div>';
    const tests=comparisons.filter(c=>[...c.a,...c.b].includes(v.id));
    if(tests.length)html+='<p class="screen">'+t('Comparer','Compare')+' · '+tests.map(c=>'<a href="/merch/ab/'+testFile(c,lang)+'">'+c.id.toUpperCase()+'</a>').join(' · ')+'</p>';
    html+='<footer class="print">'+t('Étude de placement · maquette numérique','Placement study · digital mock-up')+'</footer>';
    await save(review(v.id),langFile,shell(title,review(v.id)+other,html));
  }
  for(const c of comparisons){
    const name=c.id.toUpperCase(),current=testFile(c,lang)||'index.html';
    const testNav=comparisons.map(item=>'<a '+(item===c?'aria-current="page"':'')+' href="/merch/ab/'+testFile(item,lang)+'">'+item.id.toUpperCase()+'</a>').join('');
    let html='<div id="tests">'+testNav+'</div><h1>'+c[lang]+'</h1><p>'+name+(c.id==='ab4'?' · '+t('Le grand dos est candidat à l’unique pièce événement.','The full back is the candidate for the single event garment.'):'')+'</p><div class="pair">';
    for(const [choice,ids] of [['A',c.a],['B',c.b]]){
      html+='<div><h2>'+choice+'</h2>';
      for(const id of ids){
        const v=findVariant(id);
        html+='<figure><a href="'+pageLink(review(id))+'">'+img(shot(v,c.side,true),garment(v)+' · '+face(c.side),'width="450" height="450"')+'</a>';
        if(c.id.startsWith('ab8')||c.id==='ab1') html+=img(crop.get(id),v[lang],'class="zoom"');
        html+='<figcaption class="side">'+id.toUpperCase()+' · '+v[lang]+'</figcaption></figure>';
      }
      html+='</div>';
    }
    const pdf=c.id+'-'+lang+'.pdf';
    html+='</div><div class="voting" data-test="'+c.id+'"><label>'+t('Je vote comme','Voting as')+' <select id="role"><option value="">'+t('Choisir','Choose')+'</option><option>Tom</option><option>Gabe</option><option value="team">'+t('Équipe','Team')+'</option><option value="guest">'+t('Invité','Guest')+'</option></select></label><div class="actions"><button data-vote="A">← A</button><button data-vote="B">B →</button><button data-vote="N">↓ '+t('Indécis','Can’t tell')+'</button></div><output id="message" aria-live="polite"></output><p id="tally"></p><p id="decision"></p></div><div class="actions"><a href="/merch/ab/'+pdf+'" download>PDF · A4</a></div><p class="print">□ A　　 □ B　　 □ '+t('Indécis','Can’t tell')+'　　 '+t('Nom','Name')+' ___________________</p><noscript>'+t('Pour voter sur papier, téléchargez le PDF.','Download the PDF to vote on paper.')+'</noscript>';
    await save('/merch/ab/',current,shell(name,'/merch/ab/'+testFile(c,t('en','fr')),html+'<script type="module" src="/merch/ab/vote.js"></script>'));
  }
}
const cols=4,w=380,h=227,rows=Math.ceil(variants.length/cols);
const tiles=[];
for(const [i,v] of variants.entries()){
  const x=i%cols*w,y=Math.floor(i/cols)*h;
  for(const [j,side] of ['front','back'].entries()){
    const input=await sharp(local(shot(v,side,true))).resize(185).toBuffer();
    tiles.push({input,left:x+j*187,top:y});
  }
  const label='<svg width="378" height="36"><text x="4" y="23" font-size="15" font-family="Arial">'+v.id.toUpperCase()+' · '+v.fr+'</text></svg>';
  tiles.push({input:Buffer.from(label),left:x,top:y+185});
}
await sharp({create:{width:w*cols,height:h*rows,channels:3,background:'#f8f7f3'}}).composite(tiles).webp({quality:88}).toFile(join(root,'ladder/contact.webp'));
