import { DAYS, DATES, INITIAL } from './itinerary.js';

const [, , date, hour] = location.pathname.split('/');
const dayIndex = DATES.indexOf(date);
const page = document.querySelector('.week-page');
const detail = document.getElementById('week-detail');
const heading = page.querySelector('h1');
const intro = page.querySelector('.site-lead');
const goal = document.getElementById('week-goal');
const dayPath = d => `/week/${d}`;
const hourPath = (d, h) => `${dayPath(d)}/${h}`;
const dayLabel = d => new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'
}).format(new Date(d));

function element(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function eventsList(events, d, linkHours) {
  const list = element('ol', '', { class: 'week-timeline' });
  for (const { time, text } of events) {
    const item = element('li');
    const clock = element('time', time, { datetime: `${d}T${time}` });
    if (linkHours) {
      const link = element('a', '', { href: hourPath(d, time.slice(0, 2)) });
      link.append(clock);
      item.append(link);
    } else item.append(clock);
    item.append(element('span', text));
    list.append(item);
  }
  return list;
}

function showGoal(value) {
  goal.hidden = !value;
  goal.textContent = value ? `Goal · ${value}` : '';
}

function renderOverview(itinerary) {
  heading.textContent = itinerary.title;
  intro.textContent = itinerary.intro;
  showGoal(itinerary.goal);
  itinerary.days.forEach(({ title, goal: dayGoal, route, note, events }, index) => {
    const article = document.getElementById(DAYS[index]);
    const d = DATES[index];
    article.querySelector('h2').replaceChildren(element('a', title || dayLabel(d), { href: dayPath(d) }));
    article.querySelector('.week-route').textContent = [route, dayGoal && `Goal · ${dayGoal}`].filter(Boolean).join(' · ');
    article.querySelector('.week-note').textContent = note;
    article.querySelector('.week-timeline').replaceWith(eventsList(events, d, true));
  });
}

function codeSummary(metrics) {
  if (!metrics) return 'Code metrics are unavailable for this period.';
  const fmt = new Intl.NumberFormat('en-GB');
  const { commits, additions, deletions, prs_merged, repo_count } = metrics;
  return `${fmt.format(commits)} commits across ${fmt.format(repo_count)} repositories. ${fmt.format(prs_merged)} pull requests merged. ${fmt.format(additions)} lines added and ${fmt.format(deletions)} removed.`;
}

function renderDetail(itinerary, stats) {
  const day = itinerary.days[dayIndex];
  const title = day.title || dayLabel(date);
  heading.textContent = hour ? `${hour}:00 · ${title}` : title;
  document.title = `${heading.textContent} | Corvus recap`;
  intro.textContent = hour ? `${dayLabel(date)} · Europe/Brussels` : [dayLabel(date), day.route].filter(Boolean).join(' · ');
  showGoal(day.goal);
  const nav = element('nav', '', { class: 'week-breadcrumbs', 'aria-label': 'Recap navigation' });
  nav.append(element('a', 'Week recap', { href: '/week' }));
  if (hour) nav.append(element('a', 'Day recap', { href: dayPath(date) }));
  detail.replaceChildren(nav);
  if (hour) {
    const entries = day.events.filter(event => event.time.startsWith(hour + ':'));
    detail.append(element('h2', 'Hourly log'));
    detail.append(entries.length ? eventsList(entries, date, false) : element('p', 'No entry for this hour.'));
    const hourlyMetrics = stats?.hours?.[date];
    const metrics = hourlyMetrics ? hourlyMetrics[hour] ?? {
      commits: 0, additions: 0, deletions: 0, prs_merged: 0, repo_count: 0
    } : null;
    detail.append(element('h2', 'Code activity'), element('p', codeSummary(metrics)));
    const hourIndex = dayIndex * 24 + Number(hour);
    for (const [offset, label] of [[-1, 'Previous hour'], [1, 'Next hour']]) {
      const index = hourIndex + offset;
      const adjacent = DATES[Math.floor(index / 24)];
      if (adjacent) nav.append(element('a', label, { href: hourPath(adjacent, String(index % 24).padStart(2, '0')) }));
    }
    return;
  }
  if (day.note) detail.append(element('p', day.note));
  detail.append(element('h2', 'Code activity'), element('p', codeSummary(stats?.days?.[date])));
  detail.append(element('h2', 'Timeline'), eventsList(day.events, date, true));
  const loggedHours = new Set(day.events.map(event => event.time.slice(0, 2)));
  detail.append(element('p', `${day.events.length} entries across ${loggedHours.size} hours.`));
  const hours = element('nav', '', { class: 'week-hours', 'aria-label': 'All hours for this day' });
  for (let i = 0; i < 24; i++) {
    const h = String(i).padStart(2, '0');
    const link = element('a', `${h}:00`, { href: hourPath(date, h) });
    if (loggedHours.has(h)) {
      link.dataset.logged = '';
      link.setAttribute('aria-label', `${h}:00, has entries`);
    }
    hours.append(link);
  }
  detail.append(hours);
}

if (dayIndex >= 0) {
  detail.hidden = false;
  for (const node of page.querySelectorAll('.week-stats, .week-day')) node.hidden = true;
}
const render = dayIndex >= 0 ? renderDetail : renderOverview;
render(INITIAL);
const read = async path => {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};
const [record, stats] = await Promise.allSettled([
  read('/api/week'),
  dayIndex >= 0 ? read('/week/stats.json') : Promise.resolve(null)
]);
render(record.value?.itinerary ?? INITIAL, stats.value);
if (record.status === 'rejected') document.getElementById('week-offline').hidden = false;
