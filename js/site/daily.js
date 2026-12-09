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
  function warm() {
    const network = navigator.connection;
    if (warmImage || document.hidden || network?.saveData ||
        ['slow-2g', '2g'].includes(network?.effectiveType)) return;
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
