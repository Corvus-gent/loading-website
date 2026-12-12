import {orbitGestures} from './orbit-gestures.js';
import {assets} from '../assets.js';
import {engine} from './renderer.js';

const fr = document.documentElement.lang === 'fr';
const t = (a,b) => fr ? a : b;
const canvas = document.querySelector('canvas');
const stage = document.querySelector('.stage');
const detail = document.querySelector('#detail');
const status = document.querySelector('#status');
const fixedEdition = document.body.dataset.edition;
const language = document.querySelector('#language');
const query = new URLSearchParams(location.search);
const state = {yaw:Math.PI, pitch:.09, zoom:1, soft:true, wire:false, light:-.57,
  dpr:Math.min(devicePixelRatio || 1, 1.75)};
let engine3d, models, frame = 0, visible = true, live = false, lost = false;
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
let loading, wanted = false;
function photos(message=initialHint) {
  wanted = false; live = false;
  stage.classList.remove('live');
  detail.hidden = true;
  status.textContent = message;
}
function unavailable() {
  lost = true;
  photos(t('Les vues de face et de dos sont disponibles en photo.','Front and back photo views are available.'));
  stage.removeAttribute('tabindex');
}
async function prepare() {
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});
  if (!gl) throw Error('WebGL2 unavailable');
  const library = await assets();
  const variants = JSON.parse(new TextDecoder().decode(library.windowFor('models.json')));
  engine3d = engine(canvas,gl,library);
  const chosen = ['studio','hack'].flatMap((key,i) => fixedEdition === 'both' || key === fixedEdition ? [[key,variants[i]]] : []);
  models = Object.fromEntries(await Promise.all(chosen.map(async ([key,v]) => [key,await engine3d.prepare(v)])));
}
async function engage() {
  if (lost) return;
  if (live || wanted) return;
  wanted = true;
  try {
    loading ||= prepare();
    await loading;
    if (lost || !wanted || live) return;
    canvas.hidden = false;
    const edition = choice('edition') || fixedEdition;
    engine3d.draw(state,edition === 'both' ? Object.values(models) : [models[edition]]);
    // The first complete frame is behind the photo before its opacity changes.
    canvas.getBoundingClientRect();
    live = true;
    stage.classList.add('live');
    detail.hidden = false;
    status.textContent = '';
  } catch { unavailable(); }
}
const initialHint=stage.hasAttribute('data-scroll-reveal')
  ? t('Faites défiler rapidement vers le bas pour voir le hoodie en 3D.','Scroll down briskly to see the hoodie in 3D.')
  : '';
status.textContent=initialHint;
const hint=initialHint||t('Survolez ou faites glisser la pièce pour la tourner.','Hover or drag the garment to turn it.');
stage.setAttribute('aria-label',hint+' '+t('Au clavier, utilisez les flèches.','Use the arrow keys on a keyboard.'));
const gestures=orbitGestures(stage,{activate:engage,deactivate:()=>{photos();setAngle();},rotate,commit:storeChoices});
detail.addEventListener('click', () => {
  gestures.pin(); state.zoom = state.zoom === 1 ? 1.55 : 1;
  detail.setAttribute('aria-pressed',String(state.zoom > 1));
  schedule();
});
function rotate(delta) {
  state.yaw += delta;
  const name = Math.cos(state.yaw) < 0 ? 'back' : 'front';
  document.querySelector('[name=side][value='+name+']').checked = true;
  schedule();
}
// Clicking the nearest selected side also snaps a partially rotated view back to that side.
for (const input of document.querySelectorAll('[name=side]')) {
  input.addEventListener('click', () => { gestures.reset(); storeChoices(); });
}
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); lost = true; unavailable();
});
new ResizeObserver(schedule).observe(stage);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(stage);
document.addEventListener('visibilitychange',schedule);
setAngle(); storeChoices();
