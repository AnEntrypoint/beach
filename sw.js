const CACHE = 'glasswater-assets';

addEventListener('activate', event => event.waitUntil(clients.claim()));

addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !new URL(request.url).pathname.includes('/game/cdn/')) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const kept = await cache.match(request);
    if (kept) return kept;
    const response = await fetch(request);
    if (response.ok) event.waitUntil(cache.put(request, response.clone()));
    return response;
  }));
});
