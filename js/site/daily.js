import { analyticsAllowed } from '../analytics-consent.js';
import { raceMetric } from './middenstrook-metrics.js';

function revealSection(hash){
 for(let node=document.getElementById(hash.slice(1));node;node=node.parentElement){
  if(node.tagName==='DETAILS')node.open=true;
 }
}
for(const link of document.querySelectorAll('a[href^="#"]'))link.addEventListener('click',()=>revealSection(link.hash));
window.addEventListener('hashchange',()=>revealSection(location.hash));
revealSection(location.hash);

// Warm the browser's image cache only when someone targets the E40 link.
const raceLink = document.querySelector('[data-warm-middenstrook]');
if (raceLink) {
  let timer;
  let warmImage;
  let arm;
  function warm() {
    try { if (localStorage.getItem('corvus.train') === '1') return; } catch {}
    const network = navigator.connection;
    if (arm || document.hidden || network?.saveData ||
        ['slow-2g', '2g'].includes(network?.effectiveType) ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    arm = 'warm';
    if (analyticsAllowed()) {
      arm = Math.random() < 0.1 ? 'control' : 'warm';
      raceLink.hash = 'e40-' + arm;
      raceMetric({stage:'intent', arm});
    }
    if (arm === 'control') return;
    warmImage = new Image();
    warmImage.fetchPriority = 'low';
    warmImage.src = '/middenstrook.gif';
  }
  raceLink.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') timer = setTimeout(warm, 120);
  });
  raceLink.addEventListener('pointerleave', () => clearTimeout(timer));
  raceLink.addEventListener('focus', () => {
    if (raceLink.matches(':focus-visible')) warm();
  });
  raceLink.addEventListener('pointerdown', warm);
  window.addEventListener('pagehide', () => clearTimeout(timer));
}
