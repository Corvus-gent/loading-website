import {assets} from '../assets.js';
import {engine} from './renderer.js';

const fr = document.documentElement.lang === 'fr';
const t = (a,b) => fr ? a : b;
const canvas = document.querySelector('canvas');
const stage = document.querySelector('.stage');
const enter = document.querySelector('#enter');
const detail = document.querySelector('#detail');
const status = document.querySelector('#status');
const fixedEdition = document.body.dataset.edition;
const language = document.querySelector('#language');
const query = new URLSearchParams(location.search);
const state = {yaw:Math.PI, pitch:.09, zoom:1, soft:true, wire:false, light:-.57,
  dpr:Math.min(devicePixelRatio || 1, 1.75)};
let engine3d, models, frame = 0, visible = true, live = false, pointer = null, lost = false;
function choice(name) {
  return document.querySelector('input[name="'+name+'"]:checked')?.value;
}
function storeChoices() {
  const url = new URL(location.href);
  for (const [name, defaultValue] of [['edition','both'],['side',document.body.dataset.defaultSide]]) {
    const value = choice(name);
    if (!value || value === defaultValue) url.searchParams.delete(name);
    else url.searchParams.set(name,value);
  }
  history.replaceState(null,'',url);
  const target = new URL(language.href);
  target.search = url.search;
  language.href = target;
}
for (const input of document.querySelectorAll('input[type=radio]')) {
  if (query.get(input.name) === input.value) input.checked = true;
  input.addEventListener('change', () => {
    if (input.name === 'side') setAngle();
    storeChoices(); schedule();
  });
}
function setAngle() {
  state.yaw = choice('side') === 'front' ? 0 : Math.PI;
  state.pitch = .09;
}
function schedule() {
  if (frame || !live || !visible || document.hidden) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!live || !visible || document.hidden) return;
    const edition = choice('edition') || fixedEdition;
    engine3d.draw(state,edition === 'both' ? Object.values(models) : [models[edition]]);
  });
}
function photos(message='') {
  live = false;
  stage.classList.remove('live');
  canvas.hidden = true;
  detail.hidden = true;
  enter.textContent = t('Tourner en 3D','Rotate in 3D');
  status.textContent = message;
}
function unavailable() {
  photos(t('La 3D est indisponible. Les deux vues restent accessibles.','3D is unavailable. Both photo views are available.'));
  enter.hidden = true;
}
enter.hidden = false;
enter.addEventListener('click', async () => {
  if (live) { photos(); return; }
  enter.disabled = true;
  status.textContent = t('Chargement du hoodie…','Loading the hoodie…');
  try {
    if (!models) {
      const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});
      if (!gl) { unavailable(); return; }
      const library = await assets();
      // A missing pack must fall back to the photos without fetching individual assets.
      const variants = JSON.parse(new TextDecoder().decode(library.windowFor('models.json')));
      engine3d = engine(canvas,gl,library);
      const chosen = ['studio','hack'].flatMap((key,i) => fixedEdition === 'both' || key === fixedEdition ? [[key,variants[i]]] : []);
      models = Object.fromEntries(await Promise.all(chosen.map(async ([key,v]) => [key,await engine3d.prepare(v)])));
    }
    if (lost) return;
    live = true;
    canvas.hidden = false;
    detail.hidden = false;
    stage.classList.add('live');
    enter.textContent = t('Voir les photos','View photos');
    status.textContent = t('Glissez ou utilisez les flèches pour tourner.','Drag or use the arrow keys to rotate.');
    setAngle(); schedule();
  } catch { unavailable(); }
  finally { enter.disabled = false; }
});
detail.addEventListener('click', () => {
  state.zoom = state.zoom === 1 ? 1.55 : 1;
  detail.setAttribute('aria-pressed',String(state.zoom > 1));
  schedule();
});
canvas.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0) return;
  pointer = {id:e.pointerId,x:e.clientX};
  canvas.setPointerCapture(e.pointerId);
});
function rotate(delta) {
  state.yaw += delta;
  const name = Math.cos(state.yaw) < 0 ? 'back' : 'front';
  document.querySelector('[name=side][value='+name+']').checked = true;
  schedule();
}
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== pointer?.id) return;
  rotate((pointer.x - e.clientX)*.013);
  pointer.x = e.clientX;
});
canvas.addEventListener('lostpointercapture', () => { pointer = null; storeChoices(); });
canvas.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault(); rotate(e.key === 'ArrowLeft' ? -.18 : .18); storeChoices();
});
// Clicking the nearest selected side also snaps a partially rotated view back to that side.
for (const input of document.querySelectorAll('[name=side]')) {
  input.addEventListener('click', () => { setAngle(); schedule(); });
}
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); lost = true; unavailable();
});
new ResizeObserver(schedule).observe(stage);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(stage);
document.addEventListener('visibilitychange',schedule);
setAngle(); storeChoices();
