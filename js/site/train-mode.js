const button = document.querySelector('#train');
const road = document.querySelector('#road-text');
const gif = document.querySelector('#road-gif');
const url = new URL(location.href);
const train = document.documentElement.dataset.train === 'on';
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
    paint(0);
    let previous = 0;
    const start = performance.now();
    function draw(now) {
      const index = Math.floor(Math.max(0,now-start)*fps/1000) % frames.length;
      if (!document.hidden && index !== previous) { paint(index); previous = index; }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }
} else {
  const image = gif.querySelector('img');
  const still = gif.querySelector('source');
  const motion = document.querySelector('#motion');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = preference.matches;
  function updateMotionLabel() {
    motion.textContent = paused ? 'Play animation' : 'Pause animation';
  }
  preference.addEventListener('change', event => {
    paused = event.matches;
    still.media = preference.media;
    updateMotionLabel();
  });
  motion.onclick = () => {
    paused = !paused;
    still.media = paused ? 'all' : 'not all';
    updateMotionLabel();
  };
  updateMotionLabel();
  motion.hidden = false;
  still.srcset = still.dataset.srcset;
  image.src = image.dataset.src;
}
