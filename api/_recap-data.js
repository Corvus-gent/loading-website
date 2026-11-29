import { assignPlaceholders, effectiveLines } from '../recap/placeholders.js';
import { publicHour, validDate, weekFor, localHours } from '../recap/model.js';

export function emptyWeek(title = '') {
  return { title, goal: '', progress: null, days: {}, history: [], useOwnList: false, lines: [] };
}

export function migrateWeek(itinerary) {
  const week = emptyWeek(itinerary?.title);
  if (!itinerary) return week;
  week.goal = itinerary.goal ?? '';
  itinerary.days.forEach((day, index) => {
    const date = `2026-11-${23 + index}`;
    const hours = {};
    for (const event of day.events) {
      const hour = event.time.slice(0, 2);
      const previous = hours[hour]?.line;
      hours[hour] = { line: (previous ? previous + ' · ' : '') + event.text, visibility: 'private' };
    }
    week.days[date] = { title: day.title ?? '', hours };
  });
  return week;
}

export function filterWeek(week, global) {
  const lines = effectiveLines(week, global);
  return {
    title: week.title, goal: week.goal, progress: week.progress,
    days: Object.fromEntries(Object.entries(week.days).map(([date, day]) => {
      const placeholders = assignPlaceholders(day.hours, lines, date);
      return [date, {
        title: day.title,
        hours: Object.fromEntries(Object.entries(day.hours).map(([key, hour]) => [
          key, publicHour(hour, placeholders[key]),
        ])),
      }];
    })),
  };
}

function string(value, max) {
  if (typeof value !== 'string' || value.length > max) throw new Error('Invalid text.');
  return value.trim();
}

export function validateLines(value) {
  if (!Array.isArray(value) || value.length > 100) throw new Error('Use up to 100 lines.');
  return [...new Set(value.map(line => string(line, 160)).filter(Boolean))];
}

export function updateField(week, monday, field, value, timestamp) {
  const parts = field.split('/');
  let object = week;
  let key = parts[0];
  if (parts.length === 1 && ['title', 'goal', 'progress', 'useOwnList', 'lines'].includes(key)) {
    if (key === 'lines') value = validateLines(value);
    else if (key === 'useOwnList') {
      if (typeof value !== 'boolean') throw new Error('Invalid toggle.');
    } else if (key === 'progress') {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 100)) throw new Error('Invalid progress.');
    } else value = string(value, key === 'goal' ? 240 : 160);
  } else {
    const [date, hour, property] = parts;
    if (!validDate(date) || weekFor(date).monday !== monday) throw new Error('Invalid date.');
    const day = week.days[date] ??= { title: '', hours: {} };
    if (parts.length === 2 && hour === 'title') {
      object = day;
      key = 'title';
      value = string(value, 160);
    } else if (parts.length === 3 && ['line', 'visibility', 'reroll'].includes(property) && localHours(date).some(slot => slot.key === hour)) {
      object = day.hours[hour] ??= { line: '', visibility: 'private' };
      key = property;
      if (property === 'line') value = string(value, 480).replace(/[\r\n]+/g, ' ');
      else if (property === 'visibility' && !['public', 'private', 'placeholder'].includes(value)) throw new Error('Invalid visibility.');
      else if (property === 'reroll' && (!Number.isSafeInteger(value) || value < 0)) throw new Error('Invalid reroll.');
      if (property === 'visibility' && value === 'public' && !object.line) throw new Error('Enter a one-liner first.');
    } else throw new Error('Invalid field.');
  }
  const before = object[key] ?? (key === 'reroll' ? 0 : null);
  if (Object.is(before, value)) return;
  object[key] = value;
  week.history.push({ field, before, after: value, timestamp });
  if (key === 'line' && !value && object.visibility === 'public') {
    object.visibility = 'private';
    week.history.push({ field: field.replace(/\/line$/, '/visibility'), before: 'public', after: 'private', timestamp });
  }
  const counts = new Map();
  week.history = week.history.reverse().filter(entry => {
    const count = (counts.get(entry.field) ?? 0) + 1;
    counts.set(entry.field, count);
    return count <= 20;
  }).reverse();
}
