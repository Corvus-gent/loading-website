import assert from 'node:assert/strict';
import { createRecapHandler } from '../api/_recap.js';
import { emptyWeek, filterWeek, updateField } from '../api/_recap-data.js';
import { imageSvg } from '../api/_recap-render.js';
import { addDays, localHours, parsePath, weekFor } from '../recap/model.js';
import { assignPlaceholders, DEFAULT_LINES, effectiveLines } from '../recap/placeholders.js';

assert.equal(localHours('2026-03-29').length, 23);
assert.equal(parsePath('/recap/2026-03-29/02'), null);
const fall = localHours('2026-10-25');
assert.equal(fall.length, 25);
assert.deepEqual(fall.filter(slot => slot.key.startsWith('02')).map(slot => slot.timestamp), [
  '2026-10-25T00:00:00.000Z', '2026-10-25T01:00:00.000Z',
]);
assert.equal(parsePath('/recap/2026-10-25/02-2').hour, '02-2');
assert.equal(parsePath('/recap/2026/w48').monday, '2026-11-23');

const week = emptyWeek('A Corvus week');
const date = '2026-11-28';
const hidden = 'SECRET-private-entry-123';
const placeholderHidden = 'SECRET-placeholder-entry-123';
const write = (field, value) => updateField(week, '2026-11-23', field, value, '2026-11-28T22:00:00Z');
write(date + '/21/line', hidden);
write(date + '/22/line', placeholderHidden);
write(date + '/22/visibility', 'placeholder');
write(date + '/23/visibility', 'placeholder');
assert.deepEqual(filterWeek(week, DEFAULT_LINES).days[date].hours['21'], { status: 'private' });
const options = assignPlaceholders(week.days[date].hours, DEFAULT_LINES, date);
assert.deepEqual(options, assignPlaceholders(week.days[date].hours, DEFAULT_LINES, date));
assert.notEqual(options['22'], options['23']);
write('useOwnList', true);
write('lines', ['week-only']);
assert.equal(filterWeek(week, DEFAULT_LINES).days[date].hours['22'].line, 'week-only');
write('lines', []);
assert.deepEqual(effectiveLines(week, DEFAULT_LINES), DEFAULT_LINES);
assert.equal(filterWeek(week, DEFAULT_LINES).days[date].hours['22'].line, options['22']);

const handler = createRecapHandler({
  today: () => '2026-11-29', social: async () => null,
  authorized: () => false, readWeek: async () => ({ data: { week, revision: 0 } }),
  readGlobal: async () => ({ data: { lines: DEFAULT_LINES } }), snapshot: async () => null,
});
async function request(recap, period, method = 'GET', serve = handler) {
  const result = {};
  const res = {
    setHeader(key, value) { result[key] = value; },
    status(code) { result.code = code; return this; },
    json(value) { result.body = value; return this; },
    send(value) { result.body = value; return this; },
    end() { return this; },
  };
  await serve({ query: { recap, period }, method, headers: { origin: 'https://corvus.gent' } }, res);
  return result;
}

assert.equal((await request('auth')).code, 401);
assert.equal((await request('edit', '2026/w48')).code, 401);
assert.equal((await request('edit', '2026/w48', 'PUT')).code, 401);
assert.equal((await request('placeholders')).code, 401);

for (const [mode, period] of [['json', '2026/w48'], ['page', date], ['page', date + '/21'], ['page', date + '/22']]) {
  const result = await request(mode, period);
  assert.equal(result.code, 200);
  const body = JSON.stringify(result.body);
  assert(!body.includes(hidden));
  assert(!body.includes(placeholderHidden));
  assert(!body.includes('history'));
}
const projected = filterWeek(week, DEFAULT_LINES);
const svg = imageSvg({ route: parsePath('/recap/' + date + '/22'), week: projected, addDays, weekFor });
assert(!svg.includes(placeholderHidden));
assert(svg.includes(options['22'].replaceAll('>', '&gt;')));
const og = await request('image', date + '/22');
assert.equal(og['Content-Type'], 'image/png');
assert.equal(og.body.subarray(1, 4).toString(), 'PNG');
assert.match((await request('page', '2026-10-25/02')).body, /href="\/recap\/2026-10-25\/02-2" rel="next"/);
const spring = createRecapHandler({
  today: () => '2026-03-29', readWeek: async () => ({ data: { week: emptyWeek() } }),
  readGlobal: async () => ({ data: { lines: DEFAULT_LINES } }), snapshot: async () => null,
});
assert.match((await request('page', '2026-03-29/01', 'GET', spring)).body, /href="\/recap\/2026-03-29\/03" rel="next"/);
console.log('Recap auth, privacy, HTML, API, OG, deterministic placeholders, override/fallback and DST passed.');

const home = (await request('page')).body;
assert.match(home, /href="\/recap\/2026\/w40"/);
assert.doesNotMatch(home, /href="\/recap\/2026\/w39"/);
for (const period of ['2026/w39', '2026-09-27', '2026-09-27/23']) {
  assert.match((await request('page', period)).body, /Work in progress/);
  assert.equal((await request('json', period)).body.status, 'wip');
}
assert.doesNotMatch((await request('page', '2026/w40')).body, /Work in progress/);
const { periodActivity } = await import('../recap/analysis.js');
const snapshot = { config: { repo: 'fixture' }, githubVerifiedAt: '2026-11-29T10:05:00Z',
  updated: '2026-12-01T10:00:00Z', commits: [], prs: [] };
assert.equal(periodActivity(snapshot, '2026-11-29', '2026-11-30').commits, 0);
assert.equal(periodActivity(snapshot, '2026-11-30', '2026-12-01'), null);
console.log('Rolling archive, WIP deep links and verified zero activity passed.');

const storageOut = createRecapHandler({
  today: () => '2026-11-29', readWeek: async () => { throw Error('offline'); },
  readGlobal: async () => ({ data: { lines: DEFAULT_LINES } }), snapshot: async () => snapshot,
  social: async () => null,
});
assert.match((await request('page', '2026/w48', 'GET', storageOut)).body, /<dt>Commits<\/dt><dd>0<\/dd>/);
assert.doesNotMatch((await request('page', date + '/21', 'GET', storageOut)).body, /Hour analysis/);
assert.equal((await request('json', '2026/w48', 'GET', storageOut)).code, 503);
