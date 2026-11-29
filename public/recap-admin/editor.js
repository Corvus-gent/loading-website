import { addDays, brusselsDate, localHours, parsePath, weekFor } from '/recap/model.js';
import { assignPlaceholders, effectiveLines } from '/recap/placeholders.js';

const $ = id => document.getElementById(id);
const states = ['private', 'placeholder', 'public'];
const icons = { public: '🔓', private: '🔒', placeholder: '🎭' };
const weekFields = ['title', 'goal', 'progress', 'useOwnList', 'lines'];
const emptyHour = () => ({ line: '', visibility: 'private', reroll: 0 });
let record, global, period, route, pending = new Map(), inFlight = null, timer, historyField;
const selected = new Set();
const status = message => { $('status').textContent = message; };
const editPath = () => '/api/recap-edit?period=' + encodeURIComponent(period);
const date = () => $('day').value;
const day = () => record.week.days[date()] ??= { title: '', hours: {} };
const hour = key => day().hours[key] ??= emptyHour();
const splitLines = value => [...new Set(value.split('\n').map(line => line.trim()).filter(Boolean))];

async function request(url, method = 'GET', data) {
  const response = await fetch(url, { method, cache: 'no-store', ...(data && {
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }) });
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw Object.assign(new Error(details.error || 'Request failed.'), { code: response.status });
  }
  return response.json();
}

function queue(field, value) {
  pending.set(field, value);
  clearTimeout(timer);
  timer = setTimeout(flush, 650);
  status('Saving…');
}

async function flush() {
  clearTimeout(timer);
  if (inFlight) {
    if (!await inFlight) return false;
    return pending.size ? flush() : true;
  }
  if (!pending.size) return true;
  const batch = pending;
  pending = new Map();
  inFlight = request(editPath(), 'PUT', {
    revision: record.revision, changes: [...batch].map(([field, value]) => ({ field, value })),
  }).then(saved => {
    record.revision = saved.revision;
    record.week.history = saved.week.history;
    if (!pending.size) status('Saved.');
    if (historyField) renderHistory(historyField);
    return true;
  }).catch(error => {
    pending = new Map([...batch, ...pending]);
    status(error.code === 409 ? 'Another tab saved first. Copy your changes before reloading.' : error.message);
    return false;
  });
  try { return await inFlight; } finally { inFlight = null; }
}

function change(field, value) {
  const [d, slot, key] = field.split('/');
  if (!slot) record.week[field] = value;
  else if (!key) (record.week.days[d] ??= { title: '', hours: {} }).title = value;
  else {
    const item = record.week.days[d].hours[slot] ??= emptyHour();
    item[key] = value;
    if (key === 'line' && !value && item.visibility === 'public') item.visibility = 'private';
  }
  queue(field, value);
}

function renderFields() {
  for (const name of weekFields) {
    const field = $(name), value = record.week[name];
    if (name === 'useOwnList') field.checked = Boolean(value);
    else field.value = name === 'lines' ? value.join('\n') : value ?? '';
  }
  $('day-title').value = day().title;
}

function button(label, handler) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.onclick = handler;
  return element;
}

function renderHistory(field) {
  historyField = field;
  $('history-editor').hidden = false;
  const rows = record.week.history.filter(item => item.field === field).slice().reverse();
  $('history').replaceChildren(...rows.map(item => {
    const row = document.createElement('li');
    row.textContent = `${new Date(item.timestamp).toLocaleString('en-GB', { timeZone: 'Europe/Brussels' })} · ${JSON.stringify(item.before)} → ${JSON.stringify(item.after)} `;
    row.append(button('Restore previous value', () => {
      change(field, item.before);
      renderFields();
      renderHours();
    }));
    return row;
  }));
  if (!rows.length) $('history').textContent = 'No saved edits yet.';
}

function visibility(keys, value) {
  if (value === 'public' && keys.some(key => !hour(key).line.trim())) {
    status('Enter a one-liner for each selected hour before publishing.');
    return;
  }
  for (const key of keys) change(`${date()}/${key}/visibility`, value);
  renderHours(keys.length === 1 ? keys[0] : undefined);
}

function renderHours(focusKey) {
  const placeholders = assignPlaceholders(day().hours, effectiveLines(record.week, global.lines), date());
  const slots = localHours(date());
  const list = $('hours');
  list.replaceChildren(...slots.map(({ key, label }) => {
    const item = hour(key);
    const row = document.createElement('div');
    row.className = 'edit-hour';
    row.dataset.hour = key;
    const field = property => `${date()}/${key}/${property}`;
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = selected.has(key);
    check.setAttribute('aria-label', 'Select ' + label);
    check.onchange = () => check.checked ? selected.add(key) : selected.delete(key);
    const toggle = button(`${icons[item.visibility]} ${label} · ${item.visibility}`, () =>
      visibility([key], states[(states.indexOf(item.visibility) + 1) % states.length]));
    toggle.dataset.toggle = '';
    const line = document.createElement('input');
    line.maxLength = 480;
    line.value = item.line;
    line.placeholder = 'One-liner';
    line.setAttribute('aria-label', label + ' one-liner');
    line.oninput = () => change(field('line'), line.value);
    line.onblur = () => { toggle.textContent = `${icons[item.visibility]} ${label} · ${item.visibility}`; };
    const preview = document.createElement('p');
    preview.textContent = placeholders[key] || '';
    const reroll = button('Reroll', () => {
      change(field('reroll'), (item.reroll || 0) + 1);
      renderHours(key);
    });
    reroll.disabled = item.visibility !== 'placeholder';
    row.append(check, toggle, line, preview, reroll,
      button('One-liner history', () => renderHistory(field('line'))),
      button('Visibility history', () => renderHistory(field('visibility'))));
    return row;
  }));
  if (focusKey) list.querySelector(`[data-hour="${focusKey}"] [data-toggle]`)?.focus();
  for (const id of ['from', 'to']) {
    const prior = $(id).value;
    $(id).replaceChildren(...slots.map(slot => new Option(slot.label, slot.key)));
    if (slots.some(slot => slot.key === prior)) $(id).value = prior;
  }
}

