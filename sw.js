const CACHE = 'glasswater-assets';
const IMMUTABLE = ['/game/cdn/', '/vendor/basis-'];
const ENTRIES = ['./', './runtime/worker.js', './vendor/basis-2.1.0/basis_transcoder.js', './vendor/basis-2.1.0/basis_transcoder.wasm'];
const PATIENCE = 8000;

const linked = html => [...html.matchAll(/(?:rel="modulepreload" href|type="module" src)="([^"]+)"/g)].map(match => match[1]);

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch('./index.html', { cache: 'no-cache' });
  if (!page.ok) return;
  await cache.put('./', page.clone());
  await Promise.allSettled([...ENTRIES.slice(1), ...linked(await page.text())].map(path => cache.add(path)));
}

async function keep(request, event) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) event.waitUntil(cache.put(request, response.clone()));
  return response;
}

async function refresh(request, event) {
  const cache = await caches.open(CACHE);
  const stored = () => cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
  const live = fetch(request).then(response => {
    if (response.ok) event.waitUntil(cache.put(request.mode === 'navigate' ? './' : request, response.clone()));
    return response;
  });
  event.waitUntil(live.catch(() => {}));
  const late = new Promise(resolve => setTimeout(resolve, PATIENCE)).then(stored);
  try {
    return await Promise.race([live, late.then(response => response ?? live)]);
  } catch (error) {
    const fallback = await stored();
    if (fallback) return fallback;
    throw error;
  }
}

addEventListener('install', event => event.waitUntil(precache().catch(() => {}).then(() => skipWaiting())));
addEventListener('activate', event => event.waitUntil(clients.claim()));

addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(IMMUTABLE.some(folder => url.pathname.includes(folder)) ? keep(request, event) : refresh(request, event));
});
