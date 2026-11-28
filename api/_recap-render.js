import { localHours } from '../recap/model.js';
import { dayAnalysis, periodActivity, streak } from '../recap/analysis.js';

const origin = 'https://corvus.gent';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (path, label, attrs = '') => `<a href="${esc(path)}" ${attrs}>${esc(label)}</a>`;
const label = date => new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));
const datePath = date => '/recap/' + date;
const hourPath = (date, slot) => datePath(date) + '/' + slot;
const entryText = entry => ({ private: '🔒', empty: '🔒 — no entry', public: '🔓 ' + (entry?.line ?? ''), placeholder: '🔒 ' + (entry?.line ?? '') })[entry?.status ?? 'empty'];
const count = value => value == null ? 'no data' : new Intl.NumberFormat('en-GB').format(value);
const lines = activity => {
  const { added, removed } = activity ?? {};
  return `<section class="line-total" aria-label="Lines changed"><strong>Lines changed</strong>
    <b>${count(added == null || removed == null ? null : added + removed)}</b>
    <span><span class="added">${added == null ? 'no data' : '+' + count(added)}</span> added ·
    <span class="removed">${removed == null ? 'no data' : '−' + count(removed)}</span> removed</span></section>`;
};
function socialStats(social) {
  return `<p class="muted github-social">${link('https://github.com/Corvus-gent/loading-website/stargazers', '★ ' + count(social?.stars) + ' repo stars')}
    · ${link('https://github.com/gabe-maxxing?tab=followers', count(social?.followers) + ' GitHub followers')}
    · current totals</p>`;
}
const stats = activity => activity ?
  `<dl><div><dt>Commits</dt><dd>${count(activity.commits)}</dd></div><div><dt>PRs merged</dt><dd>${count(activity.prs)}</dd></div><div><dt>Files changed</dt><dd>${count(activity.files)}</dd></div><div><dt>Repositories</dt><dd>${esc(activity.repos.join(', ') || '—')}</dd></div></dl>` : '<p>no data</p>';
const delta = (a, b) => a == null || b == null ? 'no data' : (a > b ? '+' : '') + (a - b);
const sum = a => (a?.commits ?? 0) + (a?.prs ?? 0);
const peak = (rows, value) => rows.filter(row => value(row) > 0).sort((a, b) => value(b) - value(a))[0];

function meta({ route, week, line }) {
  if (!route) return { title: 'Corvus recaps', description: line };
  if (route.kind === 'week') return { title: week.title || 'Week of ' + label(route.monday), description: week.goal || line };
  const day = week.days[route.date];
  if (route.kind === 'day') return { title: day?.title || label(route.date), description: 'Day recap · ' + label(route.date) };
  const hour = localHours(route.date).find(slot => slot.key === route.hour);
  return { title: hour.label + ' · ' + label(route.date), description: entryText(day?.hours?.[route.hour]) };
}

function navigation(previous, next) {
  return `<nav class="arrows" aria-label="Adjacent periods">${link(previous, '← Previous', 'rel="prev"')}${link(next, 'Next →', 'rel="next"')}</nav>`;
}

function hourAdjacent(route, direction, addDays) {
  const slots = localHours(route.date);
  const position = slots.findIndex(slot => slot.key === route.hour) + direction;
  if (slots[position]) return hourPath(route.date, slots[position].key);
  const date = addDays(route.date, direction);
  return hourPath(date, (direction < 0 ? localHours(date).at(-1) : localHours(date)[0]).key);
}

function weekBody({ route, week, line, snapshot, social, addDays, weekFor }) {
  const dates = Array.from({ length: 7 }, (_, index) => addDays(route.monday, index));
  const days = dates.map(date => dayAnalysis(date, week.days[date], snapshot));
  const measured = days.some(day => day.activity || day.slots.some(slot => slot.active));
  const busiestDay = peak(days, day => sum(day.activity) + day.slots.filter(slot => slot.entry.status === 'public').length);
  const busiestHour = peak(days.flatMap(day => day.slots.map(slot => ({ ...slot, date: day.date }))), slot => sum(slot.activity) + Number(slot.entry.status === 'public'));
  const total = periodActivity(snapshot, route.monday, addDays(route.monday, 7));
  const previous = periodActivity(snapshot, addDays(route.monday, -7), route.monday);
  return `${lines(total)}${socialStats(social)}<p class="tagline">${esc(line)}</p><p><strong>Goal</strong> ${esc(week.goal || '—')}</p>
  <p><strong>Progress</strong> ${week.progress == null ? 'no data' : week.progress + '%'} ${week.progress == null ? '' : `<progress max="100" value="${week.progress}"></progress>`}</p>
  <h2>Week analysis</h2>${stats(total)}
  <p>Busiest day · ${busiestDay ? link(datePath(busiestDay.date), label(busiestDay.date)) : 'no data'}</p>
  <p>Busiest hour · ${busiestHour ? link(hourPath(busiestHour.date, busiestHour.key), busiestHour.label + ' · ' + busiestHour.date) : 'no data'}</p>
  <p>Longest streak · ${measured ? streak(days) + ' active days' : 'no data'}</p>
  <p>Top projects · ${esc(total?.repos.join(', ') || 'no data')}</p>
  <p>Change vs last week · ${delta(total?.commits, previous?.commits)} commits · ${delta(total?.prs, previous?.prs)} merged PRs</p>
  <h2>Days</h2><ul>${dates.map(date => `<li>${link(datePath(date), week.days[date]?.title || label(date))}</li>`).join('')}</ul>
  ${navigation(weekFor(addDays(route.monday, -7)).path, weekFor(addDays(route.monday, 7)).path)}`;
}

