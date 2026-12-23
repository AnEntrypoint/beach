const TIERS = { high: 0, sharp: 0, balanced: 1, low: 2, fast: 2 };

const LINK_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const LINK_LENGTH = 26;
export const GUESSABLE_BELOW = 16;

export function claimRoom(location, history, random = bytes => crypto.getRandomValues(bytes)) {
  const query = new URLSearchParams(location.search);
  if (!query.has('room') || !['', 'new'].includes(query.get('room').trim())) return;
  query.set('room', Array.from(random(new Uint8Array(LINK_LENGTH)), byte => LINK_ALPHABET[byte % LINK_ALPHABET.length]).join(''));
  history.replaceState(null, '', location.pathname + '?' + query + location.hash);
}

export function readOptions(search) {
  const query = new URLSearchParams(search);
  const quality = query.get('quality');
  const bench = query.has('bench') ? { route: Number(query.get('bench')) || 1, frames: Number(query.get('frames')) || 360 } : null;
  const tier = TIERS[quality] ?? (bench ? 0 : 1);
  return {
    bench,
    generated: query.get('assets') === 'generated',
    timed: query.has('stats') || bench !== null,
    shown: query.has('stats') && bench === null,
    tier,
    fast: quality === 'fast',
    fixed: quality === 'sharp' || bench !== null,
    cap: Number(query.get('fps')) || 0,
    worker: query.get('worker') !== '0',
    windowed: query.get('grid') === 'small',
    props: query.get('props') === '1',
    fresh: query.get('fresh') === '1',
    woodcraft: query.get('woodcraft') === '1',
    room: bench ? '' : (query.get('room') ?? '').trim().slice(0, 40),
    relay: query.get('relay') ?? '',
    looks: [query.get('sky') === 'planet' && 'sky', query.get('curve') === '1' && 'curve', !bench && (query.get('room') ?? '').trim() && 'room', query.get('props') === '1' && 'props', query.get('curl') === '1' && 'curl'].filter(Boolean),
  };
}
