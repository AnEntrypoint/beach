import { createSession } from './protocol.js';
import { openTransport } from './transport.js';
import { loadWorld, saveWorld, clearWorld } from '../game/store.js';
import { GUESSABLE_BELOW } from '../runtime/options.js';
import { figureData, MAX_FIGURES, FIGURE_STRIDE } from '../game/figures.js';
import { ground } from '../game/walk.js';

const DAB_SECONDS = 0.25;
const SLOTS = 15;
const SETTLE_FRAMES = 30;
const SWIM = [[0.85, 0.16, 0.1], [0.04, 0.42, 0.5], [0.93, 0.6, 0.06], [0.12, 0.45, 0.17], [0.55, 0.12, 0.42], [0.1, 0.2, 0.7], [0.9, 0.86, 0.74], [0.9, 0.3, 0.42]];

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const standingHeight = (x, z) => Math.max(0.55 * smooth(4, 14, -z), ground(x, z));

const nostrBundle = () => new Promise((resolve, reject) => {
  if (globalThis.NostrTools) return resolve(globalThis.NostrTools);
  const script = document.createElement('script');
  script.src = new URL('../vendor/nostr-tools/nostr.bundle.js', import.meta.url);
  script.onload = () => resolve(globalThis.NostrTools);
  script.onerror = () => reject(new Error('nostr-tools did not load'));
  document.head.appendChild(script);
});

function createBadge(name) {
  const badge = document.body.appendChild(document.createElement('div'));
  badge.id = 'room';
  badge.style.cssText = 'position:fixed;right:8px;top:8px;padding:4px 10px;background:#0007;color:#ffedc2;font:12px/1.4 ui-monospace,monospace;border-radius:10px;cursor:pointer;user-select:none';
  badge.title = 'Copy the invite link';
  let copied = 0;
  badge.addEventListener?.('pointerdown', event => {
    event.stopPropagation();
    globalThis.navigator?.clipboard?.writeText(location.href).then(() => { copied = performance.now(); badge.textContent = 'link copied'; }, () => {});
  });
  badge.busy = () => copied && performance.now() - copied < 1500;
  return badge;
}

const shortName = name => name.length < GUESSABLE_BELOW ? ' · short name, anyone who guesses it can join' : '';

