// The eye on /middenstrook: counts this visit anonymously and opens the numbers on click.
// See api/_middenstrook-visits.js for what is (and is not) stored.
const api = '/api/stats?middenstrookVisits=1';
const send = (event, keepalive = false) => fetch(api, {
  method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({event}), keepalive, credentials: 'omit',
}).catch(() => {});

if (!navigator.webdriver && document.visibilityState !== 'prerender') send('view');
document.querySelector('[data-research]')?.addEventListener('click', () => send('research', true));

const eye = document.getElementById('eye');
const panel = document.getElementById('eye-panel');
const fmt = n => new Intl.NumberFormat('en').format(n);
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; };
let stats = null, measuredAt = 0, expiry;

function render(s) {
  const top = Math.max(1, ...s.week.map(([, n]) => n));
  const week = el('div', null, 'eye-week');
  for (const [day, n] of s.week) {
    const bar = el('i');
    bar.style.height = Math.max(4, Math.round(n / top * 100)) + '%';
    bar.title = `${new Date(day + 'T12:00:00Z').toLocaleDateString('en', {weekday: 'short', day: 'numeric', month: 'short'})}: ${plural(n, 'person', 'people')}`;
    week.append(bar);
  }
  panel.replaceChildren(
    el('b', fmt(s.people), 'eye-big'),
    el('span', s.people === 1 ? 'person has driven by' : 'people have driven by'),
    el('p', `${fmt(s.today)} today · ${plural(s.views, 'view', 'views')} · ${fmt(s.research.people)} opened the research room`),
    week,
    el('small', 'Last 7 days · measured ' + new Date(measuredAt).toLocaleTimeString() + ' · anonymous'),
  );
}

function toggle(open = eye.getAttribute('aria-expanded') !== 'true') {
  eye.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
  if (!open || (stats && Date.now() - measuredAt < 60000)) return;
  panel.replaceChildren(el('span', 'counting…'));
  fetch(api, {credentials: 'omit'})
    .then(r => {
      if (!r.ok) throw Error(String(r.status));
      measuredAt = Date.parse(r.headers.get('X-Snapshot-Time')) || Date.now();
      return r.json();
    })
    .then(s => {
      clearTimeout(expiry);
      const remaining = measuredAt + 60000 - Date.now();
      if (remaining <= 0) throw Error('expired');
      stats = s;
      render(s);
      expiry = setTimeout(() => {
        stats = null;
        panel.replaceChildren(el('span', 'Count expired. Reopen the eye to refresh.'));
      }, remaining);
    })
    .catch(() => panel.replaceChildren(el('span', 'The eye is closed right now. Try again later.')));
}

eye?.addEventListener('click', () => toggle());
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { toggle(false); eye.focus(); } });
document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !eye.contains(e.target)) toggle(false); });
