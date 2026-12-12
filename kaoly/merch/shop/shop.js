import {assets} from '../assets.js';
const library=await assets();

const $=id=>document.getElementById(id),config=await library.json('shop/config.json');
const api=new URL(config.apiBase,location.origin);
const form=$('reserve'),fields=form.elements;
const copy={
 en:{lead:'Small chest signature. Cobalt lettering across the back.',stockLabel:'Live inventory',stockInfo:'',formTitle:'Reserve your item',productLabel:'Item',sizeLabel:'Size',nameLabel:'Name',emailLabel:'Email',pickupLabel:'Delivery',gdpr:'We use these details to manage your reservation and arrange delivery.',privacy:'Privacy',submit:'Reserve',paris:'Pick up at the Paris hack',eu:'EU shipping',left:'left',offline:'Inventory unavailable. Try again shortly.',done:'Reservation confirmed',full:'Sold out',limit:'Too many attempts. Try again later.',failed:'Reservation could not be confirmed. Retry with the same details.',tee:'White tee · cobalt print',stickers:'Koala and ÇA VA · six die-cut stickers',socks:'Wada December stripes · one size',cap:'Embroidered patch · one size',choose:'Select'},
 fr:{lead:'Une signature sur la poitrine. Un lettrage bleu cobalt dans le dos.',stockLabel:'Stock en direct',stockInfo:'',formTitle:'Réserve ton article',productLabel:'Article',sizeLabel:'Taille',nameLabel:'Nom',emailLabel:'E-mail',pickupLabel:'Livraison',gdpr:'Ces informations servent à gérer ta réservation et la livraison.',privacy:'Confidentialité',submit:'Réserver',paris:'Retrait au hack à Paris',eu:'Livraison dans l’UE',left:'restants',offline:'Stock indisponible. Réessaie bientôt.',done:'Réservation confirmée',full:'Épuisé',limit:'Trop de tentatives. Réessaie plus tard.',failed:'Réservation non confirmée. Réessaie avec les mêmes informations.',tee:'T-shirt blanc · imprimé cobalt',stickers:'Koala et ÇA VA · six stickers découpés',socks:'Rayures Wada Décembre · taille unique',cap:'Écusson brodé · taille unique',choose:'Choisir'}
};
let lang='fr',stock=null,busy=false,eventApproved=false;
const products=config.products.filter(p=>config.flags[p.id]!==false);
const cookie=k=>document.cookie.split('; ').find(x=>x.startsWith(k+'='))?.slice(k.length+1);
const persist=(k,v)=>{document.cookie=k+'='+v+'; Max-Age=2592000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');return v};
const variant=/^[AB]$/.test(cookie('km_ab'))?cookie('km_ab'):persist('km_ab',crypto.getRandomValues(new Uint8Array(1))[0]<128?'A':'B');
const visitor=/^[a-f0-9-]{36}$/.test(cookie('km_vid'))?cookie('km_vid'):persist('km_vid',crypto.randomUUID());
const post=body=>fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,variant,visitor})});
for(const [k,v] of Object.entries(config.colors))document.documentElement.style.setProperty('--'+k,v);
$('logo').src=library.url('shop/'+config.logo);$('credit').textContent=config.credit;$('event').textContent=config.event;
function updateStock(){
 const product=products.find(p=>p.id===fields.product.value),left=stock?.[product.id];
 $('stock').textContent=(left==null?'—':String(left).padStart(3,'0'))+'/'+product.stock+' '+copy[lang].left;
 $('stockInfo').textContent=stock?'':copy[lang].offline;
 $('submit').disabled=busy||left==null||left<=0;
 $('submit').textContent=left===0?copy[lang].full:copy[lang].submit;
}
function selectProduct(){
 const product=products.find(p=>p.id===fields.product.value),previous=fields.size.value;
 fields.size.replaceChildren(...product.sizes.map(s=>new Option(s,s)));
 if(product.sizes.includes(previous))fields.size.value=previous;
 $('sizeField').hidden=!product.sizes.length;fields.size.disabled=!product.sizes.length;
 updateStock();
}
function renderEvent(){
   const edition=document.getElementById('editionLabel');
   document.getElementById('eventHoodie')?.remove();
   edition.hidden=!eventApproved;
   const card=document.createElement('article'),well=document.createElement('div'),image=new Image(),link=document.createElement('a');
   card.id='eventHoodie';well.className='well';image.src=library.url('shop/event-hoodie.webp');
   image.alt=lang==='fr'?'Le hoodie marine · Hack edition':'The navy hoodie · Hack edition';
   link.href='/merch/studio/hoodie-hack'+(lang==='fr'?'':'-en')+'.html';link.textContent=image.alt;
   well.append(image);card.append(well,link);$('hackProducts').append(card);
}
function render(){
 $('objectsLink').href='/merch/objets/'+(lang==='fr'?'':'en.html');
 $('objectsLink').textContent=lang==='fr'?'Objets à imprimer':'Printable objects';
 $('studioLink').href='/merch/studio/'+(lang==='fr'?'':'en.html');
 $('studioLink').textContent=lang==='fr'?'Atelier 3D':'3D studio';
 $('ladderLink').href=lang==='fr'?'/merch/ladder/':'/merch/ladder/en.html';
 $('ladderLink').textContent=lang==='fr'?'Variantes':'Variants';
 $('eventReview').href='/merch/ab/ab4'+(lang==='fr'?'':'-en')+'.html';
 $('eventReview').textContent=lang==='fr'?'Comparer les deux dos du sweat':'Compare the hoodie back prints';
 document.documentElement.lang=lang;
 const t=copy[lang],selected=fields.product.value,mode=fields.pickup.value;
 for(const id of ['lead','stockLabel','formTitle','productLabel','sizeLabel','nameLabel','emailLabel','pickupLabel','gdpr','privacy','submit'])$(id).textContent=t[id];
 $('privacy').href=config.privacyUrl;['en','fr'].forEach(l=>$(l).setAttribute('aria-pressed',l===lang));
 fields.product.replaceChildren(...products.map(p=>new Option(p.name[lang],p.id)));
 if(selected)fields.product.value=selected;
 fields.pickup.replaceChildren(new Option(t.paris,'paris'),new Option(t.eu,'eu'));if(mode)fields.pickup.value=mode;
 function card(p){
   const el=document.createElement('article'),well=document.createElement('div');well.className='well';
   if(p.id==='tee'){
     for(const side of ['back','front']){
       const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
       caption.textContent=side==='back'?(lang==='fr'?'Dos':'Back'):(lang==='fr'?'Devant':'Front');
       image.src=library.url('designs/long-way-'+side+'.webp');image.alt=p.name[lang]+' · '+caption.textContent;
       figure.className='tee-'+side;figure.append(image,caption);well.append(figure);
     }
   }
   else if(p.asset){const img=new Image();img.src=library.url('shop/'+p.asset);img.alt=p.name[lang];well.append(img)}
   const h=document.createElement('h3'),desc=document.createElement('p'),btn=document.createElement('button');h.textContent=p.name[lang];desc.textContent=t[p.id];btn.textContent=t.choose+' · '+p.name[lang];
   btn.onclick=()=>{fields.product.value=p.id;selectProduct();form.scrollIntoView();fields.product.focus()};
   el.append(well,h,desc,btn);return el;
 }
 const hoodie=document.createElement('article'),well=document.createElement('div'),image=new Image(),link=document.createElement('a');
 well.className='well';image.src=library.url('shop/hoodie.webp');image.alt=lang==='fr'?'Le hoodie marine · Studio':'The navy hoodie · Studio';
 well.append(image);link.href='/merch/studio/hoodie-studio'+(lang==='fr'?'':'-en')+'.html';link.textContent=image.alt;hoodie.append(well,link);
 $('products').replaceChildren(...products.filter(p=>p.id!=='stickers').map(card),hoodie);
 $('hackProducts').replaceChildren(...products.filter(p=>p.id==='stickers').map(card));
 renderEvent();selectProduct();
}
async function refresh(){try{const r=await fetch(api);if(!r.ok)throw Error();stock=(await r.json()).stock}catch{stock=null}updateStock()}
$('fr').disabled=false;$('en').disabled=false;
$('en').onclick=()=>{lang='en';render()};$('fr').onclick=()=>{lang='fr';render()};fields.product.onchange=selectProduct;
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;updateStock();
 try{const r=await post({event:'reserve',...Object.fromEntries(new FormData(form))}),data=await r.json();$('message').textContent=r.ok?copy[lang].done:copy[lang][r.status===409?'full':r.status===429?'limit':'failed'];if(r.ok)form.reset()}catch{$('message').textContent=copy[lang].failed}
 busy=false;selectProduct();await refresh();
};
async function edition(){
 try{const response=await fetch('/api/kaoly-ballot?test=ab4');if(!response.ok)return;
 const result=await response.json();eventApproved=result.winner==='B'&&result.awaiting.length===0;renderEvent();
 }catch{/* The paper comparison is always available. */}
}
render();edition();post({event:'view'}).catch(()=>{});await refresh();setInterval(()=>{if(!document.hidden)refresh()},30000);
