// Christmas edition: delete with the Christmas block in home.css after 6 January.
// Now and then a sleigh crosses the page and drops a few presents.
const layer = document.createElement('div');
layer.className = 'sky';
layer.setAttribute('aria-hidden', 'true');
document.body.append(layer);
const quiet = matchMedia('(prefers-reduced-motion: reduce)');

const SLEIGH = `<svg viewBox="0 0 240 80" aria-hidden="true">
  <defs>
    <g id="deer" fill="#211e19" stroke="#211e19" stroke-linecap="round">
      <ellipse rx="15" ry="6.5" stroke="none"/>
      <path d="M11-3 18-13 25-12 20-8 14-1Z" stroke="none"/>
      <path d="M19-13 16-22M17-18 13-21M21-13 23-22M22-18 26-20" fill="none" stroke-width="1.6"/>
      <path d="M10 4 17 10M8 5 12 12M-10 4-17 9M-12 4-14 12M-15-2-19-5" fill="none" stroke-width="2.2"/>
    </g>
  </defs>
  <path d="M104 40 150 38M165 36 198 34" stroke="#b8892b" stroke-width="1.3" fill="none"/>
  <use href="#deer" x="160" y="40"/>
  <use href="#deer" x="210" y="36"/>
  <circle cx="26" cy="24" r="14" fill="#2f5a3c"/>
  <path d="M20 12q6-4 12 0" stroke="#b8892b" stroke-width="2" fill="none"/>
  <circle cx="62" cy="30" r="13" fill="#94391f"/>
  <rect x="49" y="31" width="26" height="4" fill="#211e19"/>
  <circle cx="67" cy="14" r="6" fill="#efc9a4"/>
  <path d="M61 15q6 13 12 0" fill="#fbf8f0"/>
  <path d="M60 11 66 0 74 10Z" fill="#94391f"/>
  <rect x="59" y="9" width="16" height="3.5" rx="1.7" fill="#fbf8f0"/>
  <circle cx="66" cy="0" r="2.6" fill="#fbf8f0"/>
  <path d="M73 27 104 40" stroke="#211e19" stroke-width="1.2"/>
  <path d="M14 34H92q12 0 12 12l-4 10H20q-8 0-8-10Z" fill="#94391f"/>
  <path d="M16 38H96" stroke="#b8892b" stroke-width="2"/>
  <path d="M30 56v6M84 56v6" stroke="#b8892b" stroke-width="2.4"/>
  <path d="M3 57q1 5 7 5H98q14 0 14-12" stroke="#b8892b" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`;

const WRAPS = [['#94391f', '#e8c46a'], ['#2f5a3c', '#e8c46a'], ['#b8892b', '#94391f']];

function drop(x, y) {
  const [box, ribbon] = WRAPS[Math.floor(Math.random() * WRAPS.length)];
  const gift = document.createElement('div');
  gift.className = 'gift';
  gift.style.left = x + 'px';
  gift.style.top = y + 'px';
  gift.innerHTML = `<svg viewBox="0 0 16 16"><rect x="1" y="5" width="14" height="10" fill="${box}"/><rect y="3" width="16" height="4" fill="${box}"/><rect x="7" y="3" width="2" height="12" fill="${ribbon}"/><path d="M8 3C6 0 3 1 5 3M8 3c2-3 5-2 3 0" fill="none" stroke="${ribbon}" stroke-width="1.4"/></svg>`;
  layer.append(gift);
  const spin = (Math.random() < .5 ? -1 : 1) * (160 + Math.random() * 140);
  gift.animate([
    {transform: 'translate(0, 0) rotate(0deg)', opacity: 1},
    {transform: `translate(${40 + Math.random() * 50}px, ${Math.min(innerHeight * .6, 420)}px) rotate(${spin}deg)`, opacity: 0}
  ], {duration: 2100 + Math.random() * 700, easing: 'cubic-bezier(.45, 0, .9, .6)'}).finished.then(() => gift.remove());
}

function fly() {
  if (quiet.matches || document.hidden) return later();
  const sleigh = document.createElement('div');
  sleigh.className = 'sleigh';
  sleigh.innerHTML = SLEIGH;
  layer.append(sleigh);
  const duration = innerWidth < 640 ? 8000 : 11000;
  const flight = sleigh.animate([
    {transform: `translateX(${-sleigh.offsetWidth}px)`},
    {transform: `translateX(${innerWidth}px)`}
  ], {duration, easing: 'linear'});
  for (const at of [.2, .42, .64]) {
    setTimeout(() => {
      if (!sleigh.isConnected) return;
      const r = sleigh.getBoundingClientRect();
      drop(r.left + r.width * .1, r.top + r.height * .35);
    }, duration * (at + Math.random() * .1));
  }
  flight.finished.then(() => { sleigh.remove(); later(); });
}

function later() { setTimeout(fly, 25000 + Math.random() * 20000); }

setTimeout(fly, 3500);
