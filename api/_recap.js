import {decoratePage} from '../lib/site/page.js';
import { readRecord, writeRecord } from './_week-store.js';
import { authorized, login } from './_recap-auth.js';
import { addDays, archiveStart, brusselsDate, parsePath, weekFor } from '../recap/model.js';
import { DEFAULT_LINES, effectiveLines, tagline } from '../recap/placeholders.js';
import { emptyWeek, filterWeek, migrateWeek, updateField, validateLines } from './_recap-data.js';
import { renderPage, image } from './_recap-render.js';

async function readWeek(monday) {
  const record = await readRecord('recap-' + monday);
  if (!record.data && monday === '2026-11-23') {
    const old = await readRecord('2026-W48');
    if (old.data?.itinerary) record.data = { revision: 0, week: migrateWeek(old.data.itinerary) };
  }
  return { ...record, data: record.data ?? { revision: 0, week: emptyWeek() } };
}

const okOrigin = req => req.headers.origin === 'https://corvus.gent';
const readGlobal = async () => {
  const { data, etag } = await readRecord('recap-placeholders');
  return { etag, data: data ?? { revision: 0, lines: DEFAULT_LINES } };
};
const mutation = req => req.headers['content-type']?.split(';')[0] === 'application/json' && okOrigin(req);

let socialCache;
async function githubSocial() {
  if (socialCache?.until > Date.now()) return socialCache.result;
  const getCount = async (path, key) => {
    try {
      const response = await fetch('https://api.github.com/' + path, {
        headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(1800),
      });
      const value = response.ok && (await response.json())[key];
      return Number.isSafeInteger(value) && value >= 0 ? value : null;
    } catch { return null; }
  };
  const result = Promise.all([
    getCount('repos/Corvus-gent/loading-website', 'stargazers_count'),
    getCount('users/gabe-maxxing', 'followers'),
  ]).then(([stars, followers]) => {
    if (stars == null || followers == null) socialCache.until = Date.now() + 30000;
    return { stars, followers };
  });
  socialCache = { result, until: Date.now() + 300000 };
  return result;
}
export function createRecapHandler(deps = {}) {
  const isOwner = deps.authorized ?? authorized;
  const loadWeek = deps.readWeek ?? readWeek;
  const loadGlobal = deps.readGlobal ?? readGlobal;
  const save = deps.writeRecord ?? writeRecord;
  const loadSocial = deps.social ?? githubSocial;
  const loadSnapshot = deps.snapshot ?? (async () => (await import('./_build-stats.js')).read());
  return async function recap(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const mode = req.query.recap;
    if (['auth', 'edit', 'placeholders'].includes(mode)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (mode === 'auth') {
        if (req.method === 'GET') return res.status(isOwner(req) ? 200 : 401).json({ authenticated: isOwner(req) });
        if (req.method !== 'POST' || !mutation(req)) return res.status(403).end();
        return login(req, res);
      }
      if (!isOwner(req)) return res.status(401).json({ error: 'Owner login required.' });
      if (mode === 'placeholders') {
        const { data, etag } = await loadGlobal();
        if (req.method === 'GET') return res.status(200).json(data);
        if (req.method !== 'PUT' || !mutation(req)) return res.status(403).end();
        let lines;
        try { lines = validateLines(req.body?.lines); }
        catch (error) { return res.status(400).json({ error: error.message }); }
        const next = { revision: data.revision + 1, lines };
        if (!lines.length) return res.status(400).json({ error: 'Keep at least one global placeholder.' });
        if (req.body.revision !== data.revision || !await save('recap-placeholders', next, etag)) return res.status(409).end();
        return res.status(200).json(next);
      }
      const route = parsePath('/recap/' + req.query.period);
      if (route?.kind !== 'week') return res.status(404).end();
      const { data, etag } = await loadWeek(route.monday);
      if (req.method === 'GET') return res.status(200).json(data);
      if (req.method !== 'PUT' || !mutation(req)) return res.status(403).end();
      const { revision, changes } = req.body || {};
      if (revision !== data.revision) return res.status(409).end();
      if (!Array.isArray(changes) || !changes.length || changes.length > 200) return res.status(400).end();
      const next = { revision: data.revision + 1, week: structuredClone(data.week) };
      const timestamp = new Date().toISOString();
      try {
        for (const { field, value } of changes) {
          if (typeof field !== 'string' || field.length > 40) throw new Error('Invalid field.');
          updateField(next.week, route.monday, field, value, timestamp);
        }
      } catch (error) { return res.status(400).json({ error: error.message }); }
      if (!await save('recap-' + route.monday, next, etag)) return res.status(409).end();
      return res.status(200).json(next);
    }

    if (!['GET', 'HEAD'].includes(req.method)) return res.status(405).end();
    const path = '/recap' + (req.query.period ? '/' + req.query.period : '');
    const home = path === '/recap';
    const route = home ? null : parsePath(path);
    if (!home && !route) return res.status(404).send('Recap not found.');
    const now = (deps.today ?? brusselsDate)();
    const archived = Boolean(route && route.monday < archiveStart(now));
    let data = { week: emptyWeek() }, global = DEFAULT_LINES, notesUnavailable = false;
    if (route && !archived) {
      try {
        const [record, settings] = await Promise.all([loadWeek(route.monday), loadGlobal()]);
        data = record.data;
        global = settings.data.lines;
      } catch {
        // Public Git figures are independent of the private editorial store.
        notesUnavailable = true;
        if (mode === 'json') return res.status(503).json({ error: 'Recap notes temporarily unavailable.' });
      }
    }
    const week = filterWeek(data.week, global);
    const line = tagline(effectiveLines(data.week, global), home ? now : route.monday);
    if (mode === 'json') return res.status(200).json({ week, tagline: line, ...(archived ? { status: 'wip' } : {}) });
    const [snapshot, social] = await Promise.all([
      mode === 'image' || !route || archived ? null : loadSnapshot().catch(() => null),
      mode === 'page' && !archived && route?.kind === 'week' ? loadSocial().catch(() => null) : null,
    ]);
    const model = { route, archived, notesUnavailable, week, line, snapshot, social, now, addDays, weekFor };
    if (mode === 'image') {
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(await image(model));
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(decoratePage(renderPage(model)));
  };
}

export default createRecapHandler();
