const prefix = 'lab6-door-';
const cacheName = prefix + new URL(self.location.href).searchParams.get('v');

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode === 'navigate' || url.origin !== self.location.origin ||
      !/^\/lab6\/(?:door-(?:wide|narrow)\.png|door\.css|fonts\/[\w-]+\.woff2|door\/(?:atlas\.png|[\w-]+\.js))$/.test(url.pathname)) return;
  const cache = caches.open(cacheName);
  const refresh = cache.then(async assetCache => {
    const response = await fetch(request);
    if (response.ok && /^(image\/png|font\/woff2|application\/(?:font-woff|javascript)|text\/(?:javascript|css))\b/.test(response.headers.get('Content-Type') || '') &&
        !/private|no-store/i.test(response.headers.get('Cache-Control') || '') && !response.headers.has('Set-Cookie')) {
      await assetCache.put(request, response.clone());
    }
    return response;
  });
  event.waitUntil(refresh.catch(() => {}));
  event.respondWith(cache.then(assetCache => assetCache.match(request)).then(hit => hit || refresh));
});
