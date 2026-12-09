const PREFIX = 'corvus-middenstrook-plane-';
const VERSION = PREFIX + '2';
const PLANE = '/middenstrook/plane';
const CORE = new Map([
  [PLANE, 'text/html'],
  [PLANE + '/plane.css', 'text/css'],
  [PLANE + '/plane.js', 'javascript'],
  [PLANE + '/prepare.js', 'javascript'],
  ['/lib/middenstrook/frames.mjs', 'javascript'],
]);
const CAMO = new Map([
  [PLANE + '/camo.js', 'javascript'],
  [PLANE + '/camo-lookup.pl', 'text/plain'],
  ['/js/vendor/tau-prolog.js', 'javascript'],
]);

async function save(cache, assets) {
  const files = await Promise.all([...assets].map(async ([path, type]) => {
    const response = await fetch(path, {credentials: 'omit', redirect: 'error', cache: 'reload'});
    if (response.status !== 200 || !response.headers.get('Content-Type')?.includes(type)
      || /private|no-store/i.test(response.headers.get('Cache-Control') || '')) {
      throw new Error('Public plane asset unavailable');
    }
    return [path, response];
  }));
  await Promise.all(files.map(([path, response]) => cache.put(path, response)));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await save(await caches.open(VERSION), CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== VERSION)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const client = event.source?.url && new URL(event.source.url);
  const channel = event.ports[0];
  if (!channel || !['camo', 'status'].includes(event.data) || client?.origin !== self.location.origin
    || !['/middenstrook', PLANE, PLANE + '/'].includes(client.pathname)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    try {
      const entries = event.data === 'camo' ? CAMO : CORE;
      if (event.data === 'camo' && !(await Promise.all([...CAMO.keys()].map(path => cache.match(path)))).every(Boolean)) {
        await save(cache, CAMO);
      }
      channel.postMessage((await Promise.all([...entries.keys()].map(path => cache.match(path)))).every(Boolean));
    } catch {
      channel.postMessage(false);
    }
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && url.pathname === '/middenstrook'
    && (!url.search || /^\?train=[01]$/.test(url.search))) {
    event.respondWith((async () => {
      try {
        return await fetch(request, {signal: AbortSignal.timeout(1800)});
      } catch {
        return (await (await caches.open(VERSION)).match(PLANE)) || Response.error();
      }
    })());
    return;
  }

  if (url.search) return;
  const path = url.pathname === PLANE + '/' ? PLANE : url.pathname;
  if (!CORE.has(path) && !CAMO.has(path)) return;
  event.respondWith((async () => (await (await caches.open(VERSION)).match(path)) || fetch(request))());
});