function dayBody({ route, week, snapshot, addDays }) {
  const current = dayAnalysis(route.date, week.days[route.date], snapshot);
  const prior = addDays(route.date, -1);
  const previous = dayAnalysis(prior, null, snapshot);
  return `${lines(current.activity)}<h2>Day analysis</h2>${stats(current.activity)}
  <p>Top repositories · ${esc(current.activity?.repos.join(', ') || 'no data')}</p>
  <p>Change vs ${link(datePath(prior), 'previous day')} · ${delta(current.activity?.commits, previous.activity?.commits)} commits · ${delta(current.activity?.prs, previous.activity?.prs)} merged PRs</p>
  <p>Focus blocks · ${current.blocks.length ? current.blocks.map(block => esc(`${block.first}–${block.last} (${block.hours} hours)`)).join(', ') : current.activity || current.slots.some(slot => slot.active) ? 'none recorded' : 'no data'}</p>
  <h2>Activity by hour</h2><div class="hours">${current.slots.map(slot =>
    `<div class="cell ${slot.active ? 'active' : ''}">${link(hourPath(route.date, slot.key), slot.label)} <span>${esc(entryText(slot.entry))}</span></div>`).join('')}</div>
  ${navigation(datePath(prior), datePath(addDays(route.date, 1)))}`;
}

function hourBody({ route, week, snapshot, addDays }) {
  const slot = dayAnalysis(route.date, week.days[route.date], snapshot).slots.find(item => item.key === route.hour);
  const canShowStats = ['public', 'empty'].includes(slot.entry.status);
  return `<p class="tagline">${esc(entryText(slot.entry))}</p>${canShowStats ? lines(slot.activity) + '<h2>Hour analysis</h2>' + stats(slot.activity) : ''}
  ${navigation(hourAdjacent(route, -1, addDays), hourAdjacent(route, 1, addDays))}`;
}

export function renderPage(model) {
  const { route, weekFor, now } = model;
  const { title, description } = meta(model);
  const path = route?.path || '/recap';
  const imagePath = '/api/recap-og' + (route ? '?period=' + encodeURIComponent(path.slice(7)) : '');
  const crumb = [link('/recap', 'Recaps')];
  if (route) crumb.push(link(weekFor(route.monday).path, 'Week'));
  if (route?.date) crumb.push(link(datePath(route.date), 'Day'));
  if (route?.hour) crumb.push('<span aria-current="page">Hour</span>');
  const body = !route ? `<p class="tagline">${esc(model.line)}</p><ul><li>${link(weekFor(now).path, 'Current week')}</li><li>${link(datePath(now), 'Today')}</li><li>${link('/recap/2026/w48', 'Week 48 · 2026')}</li></ul>`
    : ({ week: weekBody, day: dayBody, hour: hourBody })[route.kind](model);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)} | Corvus</title><meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${origin + path}"><meta property="og:url" content="${origin + path}">
  <meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(origin + imagePath)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <link rel="stylesheet" href="/recap/recap.css"><script type="module" src="/recap/navigation.js"></script></head>
  <body><main><nav class="breadcrumbs" aria-label="Breadcrumb">${crumb.join(' <span aria-hidden="true">›</span> ')}</nav>
  <h1>${esc(title)}</h1><p class="muted">Europe/Brussels${model.snapshot?.config?.repo ? ' · GitHub metrics cover ' + esc(model.snapshot.config.repo) : ''}</p>
  ${body}<p>${link("/recap/chat" + (route ? "?period=" + encodeURIComponent(path.slice(7)) : ""), "Open Shared Brain Chat")}</p><footer>${link('/support', '> sudo support corvus  // goal: €1,000')}</footer></main></body></html>`;
}

export function imageSvg(model) {
  const { title, description } = meta(model);
  const rows = (value, width, max) => {
    const lines = [''];
    for (const word of [...value].join('').split(/\s+/).flatMap(word => word.match(new RegExp('.{1,' + width + '}', 'gu')) || [])) {
      const last = lines.at(-1);
      if (last.length + word.length + 1 > width && last) lines.push(word);
      else lines[lines.length - 1] = (last ? last + ' ' : '') + word;
    }
    return lines.slice(0, max).map((line, index) => ({ line: line + (index === max - 1 && lines.length > max ? '…' : ''), index }));
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#080d09"/><rect x="34" y="34" width="1132" height="562" rx="16" fill="none" stroke="#407b51"/>
  <g font-family="monospace"><text x="77" y="105" fill="#8dff9b" font-size="28">&gt; corvus / recap</text>
  ${rows(title, 38, 3).map(({ line, index }) => `<text x="77" y="${200 + index * 55}" fill="#f2fff3" font-size="43">${esc(line)}</text>`).join('')}
  ${rows(description, 62, 4).map(({ line, index }) => `<text x="77" y="${390 + index * 40}" fill="#8dff9b" font-size="25">${esc(line)}</text>`).join('')}</g></svg>`;
}

export async function image(model) {
  const { default: sharp } = await import('sharp');
  return sharp(Buffer.from(imageSvg(model))).png().toBuffer();
}
