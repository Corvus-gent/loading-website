import './logo-week.js';
import '../inspiration.js?v=20261120';
import '../i18n/bar.js';
import {translatePageText} from '../i18n/page-copy.js';
import './compound-links.js?v=20261111layers1';
import {loadRoutes,freshPublicEntries} from './discovery.js?v=20261111layers1';
let ROUTES=[];loadRoutes().then(rows=>{ROUTES=rows;if(dialog.open)results();});window.addEventListener('corvus-directory-ready',e=>{ROUTES=e.detail;if(dialog.open)results();});
import {readPreference,savePreference} from '../storage.js';
import './accessibility.js?v=20261112a11y1';
const dialog=document.createElement('dialog');dialog.className='site-search';dialog.setAttribute('aria-label','Jump to a page');dialog.innerHTML='<header><input type="search" placeholder="where do you want to go?" aria-label="Find a page"><button type="button" aria-label="Close search">esc</button></header><ul class="site-search-results"></ul><div class="site-search-foot">/ to open · esc to leave · enter to go</div>';document.body.append(dialog);
const input=dialog.querySelector('input'),list=dialog.querySelector('ul');
function results(){const q=input.value.trim().toLowerCase();list.replaceChildren(...ROUTES.filter(r=>r.public!==false&&(!q||[r.title,r.description,r.path,translatePageText(r.title),translatePageText(r.description)].join(' ').toLowerCase().includes(q))).map(r=>{const li=document.createElement('li'),a=document.createElement('a'),small=document.createElement('small');a.href=location.hostname==='stats.corvus.gent'&&r.path.startsWith('/')?'https://corvus.gent'+r.path:r.path;a.append(document.createTextNode(r.title));small.textContent=r.section;a.append(small);li.append(a);return li;}));}
let refreshedAt=0;function open(){if(dialog.open)return;dialog.showModal();input.value='';results();input.focus();if(Date.now()-refreshedAt>60000){refreshedAt=Date.now();freshPublicEntries(ROUTES,true).then(rows=>{ROUTES=rows;if(dialog.open)results();});}}
document.querySelectorAll('[data-site-search]').forEach(b=>b.onclick=open);input.oninput=results;dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const a=list.querySelector('a');if(a)location.assign(a.href);}if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('a')?.focus();}});
document.addEventListener('keydown',e=>{if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,[contenteditable=true]')||document.querySelector('dialog[open]'))return;e.preventDefault();e.stopImmediatePropagation();open();},true);
const base=location.hostname==='stats.corvus.gent'?'https://corvus.gent':'';
if(base)for(const a of document.querySelectorAll('[data-site-shell] a'))if(a.getAttribute('href')?.startsWith('/'))a.href=base+a.getAttribute('href');
function recordSecret(){const saved=readPreference('corvus-secrets',[]),found=Array.isArray(saved)?saved:[];if(!found.includes('cardneto'))savePreference('corvus-secrets',[...found,'cardneto']);window.dispatchEvent(new CustomEvent('corvus-secret-found',{detail:{id:'cardneto'}}));}
for(const button of document.querySelectorAll('[data-cardneto-egg]'))button.addEventListener('click',async()=>{
 recordSecret();let card=document.getElementById('cardneto-card');if(!card){card=document.createElement('dialog');card.id='cardneto-card';card.className='cardneto-dialog';card.innerHTML='<button class="close" aria-label="Close card">×</button><p class="site-eyebrow">secret found / friends of the legion</p><h2>Dorian Lesnic</h2><p>300 events. One app he kept missing.</p><div class="site-actions"><a class="site-button" href="/go/cardneto-demo" target="_blank" rel="noopener noreferrer">Book a demo ↗</a><a class="site-button secondary" href="/go/cardneto-li" target="_blank" rel="noopener noreferrer">Meet Dorian ↗</a><a class="site-button secondary" href="/go/cardneto-app" target="_blank" rel="noopener noreferrer">Get the app ↗</a></div><p class="site-fine">Cardneto · better conversations at events.</p>';document.body.append(card);card.querySelector('button').onclick=()=>card.close();card.addEventListener('click',e=>{if(e.target===card)card.close();});}card.showModal();
 try{await fetch('/go/cardneto-egg',{credentials:'same-origin',redirect:'follow',signal:AbortSignal.timeout(5000)});}catch{}
});
// Only functional form submissions create records. No persistent analytics ID.
for (const form of document.querySelectorAll('[data-newsletter]')) {
 const {email, consent, website} = form.elements;
 const status = form.querySelector('[role=status]');
 const button = form.querySelector('button[type=submit]');
 if (consent.type === 'hidden') {
  email.addEventListener('invalid', () => {
   status.textContent = 'Enter a valid email address.';
   email.setAttribute('aria-invalid', 'true');
  });
  email.addEventListener('input', () => {
   if (!email.hasAttribute('aria-invalid')) return;
   email.removeAttribute('aria-invalid');
   status.textContent = '';
  });
 }
 form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  button.disabled = true;
  status.textContent = 'sending the signal…';
  try {
   const response = await fetch('/api/legion', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
     action: 'subscribe',
     email: email.value,
     consent: consent.type === 'hidden' ? consent.value === 'true' : consent.checked,
     website: website.value,
    }),
   });
   const result = await response.json();
   if (!response.ok) throw Error(result.error);
   status.textContent = result.message;
   form.reset();
  } catch (error) {
   status.textContent = error.message || 'Please retry shortly.';
  } finally {
   button.disabled = false;
  }
 });
}

if (!document.getElementById('lang-switcher')) {
 document.querySelector('.site-quiet-footer a[href$="#lang-switcher"]')?.remove();
}

// The vision lives at /nevermore. Two ways in, no links:
// type "nevermore" anywhere (outside a text field), or hold the footer raven for 1.6s.
{
 let typed = '';
 const fly = via => { try { window.posthog?.capture('vision_found', {via}); } catch {} location.href = '/nevermore'; };
 addEventListener('keydown', e => {
  const t = e.target;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
  if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || '')) return;
  typed = (typed + e.key.toLowerCase()).slice(-9);
  if (typed === 'nevermore') fly('keys');
 });
 const raven = document.querySelector('.site-quiet-footer img[alt="Corvus"]')?.closest('a');
 if (raven) {
  let hold, fired = false;
  const stop = () => clearTimeout(hold);
  raven.addEventListener('pointerdown', () => { fired = false; hold = setTimeout(() => { fired = true; fly('raven'); }, 1600); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => raven.addEventListener(ev, stop));
  raven.addEventListener('click', e => { if (fired) e.preventDefault(); });
  raven.addEventListener('contextmenu', e => { if (fired) e.preventDefault(); });
 }
}
