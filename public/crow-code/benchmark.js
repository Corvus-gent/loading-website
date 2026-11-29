import {initBrain} from './brain.js';
import {revealRace} from '/public/cube/stack-race.js';

const $ = selector => document.querySelector(selector);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const names = {
  'English terse':'Terse English', 'Crow code (zh)':'Crow code', 'Chinese prose':'Chinese',
  'gzip+base64 of English':'gzip + base64', 'zlib+base85 of English':'zlib + base85'
};
const shortName = row => names[row.name] || row.name;
const raceNames = ['English','English terse','Crow code (zh)','Chinese prose','Japanese','Arabic','Braille','gzip+base64 of English'];
const swatches = ['#ddcced','#b5c9e7','#e2c491','#b3d1b7','#c0afd8'];

function wireDemo(source, crow) {
  const box = $('.transmission');
  const replay = $('#replay');
  const counter = $('#zip-count');
  const from = source.o200k_base.length;
  const to = crow.o200k_base.length;
  let frame;
  function finish() {
    cancelAnimationFrame(frame);
    counter.textContent = to;
    box.classList.remove('wire-running');
  }
  function play() {
    finish();
    if (motion.matches) return;
    // Re-start the paper reveal on repeated playback.
    void box.offsetWidth;
    box.classList.add('wire-running');
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / 900);
      counter.textContent = Math.round(from + (to - from) * t);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    counter.textContent = from;
    frame = requestAnimationFrame(tick);
  }
  function preference() {
    replay.hidden = motion.matches;
    if (motion.matches) finish();
  }
  replay.addEventListener('click', play);
  motion.addEventListener('change', preference);
  preference();
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { observer.disconnect(); play(); }
  }, {threshold:0.15});
  observer.observe(box);
}

function mount(rows) {
  const race = $('#token-race');
  const rain = $('#token-rain');
  const select = $('#encoding');
  const controls = [...document.querySelectorAll('[data-model]')];
  const byName = new Map(rows.map(row => [row.name, row]));
  let model = 'o200k_base';

  const lanes = raceNames.map(name => {
    const row = byName.get(name);
    const lane = document.createElement('div');
    lane.className = 'lane';
    lane.innerHTML = '<span class="who"></span><div class="track" aria-hidden="true"><i></i></div><b></b>';
    lane.querySelector('.who').textContent = shortName(row);
    race.append(lane);
    return {row,lane,bar:lane.querySelector('i'),count:lane.querySelector('b')};
  });
  for (const row of rows) select.add(new Option(shortName(row),row.name));
  select.value = 'Crow code (zh)';

  function showToken(button, focus = false) {
    for (const old of rain.querySelectorAll('[aria-pressed="true"]')) {
      old.setAttribute('aria-pressed','false');
      old.tabIndex = -1;
    }
    button.setAttribute('aria-pressed','true');
    button.tabIndex = 0;
    if (focus) button.focus();
    $('#token-detail').textContent = button.title;
  }
  function drawRain() {
    const row = byName.get(select.value);
    $('#rain-source').textContent = row.text;
    const bytes = new TextEncoder().encode(row.text);
    const decoder = new TextDecoder('utf-8',{fatal:true});
    const tiles = document.createDocumentFragment();
    let start = 0;
    row[model].forEach(([id, length], index) => {
      const piece = bytes.subarray(start, start+length);
      start += length;
      const hex = Array.from(piece, byte => byte.toString(16).padStart(2,'0')).join(' ');
      let label;
      try { label = decoder.decode(piece).replaceAll(' ','·').replaceAll('\n','↵'); }
      catch { label = '0x' + hex.replaceAll(' ',''); }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'token';
      button.textContent = label;
      button.dir = 'auto';
      button.tabIndex = -1;
      button.setAttribute('aria-pressed','false');
      button.style.setProperty('--tint',swatches[index % swatches.length]);
      button.style.setProperty('--arrival',Math.min(index,24) * 10 + 'ms');
      button.title = 'Token ' + (index+1) + ' · ID ' + id + ' · UTF-8 bytes ' + hex;
      button.setAttribute('aria-label',label + ' · ' + button.title);
      tiles.append(button);
    });
    rain.replaceChildren(tiles);
    $('#rain-count').textContent = row[model].length + ' tokens';
    showToken(rain.firstElementChild);
  }
  function draw() {
    controls.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.model === model)));
    const counts = lanes.map(({row})=>row[model].length);
    const min = Math.min(...counts), max = Math.max(...counts);
    lanes.forEach(({row,lane,bar,count}) => {
      const n = row[model].length;
      lane.classList.toggle('lowest',n===min);
      bar.style.setProperty('--w',(100*n/max)+'%');
      bar.style.setProperty('--c',n===min?'#ffd166':'#aa8dca');
      count.textContent = n;
    });
    const winners = lanes.filter(({row})=>row[model].length===min).map(({row})=>shortName(row));
    $('#race-verdict').textContent = winners.join(' and ') + ' wins at ' + min + ' tokens on ' + model + '.';
    drawRain();
  }
  controls.forEach(b => b.addEventListener('click',() => { model=b.dataset.model; draw(); }));
  select.addEventListener('change',drawRain);
  rain.addEventListener('click',event => {
    const tile = event.target.closest('.token');
    if (tile) showToken(tile);
  });
  rain.addEventListener('keydown',event => {
    const tile = event.target.closest('.token');
    if (!tile) return;
    const next = {ArrowLeft:tile.previousElementSibling, ArrowRight:tile.nextElementSibling,
      Home:rain.firstElementChild, End:rain.lastElementChild}[event.key];
    if (next) { event.preventDefault(); showToken(next,true); }
  });
  draw();
  $('.explorer').hidden = false;
  revealRace(race,0.12);
  const rainObserver = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { rain.classList.add('entered'); rainObserver.disconnect(); }
  });
  rainObserver.observe(rain);
  wireDemo(byName.get('English'), byName.get('Crow code (zh)'));
  initBrain(motion);
}

try {
  const response = await fetch(new URL('./tokens.json',import.meta.url));
  if (response.ok) mount(await response.json());
} catch {
  // The server-rendered handoff, paper and complete results table remain readable.
}