async function loadWeek(key) {
  if (record && !await flush()) return false;
  const next = parsePath('/recap/' + key);
  if (next?.kind !== 'week') return false;
  const loaded = await request('/api/recap-edit?period=' + encodeURIComponent(key));
  record = loaded;
  period = key;
  route = next;
  const dates = Array.from({ length: 7 }, (_, index) => addDays(route.monday, index));
  $('day').replaceChildren(...dates.map(date => new Option(date, date)));
  if (dates.includes(brusselsDate())) $('day').value = brusselsDate();
  selected.clear();
  historyField = null;
  $('history-editor').hidden = true;
  renderFields();
  renderHours();
  return true;
}

async function openEditor() {
  global = await request('/api/recap-placeholders');
  const key = weekFor(brusselsDate()).path.slice(7);
  await loadWeek(key);
  $('period').value = key.replace('/w', '-W');
  $('global-lines').value = global.lines.join('\n');
  $('editor').hidden = false;
  $('login').hidden = true;
  status('');
}

$('login').onsubmit = async event => {
  event.preventDefault();
  const input = event.currentTarget.elements.secret;
  event.submitter.disabled = true;
  try {
    await request('/api/recap-auth', 'POST', { secret: input.value });
    input.value = '';
    await openEditor();
  } catch (error) { status(error.message); }
  finally { event.submitter.disabled = false; }
};
$('logout').onclick = async () => {
  if (!await flush()) return;
  await request('/api/recap-auth', 'POST', { action: 'logout' });
  location.reload();
};
$('period').onchange = async () => {
  try { if (!await loadWeek($('period').value.replace('-W', '/w'))) $('period').value = period.replace('/w', '-W'); }
  catch (error) { status(error.message); $('period').value = period.replace('/w', '-W'); }
};
$('day').onchange = () => { selected.clear(); renderFields(); renderHours(); };
for (const key of weekFields) {
  $(key).oninput = () => {
    const input = $(key);
    if (!input.validity.valid) return;
    const value = key === 'progress' ? (input.value === '' ? null : input.valueAsNumber)
      : key === 'useOwnList' ? input.checked : key === 'lines' ? splitLines(input.value) : input.value;
    change(key, value);
    if (['lines', 'useOwnList'].includes(key)) renderHours();
  };
  $(key).after(button('History', () => renderHistory(key)));
}
$('day-title').oninput = () => change(date() + '/title', $('day-title').value);
$('day-title').after(button('History', () => renderHistory(date() + '/title')));
$('select-range').onclick = () => {
  const slots = localHours(date()).map(slot => slot.key);
  const indices = [$('from').selectedIndex, $('to').selectedIndex].sort((a, b) => a - b);
  selected.clear();
  for (const key of slots.slice(indices[0], indices[1] + 1)) selected.add(key);
  renderHours();
};
document.querySelectorAll('[data-bulk]').forEach(control => {
  control.onclick = () => selected.size ? visibility([...selected], control.dataset.bulk) : status('Select at least one hour.');
});
$('hours').onkeydown = event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches('input:not([type=checkbox]),textarea')) return;
  const value = ({ p: 'public', l: 'private', h: 'placeholder' })[event.key.toLowerCase()];
  const row = event.target.closest('[data-hour]');
  if (row && value) { event.preventDefault(); visibility([row.dataset.hour], value); }
};
function panel(showGlobal) {
  $('week-editor').hidden = showGlobal;
  $('global-editor').hidden = !showGlobal;
  $('history-editor').hidden = true;
  historyField = null;
}
$('show-week').onclick = () => panel(false);
$('show-global').onclick = () => panel(true);
$('save-global').onclick = async () => {
  try {
    global = await request('/api/recap-placeholders', 'PUT', { revision: global.revision, lines: splitLines($('global-lines').value) });
    $('global-lines').value = global.lines.join('\n');
    renderHours();
    status('Global list saved.');
  } catch (error) { status(error.message); }
};
addEventListener('beforeunload', event => {
  if (pending.size || inFlight) { event.preventDefault(); event.returnValue = true; }
});
try { await request('/api/recap-auth'); await openEditor(); }
catch (error) { if (error.code !== 401) status(error.message); }
