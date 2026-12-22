const CACHE = 'glasswater-assets';
const IMMUTABLE = ['/game/cdn/', '/vendor/basis-'];

addEventListener('activate', event => event.waitUntil(clients.claim()));

addEventListener('fetch', event => {
  const { request } = event;
  const { pathname } = new URL(request.url);
  if (request.method !== 'GET' || !IMMUTABLE.some(folder => pathname.includes(folder))) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const kept = await cache.match(request);
    if (kept) return kept;
    const response = await fetch(request);
    if (response.ok) event.waitUntil(cache.put(request, response.clone()));
    return response;
  }));
});
