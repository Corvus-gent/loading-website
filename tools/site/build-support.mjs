import {readFileSync,writeFileSync} from 'node:fs';
import {coffee,fixedLinks,revolut,tiers} from '../../support/support.config.mjs';

function paymentURL(amount) {
  const configured = fixedLinks[amount];
  if (/^REVOLUT_LINK_(006|1|3|10|25|100)$/.test(configured)) return revolut;
  const url = new URL(configured);
  if (url.protocol !== 'https:' || !/^(?:revolut\.me|(?:[\w-]+\.)*revolut\.com)$/.test(url.hostname) || url.username || url.password) {
    throw Error('Invalid Revolut payment link for EUR ' + amount);
  }
  return url.href.replaceAll('&','&amp;').replaceAll('"','&quot;');
}
const rows = tiers.map(([amount,emoji,name]) => {
  const destination = paymentURL(amount);
  const card = Number(amount) >= 3 ? `<a href="${coffee}">Pay by card</a>` : '';
  const note = amount === '0.06' ? '<small>Revolut only — card fees would eat it.</small>' : '';
  const copy = destination === revolut ? ` data-copy-eur="${amount}"` : '';
  return `<li><span class="tier-icon" aria-hidden="true">${emoji}</span><div><strong>${name}</strong> ${note}</div>
    <div class="tier-price">€${amount}<span data-estimate="${amount}" data-revolut></span></div>
    <div class="tier-links"><a href="${destination}"${copy}>Revolut</a>${card}</div></li>`;
}).join('\n');
const file = new URL('../../support/index.html',import.meta.url);
const html = readFileSync(file,'utf8');
const marker = /<!-- DONATION_TIERS -->[\s\S]*?<!-- \/DONATION_TIERS -->/;
if (!marker.test(html)) throw Error('Support tier markup is missing');
const updated = html.replace(marker,'<!-- DONATION_TIERS -->\n'+rows+'\n<!-- /DONATION_TIERS -->');
if (updated !== html) writeFileSync(file,updated);
