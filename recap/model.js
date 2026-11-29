const dateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
});
const iso = date => date.toISOString().slice(0, 10);
export const addDays = (date, days) => iso(new Date(Date.parse(date) + days * 86400000));
export function validDate(date) {
  const timestamp = Date.parse(date);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(timestamp) && iso(new Date(timestamp)) === date;
}
export function weekFor(date) {
  const day = new Date(date).getUTCDay() || 7;
  const monday = addDays(date, 1 - day);
  const year = addDays(monday, 3).slice(0, 4);
  const jan4 = year + '-01-04';
  const first = addDays(jan4, 1 - (new Date(jan4).getUTCDay() || 7));
  const week = 1 + (Date.parse(monday) - Date.parse(first)) / 604800000;
  return { monday, path: `/recap/${year}/w${String(week).padStart(2, '0')}` };
}
// Include the current ISO week and the eight full weeks before it.
export const archiveStart = today => addDays(weekFor(today).monday, -8 * 7);

export function localHours(date) {
  const seen = new Set();
  const slots = [];
  const midnight = Date.parse(date);
  for (let h = -3; h < 25; h++) {
    const instant = new Date(midnight + h * 3600000);
    const parts = Object.fromEntries(dateParts.formatToParts(instant).map(({ type, value }) => [type, value]));
    if (`${parts.year}-${parts.month}-${parts.day}` !== date) continue;
    const label = parts.hour;
    const key = seen.has(label) ? label + '-2' : label;
    seen.add(label);
    slots.push({ key, label: label + ':00' + (key.endsWith('-2') ? ' CET' : ''), timestamp: instant.toISOString() });
  }
  if (slots.length === 25) {
    const repeated = slots.find(slot => slot.key.endsWith('-2'));
    slots.find(slot => slot.key === repeated.key.slice(0, 2)).label += ' CEST';
  }
  return slots;
}
export function parsePath(path) {
  const match = /^\/recap\/(\d{4})(?:\/w(\d{2}))$/.exec(path);
  if (match) {
    const first = weekFor(match[1] + '-01-04').monday;
    const monday = addDays(first, (Number(match[2]) - 1) * 7);
    return weekFor(monday).path === path ? { path, monday, kind: 'week' } : null;
  }
  const day = /^\/recap\/(\d{4}-\d{2}-\d{2})(?:\/(\d{2}(?:-2)?))?$/.exec(path);
  if (!day || !validDate(day[1])) return null;
  const [, date, hour] = day;
  if (hour && !localHours(date).some(slot => slot.key === hour)) return null;
  return { path, date, hour, monday: weekFor(date).monday, kind: hour ? 'hour' : 'day' };
}

export function publicHour(hour, placeholder) {
  if (hour?.visibility === "placeholder" && placeholder) return { status: "placeholder", line: placeholder };
  if (!hour?.line) return { status: 'empty' };
  return hour.visibility === 'public' ? { status: 'public', line: hour.line } : { status: 'private' };
}

export const brusselsDate = (now = new Date()) => {
  const parts = Object.fromEntries(dateParts.formatToParts(now).map(({type, value}) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
