import {frames, stripColors, fps} from '/lib/middenstrook/frames.mjs';
import {planeReady, requestPlane} from './prepare.js';

const road = document.querySelector('#plane-road');
const play = document.querySelector('#plane-play');
const paint = index => { road.textContent = stripColors(frames[index]); };
paint(frames.length - 1);
play.disabled = false;
play.addEventListener('click', () => {
  play.disabled = true;
  const started = performance.now();
  function draw(now) {
    const index = Math.min(frames.length - 1, Math.floor((now - started) * fps / 1000));
    paint(index);
    if (index < frames.length - 1) requestAnimationFrame(draw);
    else play.disabled = false;
  }
  requestAnimationFrame(draw);
});

const camo = document.querySelector('#camo-load');
const status = document.querySelector('#camo-status');
camo.disabled = false;
camo.addEventListener('click', async () => {
  camo.disabled = true;
  status.textContent = 'Opening CAMO…';
  try {
    const worker = await planeReady;
    const saved = worker && await requestPlane(worker, 'camo');
    const {openCamo} = await import('./camo.js');
    await openCamo();
    camo.hidden = true;
    status.textContent = saved ? 'CAMO saved for offline play.' : 'CAMO is ready for this visit.';
  } catch {
    status.textContent = 'Connect once and open CAMO to save it for the flight.';
    camo.disabled = false;
  }
});
