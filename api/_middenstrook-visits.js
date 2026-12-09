// Anonymous visitor counter for /middenstrook, opened by the eye on that page.
// Redis keeps only counters and HyperLogLog sketches. A sketch can estimate how many
// different visitors it saw but cannot return any of them: no IP, hash, cookie or
// request header is stored. Abuse limits are global minute buckets, as in _visitor-counts.js.
import crypto from 'node:crypto';
import {redis, connected} from './_redis.js';
import {ORIGINS, dailyIPHash, serverSecret} from './_privacy.js';
import {countDay} from './_visitor-counts.js';

const P = 'middenstrook:';
const KEEP = String(400 * 86400);
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly|whatsapp|telegram|discord/i;
const record = `
 local n=redis.call('INCR',KEYS[1]);redis.call('EXPIRE',KEYS[1],120)
 if n>3000 then return 0 end
 if ARGV[1]=='view' then
  redis.call('INCR',KEYS[2])
  redis.call('INCR',KEYS[3]);redis.call('EXPIRE',KEYS[3],ARGV[4])
  redis.call('PFADD',KEYS[4],ARGV[2])
  redis.call('PFADD',KEYS[5],ARGV[3]);redis.call('EXPIRE',KEYS[5],ARGV[4])
 else
  redis.call('INCR',KEYS[6])
  redis.call('PFADD',KEYS[7],ARGV[2])
 end
 return 1`;

const address = req => String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
// Goes into a sketch only; never written anywhere it can be read back.
const visitor = req => crypto.createHmac('sha256', serverSecret()).update('middenstrook:people:v1:' + address(req)).digest('hex');

export async function visitStats(store = redis, at = Date.now()) {
  const days = Array.from({length: 7}, (_, i) => countDay(at - (6 - i) * 86400000));
  const [views, people, clicks, researchers, ...week] = await Promise.all([
    store(['GET', P + 'views:all']), store(['PFCOUNT', P + 'people:all']),
    store(['GET', P + 'research:clicks']), store(['PFCOUNT', P + 'research:people']),
    ...days.map(day => store(['PFCOUNT', P + 'people:' + day])),
  ]);
  const n = v => Number(v || 0);
  return {
    people: n(people), today: n(week.at(-1)), views: n(views),
    research: {people: n(researchers), clicks: n(clicks)},
    week: days.map((day, i) => [day, n(week[i])]),
  };
}

export function createVisitsHandler({store = redis, ready = connected, now = Date.now} = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!ready()) return res.status(503).json({error: 'count unavailable'});
    if (req.method === 'GET') {
      try {
        const stats = await visitStats(store, now());
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
        return res.status(200).json(stats);
      } catch { return res.status(503).json({error: 'count unavailable'}); }
    }
    if (req.method !== 'POST') return res.status(405).json({error: 'method'});
    if (!ORIGINS.includes(req.headers.origin || '')) return res.status(403).json({error: 'origin'});
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => k !== 'event') || !['view', 'research'].includes(body.event))
      return res.status(400).json({error: 'invalid event'});
    if (BOTS.test(req.headers['user-agent'] || '')) return res.status(204).end();
    const at = now(), day = countDay(at);
    try {
      const ok = await store(['EVAL', record, '7', `${P}limit:${Math.floor(at / 60000)}`, P + 'views:all', P + 'views:' + day,
        P + 'people:all', P + 'people:' + day, P + 'research:clicks', P + 'research:people',
        body.event, visitor(req), dailyIPHash(req, 'middenstrook', new Date(at)), KEEP]);
      if (!ok) { res.setHeader('Retry-After', '60'); return res.status(429).json({error: 'busy'}); }
      return res.status(204).end();
    } catch { return res.status(503).json({error: 'count unavailable'}); }
  };
}

export default createVisitsHandler();
