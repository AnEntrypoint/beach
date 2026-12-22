const TIERS = { high: 0, sharp: 0, balanced: 1, low: 2, fast: 2 };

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
    woodcraft: query.get('woodcraft') === '1',
    room: bench ? '' : (query.get('room') ?? '').trim().slice(0, 40),
    relay: query.get('relay') ?? '',
    looks: [query.get('sky') === 'planet' && 'sky', query.get('curve') === '1' && 'curve', !bench && (query.get('room') ?? '').trim() && 'room'].filter(Boolean),
  };
}
