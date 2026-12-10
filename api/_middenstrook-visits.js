// Anonymous visitor counter for /middenstrook, opened by the eye on that page.
// Redis keeps only counters and HyperLogLog sketches. A sketch can estimate how many
// different visitors it saw but cannot return any of them: no IP, hash, cookie or
// request header is stored. Abuse limits are global minute buckets, as in _visitor-counts.js.
import crypto from 'node:crypto';
import {redis, connected} from './_redis.js';
import {ORIGINS, dailyIPHash, serverSecret} from './_privacy.js';
import {countDay} from './_visitor-counts.js';

import {waitUntil} from '@vercel/functions';
import {statsFromFields, weekDays, publishedSnapshot, publishSnapshot, blobEnabled} from './_eye-snapshot.js';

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

// Redis serializes the cache check and the small aggregate read. Concurrent
// instances receive the same result and only the first refreshes the window.
const readWindow = `
 local cached=redis.call('GET',KEYS[1])
 if cached then return {0,cached} end
 local values={ARGV[1]}
 for i=2,#KEYS do
   local command='PFCOUNT'
   if i==2 or i==4 then command='GET' end
   values[#values+1]=tostring(redis.call(command,KEYS[i]) or 0)
 end
 local packed=table.concat(values,',')
 redis.call('SET',KEYS[1],packed,'EX',30)
 return {1,packed}`;

async function readStats(store, at) {
  const days = weekDays(at);
  const keys = [P + 'eye:v1:' + days[6], P+'views:all', P+'people:all',
    P+'research:clicks', P+'research:people', ...days.map(day => P+'people:'+day)];
  const [fresh, packed] = await store(['EVAL', readWindow, String(keys.length), ...keys, String(at)]);
  return {fresh:Number(fresh) === 1, fields:packed.split(',').map(Number)};
}

export async function visitStats(store = redis, at = Date.now()) {
  return statsFromFields((await readStats(store, at)).fields);
}

export function createVisitsHandler({store = redis, ready = connected, now = Date.now,
  archive = blobEnabled, load = publishedSnapshot, save = publishSnapshot, enqueue = waitUntil} = {}) {
  let pending, last;
  async function snapshot() {
    if (!ready()) throw Error('storage unavailable');
    const result = await readStats(store, now());
    last = result.fields;
    if (result.fresh && archive()) enqueue(save(last).catch(() => console.warn('eye snapshot publish failed')));
    return last;
  }
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      let fields;
      try {
        pending ??= snapshot().finally(() => { pending = undefined; });
        fields = await pending;
      } catch {
        fields = last;
        if ((!fields || now()-fields[0] >= 60000) && archive()) {
          fields = await load().then(result => result?.fields).catch(() => null);
        }
      }
      const age = fields ? Math.max(0, Math.ceil((now()-fields[0])/1000)) : Infinity;
      if (age >= 60) return res.status(503).json({error:'count unavailable'});
      res.setHeader('X-Snapshot-Time', new Date(fields[0]).toISOString());
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage='+Math.min(30,60-age));
      return res.status(200).json(statsFromFields(fields));
    }
    if (!ready()) return res.status(503).json({error: 'count unavailable'});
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
