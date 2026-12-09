const button = document.querySelector('#train');
const road = document.querySelector('#road-text');
const gif = document.querySelector('#road-gif');
const url = new URL(location.href);
let stored;
try { stored = localStorage.getItem('corvus.train'); } catch {}
const preference = url.searchParams.get('train') ?? stored;
const connection = navigator.connection;
const train = preference === null || preference === undefined
  ? connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType)
  : preference === '1';
button.setAttribute('aria-pressed', String(Boolean(train)));
button.onclick = () => {
  const value = train ? '0' : '1';
  try { localStorage.setItem('corvus.train', value); } catch {}
  url.searchParams.set('train', value);
  location.replace(url);
};
gif.hidden = Boolean(train);
if (train) {
  road.hidden = document.querySelector('#train-footer').hidden = false;
  const {frames, stripColors, fps} = await import('/lib/middenstrook/frames.mjs');
  const paint = n => { road.textContent = stripColors(frames[n]); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) paint(frames.length - 1);
  else {
    const start = performance.now();
    function draw(now) {
      if (!document.hidden) paint(Math.floor((now-start)*fps/1000) % frames.length);
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }
} else gif.firstElementChild.src = gif.firstElementChild.dataset.src;
