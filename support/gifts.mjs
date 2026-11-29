import {estimate,localCurrency} from './estimates.mjs';
import {revolut} from './support.config.mjs';

const form = document.querySelector('#custom-gift');
const input = document.querySelector('#gift-eur');
const status = document.querySelector('#gift-status');
const card = document.querySelector('#custom-card');
const customReferral = document.querySelector('#custom-referral');
const language = navigator.language || 'en';
let currency, rate;

function updateEstimate(node) {
  const text = estimate(node.dataset.estimate,currency,rate,language);
  node.textContent = text;
  if (text) {
    node.title = node.hasAttribute('data-revolut') ? 'Charged in EUR. Your bank converts.' : 'Estimate of the suggested EUR gift. Check the currency at card checkout.';
  } else node.removeAttribute('title');
}

function updateCustom() {
  const node = document.querySelector('#custom-estimate');
  const valid = input.validity.valid;
  node.dataset.estimate = valid ? input.valueAsNumber.toFixed(2) : '';
  updateEstimate(node);
  card.hidden = !valid || input.valueAsNumber < 3;
  customReferral.hidden = !valid || input.valueAsNumber >= 3;
}

async function copyAndOpen(amount) {
  // Reserve the tab during the click so Safari can open it after the clipboard promise.
  const checkout = window.open('about:blank','_blank');
  if (checkout) checkout.opener = null;
  try {
    await navigator.clipboard.writeText(amount);
    status.textContent = 'Amount copied, paste it in Revolut';
  } catch {
    status.textContent = 'Enter €' + amount + ' in Revolut.';
  }
  if (checkout && !checkout.closed) checkout.location.replace(revolut);
  else window.location.assign(revolut);
}

for (const link of document.querySelectorAll('[data-copy-eur]')) {
  link.addEventListener('click',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void copyAndOpen(link.dataset.copyEur);
  });
}
form.hidden = false;
document.querySelector('#custom-fallback').hidden = true;
form.addEventListener('submit',event => {
  event.preventDefault();
  if (form.reportValidity()) void copyAndOpen(input.valueAsNumber.toFixed(2));
});
input.addEventListener('input',updateCustom);
updateCustom();

async function currencyEstimates() {
  const region = await fetch('/support/region',{cache:'no-store'}).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  currency = localCurrency(region.country,language);
  if (!currency) return;
  const response = await fetch('/support/rates');
  if (!response.ok) return;
  const snapshot = await response.json();
  if (snapshot.base !== 'EUR') return;
  rate = snapshot.rates?.[currency];
  document.querySelectorAll('[data-estimate]').forEach(updateEstimate);
}
currencyEstimates().catch(() => { /* The EUR gifts remain usable offline. */ });
