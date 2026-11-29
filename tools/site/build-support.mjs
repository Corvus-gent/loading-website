import {readFileSync,writeFileSync} from 'node:fs';
import {coffee,fixedLinks,revolut,tiers,REVOLUT_REFERRAL_PERSONAL,REVOLUT_REFERRAL_BUSINESS} from '../../support/support.config.mjs';

function paymentURL(amount) {
  const configured = fixedLinks[amount];
  if (/^REVOLUT_LINK_(006|1|3|10|25|100)$/.test(configured)) return revolut;
  const url = new URL(configured);
  if (url.protocol !== 'https:' || !/^(?:revolut\.me|(?:[\w-]+\.)*revolut\.com)$/.test(url.hostname) || url.username || url.password) {
    throw Error('Invalid Revolut payment link for EUR ' + amount);
  }
  return url.href.replaceAll('&','&amp;').replaceAll('"','&quot;');
}
function referralLink(url, label) {
  const href = url.replaceAll('&','&amp;').replaceAll('"','&quot;');
  return `<a href="${href}" rel="sponsored noopener">${label} → <span class="referral-label">(referral link)</span></a>`;
}
const personalReferral = 'No Revolut? Sending 6 cents is free between Revolut users. ' + referralLink(REVOLUT_REFERRAL_PERSONAL,'Get Revolut');
const businessReferral = 'Run a business? ' + referralLink(REVOLUT_REFERRAL_BUSINESS,'Open Revolut Business');

const rows = tiers.map(([amount,emoji,name]) => {
  const destination = paymentURL(amount);
  const card = Number(amount) >= 3 ? `<a href="${coffee}">Pay by card</a>` : '';
  const note = amount === '0.06' ? '<small>Revolut only — card fees would eat it.</small>' : '';
  const copy = destination === revolut ? ` data-copy-eur="${amount}"` : '';
  const tagline = amount === '0.06' ? "<small>The crow's cheapest trick: 6 cents, zero fees.</small>" : '';
  const referral = Number(amount) < 3 ? `<p class="gift-referral">${personalReferral}${tagline}</p>` : '';
  return `<li><span class="tier-icon" aria-hidden="true">${emoji}</span><div><strong>${name}</strong> ${note}</div>
    <div class="tier-price">€${amount}<span data-estimate="${amount}" data-revolut></span></div>
    <div class="tier-links"><a href="${destination}"${copy}>Revolut</a>${card}</div>${referral}</li>`;
}).join('\n');
const file = new URL('../../support/index.html',import.meta.url);
const html = readFileSync(file,'utf8');
const sections = {
  DONATION_TIERS: '\n' + rows + '\n',
  CUSTOM_REFERRAL: personalReferral,
  BUSINESS_REFERRAL: businessReferral
};
let updated = html;
for (const [name, content] of Object.entries(sections)) {
  const marker = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`);
  if (!marker.test(updated)) throw Error('Missing support markup: ' + name);
  updated = updated.replace(marker, (_, start, end) => start + content + end);
}
if (updated !== html) writeFileSync(file,updated);
