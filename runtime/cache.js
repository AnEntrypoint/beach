const STORE = 'glasswater-assets';
const IMMUTABLE = ['/game/cdn/', '/vendor/basis-'];

const PAUSES = [500, 2000, 5000];

async function persist(address) {
  for (const pause of PAUSES) {
    const response = await fetch(address).catch(() => null);
    if (response && response.status < 500) return response;
    await new Promise(resolve => setTimeout(resolve, pause));
  }
  return fetch(address);
}

export async function cachedFetch(url) {
  const address = String(url);
  if (!IMMUTABLE.some(folder => address.includes(folder))) return fetch(address);
  const store = await globalThis.caches?.open(STORE).catch(() => null);
  const kept = await store?.match(address).catch(() => null);
  if (kept) return kept;
  const response = await persist(address);
  if (response.ok) store?.put(address, response.clone()).catch(() => {});
  return response;
}
