import {assets} from './assets.js';
import {analyze,angle,slerp,scale,norm,distance,posterior} from './math.js';
import {createSpace,colors} from './space.js';
import {garmentSVG,contrast} from './shop/art.js';
import {prints} from './prints.js';
const $=id=>document.getElementById(id);
const library=await assets();
const data=await library.json('data.json'),result=analyze(data);
const designs=[...data.clusters,...data.merges],find=id=>designs.find(d=>d.id===id);
const pins=d=>d.pins.map(q=>'<a href="https://www.pinterest.com/search/pins/?q='+encodeURIComponent(q)+'">'+q+' ↗</a>').join(' · ');
const tee=(d,v,side,g,alpha)=>garmentSVG(d.id,data.palettes[d[v]],side,g,alpha);
function whiteBack(d,v,lazy=false){
  return '<img src="'+library.url('prints/'+prints[d.id][v])+'" alt="Back of '+d.name+', palette '+v+'" width="400" height="450" style="height:auto" decoding="async"'+(lazy?' loading="lazy"':'')+'>';
}
const well=(svg,name)=>'<figure class="well">'+svg+'<figcaption>'+name+'</figcaption></figure>';
const fmt=v=>v.toFixed(3);
function bars(el,rows){el.innerHTML=rows.map(([name,v,text])=>'<div class="bar"><span>'+name+'</span><i style="width:'+Math.min(100,v*100)+'%"></i><span>'+text+'</span></div>').join('')}
function controls(id,labels,current,change){
  $(id).replaceChildren(...labels.map((l,i)=>{const b=document.createElement('button');b.textContent=l;b.setAttribute('aria-pressed',i===current);b.onclick=()=>{controls(id,labels,i,change);change(i)};return b}));
}
let picks={};try{picks=JSON.parse(localStorage.getItem('kaoly-drop1-picks'))||{}}catch{}
let chosen,variant='A',garment='white-tee';
function preview(){
  const d=find(chosen.design);
  $('design').textContent=chosen.name;$('description').textContent=d.desc||d.name+' · '+data.supers[d.super];
  $('heroTees').innerHTML=['front','back'].map(s=>well(s==='back'&&garment==='white-tee'?whiteBack(d,variant):tee(d,variant,s,garment),s)).join('');
  $('pins').innerHTML=pins(d);$('vectorName').textContent=chosen.name;bars($('vector'),data.features.map((n,i)=>[n,chosen.f[i],chosen.f[i].toFixed(2)]));
  controls('palette',['A · #'+d.A,'B · #'+d.B],variant==='A'?0:1,i=>{variant=i?'B':'A';preview()});
}
const space=createSpace(document.querySelector('canvas'),data,result,n=>{chosen=n;variant=picks[n.design]||'A';$('node').value=n.id;preview()});
$('node').replaceChildren(...space.nodes.map(n=>new Option(n.name,n.id)));$('node').onchange=e=>space.pick(e.target.value);space.pick('drop');
controls('geometry',['Euclidean · K = 0','Sphere · K = +1','Poincaré · K = −1'],0,space.setGeometry);
controls('garment',['White tee','Black long sleeve'],0,i=>{garment=i?'black-ls':'white-tee';preview()});
$('trails').onclick=e=>{const b=e.target.getAttribute('aria-pressed')!=='true';e.target.setAttribute('aria-pressed',b);space.setTrails(b)};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');function updateMotion(){$('trails').disabled=reduce.matches;if(reduce.matches){space.setTrails(false);$('trails').setAttribute('aria-pressed','false')}}reduce.onchange=updateMotion;updateMotion();
$('legend').innerHTML=Object.entries({...data.supers,merge:'Merge'}).map(([k,n])=>'<span><i style="--color:'+colors[k]+'"></i>'+n+'</span>').join('');
$('count').textContent=result.points.length+' points';
const total=result.eigen.reduce((s,e)=>s+e.value,0);
result.eigen.forEach(({v,value},i)=>{const idx=v.map((_,j)=>j).sort((a,b)=>v[a]-v[b]);const el=document.createElement('div');bars(el,[['PC '+(i+1),value/total,(100*value/total).toFixed(1)+'%']]);el.append(data.features[idx[0]]+' → '+data.features[idx.at(-1)]);$('pca').append(el)});
const best=result.fits.reduce((a,b)=>a.s>b.s?a:b);
$('fits').innerHTML='<table><tr><th>k</th><th>Silhouette</th><th>J</th></tr>'+result.fits.map(f=>'<tr><td>'+f.k+(f===best?' ★':'')+'</td><td><meter min="-1" max="1" value="'+f.s+'"></meter> '+fmt(f.s)+'</td><td>'+f.J.toFixed(1)+'</td></tr>').join('')+'</table>';
$('agreement').textContent='Best silhouette at k = '+best.k+'. At k = 11, adjusted Rand index (ARI) against the hand labels is '+fmt(result.ari11)+'. Hand-label silhouette is '+fmt(result.hand)+'.';
let row=0;
function tree(n){
  const x=155+460*n.h/result.tree.h;
  if(!n.children){const y=14+row++*23,c=find(n.ids[0]);$('tree').insertAdjacentHTML('beforeend','<text x="0" y="'+(y+5)+'" fill="'+colors[c.super]+'">'+c.name+'</text>');return [x,y]}
  const [[ax,ay],[bx,by]]=n.children.map(tree);
  $('tree').insertAdjacentHTML('beforeend','<path d="M'+ax+' '+ay+' H'+x+' V'+by+' H'+bx+'" fill="none" stroke="#babcb5"/>');return [x,(ay+by)/2];
}
tree(result.tree);
$('groups').textContent='Cut at four · '+result.cut.map(g=>g.map(id=>find(id).name).join(' + ')).join(' / ')+'. ARI across the 11 cluster labels = '+fmt(result.wardARI)+'.';
$('distances').textContent='Soft ↔ Digital · '+space.distances.map((d,i)=>['Euclidean','Spherical (rad)','Hyperbolic'][i]+' '+fmt(d)).join(' · ');
function updateMix(){
  const a=space.nodes.find(n=>n.id==='soft').f,b=space.nodes.find(n=>n.id==='dig').f,t=+$('alpha').value;
  const mixed=scale(slerp(a,b,t),norm(a)*(1-t)+norm(b)*t);
  $('theta').textContent='α = '+t.toFixed(2)+' · θ = '+fmt(angle(a,b))+' rad';
  bars($('mixed'),data.features.map((n,i)=>[n,mixed[i],fmt(mixed[i])]));$('mixTee').innerHTML=tee(find('m1'),'A','back','white-tee',t);
}
$('alpha').oninput=updateMix;updateMix();
const ids=['na','ra','nb','rb'];
$('inputs').innerHTML=ids.map((k,i)=>'<label>'+['Views A','Reservations A','Views B','Reservations B'][i]+'<input type="number" min="0" step="1" id="'+k+'" value="0"></label>').join('');
function updateAB(){
  const nums=ids.map(id=>Number($(id).value));
  if(nums.some(v=>!Number.isSafeInteger(v)||v<0)||nums[1]>nums[0]||nums[3]>nums[2]){$('decision').textContent='Enter whole counts with reservations ≤ views.';$('density').replaceChildren();return}
  const {p,lo,hi,bins}=posterior(...nums),peak=Math.max(...bins.flat());
  $('decision').textContent='P(B > A) = '+(100*p).toFixed(1)+'%. 95% lift interval '+(lo*100).toFixed(1)+' to '+(hi*100).toFixed(1)+' pp. '+(p>=.95?'Ship B.':p<=.05?'Ship A.':'Collect more data.');
  $('density').innerHTML=bins.map((b,i)=>'<polyline points="'+b.map((v,j)=>[8+j*12.4,90-v/peak*80].join(',')).join(' ')+'" stroke="'+[colors.soft,colors.dig][i]+'" stroke-width="2" fill="none"/>').join('');
}
let edited=false;$('inputs').oninput=()=>{edited=true;$('source').textContent='Manual scenario';updateAB()};
$('source').textContent='Manual inputs · loading shop counts';updateAB();
fetch('/api/kaoly-merch?stats').then(r=>{if(!r.ok)throw Error();return r.json()}).then(s=>{if(edited)return;ids.forEach((id,i)=>$(id).value=[s.A.views,s.A.reservations,s.B.views,s.B.reservations][i]);$('source').textContent='Live shop counts · edit to model a scenario';updateAB()}).catch(()=>{if(!edited)$('source').textContent='Shop counts unavailable · enter a scenario'});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('prompt').value);$('copy').textContent='Copied'}catch{$('prompt').select()}};
const lin=c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function okl(h){const [r,g,b]=hx(h).map(lin);const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]}
const keys=Object.keys(data.palettes),bases=data.kaoly.map(okl);
$('colors').innerHTML=keys.map(k=>{
  const cs=data.palettes[k].swatches,delta=cs.reduce((s,c)=>s+Math.min(...bases.map(b=>distance(b,okl(c)))),0)*100/cs.length;
  const cell=(c,b)=>{const r=contrast(c,b);return '<td>'+r.toFixed(1)+' · '+(r>=4.5?'text OK':r>=3?'graphic only':'too weak')+'</td>'};
  return '<article><h3>#'+k+'</h3><p>ΔE '+delta.toFixed(2)+'</p><table><tr><th>Ink</th><th>White</th><th>#111</th></tr>'+cs.map(c=>'<tr><td><i class="chip" style="--color:'+c+'"></i>'+c+'</td>'+cell(c,'#ffffff')+cell(c,'#111111')+'</tr>').join('')+'</table></article>';
}).join('');
$('matrix').innerHTML='<table><tr><th>Style</th>'+keys.map(k=>'<th>#'+k+'</th>').join('')+'</tr>'+designs.map(d=>'<tr><td>'+d.name+'</td>'+keys.map(k=>'<td>'+(d.A===k?'A':d.B===k?'B':'·')+'</td>').join('')+'</tr>').join('')+'</table>';
function summary(){$('summary').textContent=designs.filter(d=>picks[d.id]).length+' / 15 picked · '+designs.filter(d=>picks[d.id]).map(d=>d.name+' '+picks[d.id]).join(' · ')}
for(const d of designs){
  const card=document.createElement('article');
  card.innerHTML='<h3>'+d.name+'</h3><div class="pair">'+['A','B'].map(v=>well(whiteBack(d,v,true),v+' · #'+d[v])).join('')+'</div><div class="controls"></div><p>'+pins(d)+'</p><a href="#space">Show in space ↑</a>';
  const buttons=['A','B'].map(v=>{const b=document.createElement('button');b.textContent='Pick '+v;b.setAttribute('aria-pressed',picks[d.id]===v);b.onclick=()=>{picks[d.id]=v;try{localStorage.setItem('kaoly-drop1-picks',JSON.stringify(picks))}catch{}buttons.forEach((x,i)=>x.setAttribute('aria-pressed',['A','B'][i]===v));summary()};return b});
  card.querySelector('.controls').append(...buttons);card.querySelector('a[href="#space"]').onclick=()=>space.pick(d.id);$('cards').append(card);
}
summary();
$('lineup').innerHTML=[['100 white tees','Participants · numbered 001–100','white-tee'],['20 black long sleeves','Organisers · sleeve print, crew issue only','black-ls']].map(([n,s,g])=>'<article>'+well(tee(find('drop'),'A','front',g),s)+'<h3>'+n+'</h3></article>').join('')+'<article><h3>Accessories</h3><p>150 sticker sheets · one for every participant.</p><p>50 pairs of one-size socks · December stripes and the Kaoly mark.</p><p>Cap under consideration · embroidered Hack Club patch.</p></article>';
$('stickers').innerHTML=['Kaoly pixel mark','Ink koala','Need money for tokens','Hack Club','1 bit at a time','Ça va, les tokens ?'].map((s,i)=>'<a class="well" href="stickers/'+(i+1)+'.svg"><img loading="lazy" alt="'+s+'" src="'+library.url('stickers/'+(i+1)+'.svg')+'">'+s+'</a>').join('');
// Keep in-page navigation on the currently loaded clean URL.
for(const anchor of document.querySelectorAll('a[href^="#"]'))anchor.href=location.pathname+location.search+anchor.hash;
