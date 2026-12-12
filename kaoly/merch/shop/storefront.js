import {productPreview} from './product-preview.js';
import {assets} from '../assets.js';

if (document.querySelector('[data-merch-asset]')) assets();
const preview=document.querySelector('[data-kind]');
if(preview&&document.querySelector('meta[name=kaoly-pack]'))productPreview(preview);
const form = document.querySelector('form[data-reservation]');
if (form) {
  const language = document.documentElement.lang;
  const en = language === 'en';
  const notice = form.querySelector('[role="status"]');
  const submit = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    notice.textContent = en ? 'Sending…' : 'Envoi en cours…';
    try {
      const fields = Object.fromEntries(new FormData(form));
      const response = await fetch(form.action, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({...fields, surface:'collection', event:'reserve', variant:'A', visitor:crypto.randomUUID()}),
        signal: AbortSignal.timeout(15000)
      });
      const result = await response.json();
      if (response.ok && result.received === true) {
        location.assign(en ? '/merch/shop/received-en.html' : '/merch/shop/recu.html');
        return;
      }
      if (result.error === 'already-requested') notice.textContent = en ? 'You already requested this item with different details.' : 'Une demande existe déjà pour cette pièce avec d’autres détails.';
      else if (result.error === 'sold-out') notice.textContent = en ? 'This item is sold out.' : 'Cette pièce est épuisée.';
      else if (response.status === 429) notice.textContent = en ? 'Please try again in ten minutes.' : 'Réessaie dans dix minutes.';
      else throw new Error('Unconfirmed');
    } catch {
      notice.textContent = en ? 'Request unconfirmed. Your details are still here. Try again.' : 'Demande non confirmée. Tes informations sont conservées sur cette page. Réessaie.';
    } finally { submit.disabled = false; }
  });
}