function sessionId(name) {
  const key = 'glasswater.id:' + name;
  let id = 0;
  try {
    id = Number(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
  } catch {}
  id ||= crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  const handOn = () => { try { sessionStorage.setItem(key, String(id)); } catch {} };
  addEventListener('pagehide', handOn);
  addEventListener('pageshow', () => { try { sessionStorage.removeItem(key); } catch {} });
  return id;
}

export function joinRoom({ name, relay, front, fell, fresh = false }) {
  if (fresh) clearWorld(name);
  const saved = loadWorld(name);
  const session = createSession({ id: sessionId(name), now: () => performance.now() });
  if (saved) session.restore(saved, saved.clock + Math.max(0, Date.now() - saved.saved) / 1000);
  fell.connect({ time: () => session.time(), emit: (type, fields) => session.emit(type, fields) });
  const badge = createBadge(name);
  const handlers = new Map();
  let queue = [], link = null, status = 'connecting', frames = 0, hold = 0, wipe = false;
  let last = null, labelled = 0, wasReset = false, restored = Boolean(saved);

  const rewind = () => { queue = session.live().filter(event => event.type === 'dig').map(dab); wipe = true; };
  const dab = event => ({ x: event.x, z: event.z, sign: Math.sign(event.tilt), rest: event.power / 100 });

  nostrBundle().then(nostrTools => openTransport({
    nostrTools, room: name,
    relays: relay ? [relay] : null,
    iceServers: relay && /^wss?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(relay + '/') ? [] : null,
    onData: (key, bytes) => session.receive(key, bytes),
    onPeer: key => session.addPeer(key),
    onGone: key => session.removePeer(key),
  })).then(opened => {
    link = opened;
    status = 'open';
  }).catch(error => {
    status = 'offline';
    console.error('room: ' + error.message);
  });
  const keep = () => {
    if (!session.size()) return;
    saveWorld(name, { clock: session.time(), saved: Date.now(), ...session.snapshot() });
  };
  const keeper = setInterval(keep, 5000);
  const pump = setInterval(() => link && session.update(link.send), 50);
  addEventListener('pagehide', () => { keep(); clearInterval(keeper); clearInterval(pump); link?.close(); });
  front.shiftSpawn((session.id % 9 - 4) * 0.7);

  function take(event) {
    if (event.type === 'dig') { queue.push(dab(event)); fell.ingest(event); }
    else if (event.type === 'reset') { rewind(); fell.ingest(event); }
    else if (event.type === 'rebuild') { rewind(); fell.replace(session.live()); }
    else if (handlers.has(event.type)) handlers.get(event.type)(event, { age: session.time() - event.time / 1000 });
    else fell.ingest(event);
  }

  function brushes(sim) {
    if (hold > 0) { hold--; return []; }
    if (!sim.run || frames < SETTLE_FRAMES) return [];
    const burst = queue.length > SLOTS;
    const out = [];
    for (const item of queue.slice(0, SLOTS)) {
      const seconds = burst ? item.rest : Math.min(item.rest, sim.dt);
      item.rest -= seconds;
      out.push([item.x, item.z, item.sign * seconds]);
    }
    queue = queue.filter(item => item.rest > 1e-4);
    return out;
  }

  function before(sim) {
    if (restored) {
      restored = false;
      rewind();
      fell.replace(session.live());
    }
    for (const event of session.drain()) take(event);
    if (wipe) {
      front.setRoom(session.time(), true, []);
      wipe = false;
      hold = 4;
    } else front.setRoom(session.time(), false, brushes(sim));
  }

  function figures(flags) {
    let count = 0;
    for (const player of session.players()) {
      if (count === MAX_FIGURES || player.presence <= 0) continue;
      const at = (1 + count * FIGURE_STRIDE) * 4;
      figureData.set([player.x, standingHeight(player.x, player.z), player.z, player.yaw,
        player.travelled * 4.2 % (Math.PI * 2000), Math.min(1, player.speed / 2.6), player.digging ? 1 : 0, player.presence,
        ...SWIM[player.id % SWIM.length], (player.id >>> 8) % 100 / 100], at);
      count++;
    }
    figureData[0] = count;
    if (count) {
      flags.add('peers');
      gpu.writeBuffer(figureData);
    }
  }

  function after(sim, flags) {
    frames++;
    const state = front.netState();
    const pose = front.pose();
    const moving = Boolean(last) && Math.hypot(pose.x - last.x, pose.z - last.z) > 0.001;
    last = pose;
    session.setSelf({ ...pose, moving, digging: Boolean(state.digging) });
    if (state.reset && !wasReset) queue = [];
    wasReset = Boolean(state.reset);
    figures(flags);
    const time = performance.now();
    if (time - labelled > 500) {
      labelled = time;
      const others = session.players();
      const rtt = others.length ? ' · ' + Math.round(Math.max(...others.map(player => player.rtt))) + ' ms' : '';
      if (!badge.busy?.()) badge.textContent = (name.length > 14 ? name.slice(0, 6) + '…' : name) + ' · ' + (status === 'open' ? others.length + (others.length === 1 ? ' other' : ' others') : status) + rtt + shortName(name);
      badge.dataset.stats = JSON.stringify({ ...session.stats, events: session.size(), hash: session.hash(), time: Math.round(session.time()) });
    }
  }

  const api = {
    emit: (type, data) => session.emit(type, data),
    on: (type, handler) => handlers.set(type, handler),
    hash: () => session.hash(),
    time: () => session.time(),
    players: () => session.players(),
    stats: session.stats,
  };

  const stop = () => { clearInterval(keeper); clearInterval(pump); return link?.close(); };

  return { before, after, api, stop };
}
