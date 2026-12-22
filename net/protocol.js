export const MAGIC = 0xb7;
export const VERSION = 2;
export const TYPES = { dig: 1, reset: 2, damage: 3, ignite: 4 };
const NAMES = Object.fromEntries(Object.entries(TYPES).map(([name, code]) => [code, name]));
export const EVENT_BYTES = 21;
export const BODY_BYTES = 16;
export const STRIKE_EVENT_BYTES = EVENT_BYTES + BODY_BYTES;
const HEADER_BYTES = 36;
const SUMMARY_BYTES = 9;
export const WINDOW = 256;
export const PACKET_MAX = 1100;
export const AUTHORS_MAX = 24;
export const PEERS_MAX = 11;
export const LOG_MAX = 12000;
export const SAVED_MAX = 4000;
const BUSY_MS = 100;
const IDLE_MS = 333;
const STEP_AHEAD_MS = 1000;
const SLEW = 0.05;
const FADE_AFTER_MS = 8000;
const GONE_AFTER_MS = 30000;
const EXTRAPOLATE_MS = 300;
const DELAY_MAX_MS = 2500;
const SNAP_METRES = 6;
const TURN = Math.PI * 2;
const carriesBody = type => type === 'damage' || type === 'ignite';
export const eventBytes = type => carriesBody(type) ? STRIKE_EVENT_BYTES : EVENT_BYTES;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const putI24 = (view, at, v) => { const u = clamp(Math.round(v), -0x800000, 0x7fffff) & 0xffffff; view.setUint16(at, u & 0xffff, true); view.setUint8(at + 2, u >> 16); };
const getI24 = (view, at) => { const u = view.getUint16(at, true) | (view.getUint8(at + 2) << 16); return u >= 0x800000 ? u - 0x1000000 : u; };
const packYaw = yaw => Math.round(((yaw % TURN + TURN) % TURN) / TURN * 65536) & 0xffff;
const unpackYaw = v => v / 65536 * TURN;
const packTilt = tilt => clamp(Math.round(tilt / 1.6 * 127), -127, 127);
const unpackTilt = v => v / 127 * 1.6;

export function writeEvent(view, at, event) {
  view.setUint32(at, event.author, true);
  view.setUint16(at + 4, event.seq, true);
  view.setUint32(at + 6, event.time, true);
  view.setUint8(at + 10, TYPES[event.type]);
  putI24(view, at + 11, event.x * 100);
  putI24(view, at + 14, event.z * 100);
  view.setUint16(at + 17, packYaw(event.yaw), true);
  view.setInt8(at + 19, packTilt(event.tilt));
  view.setUint8(at + 20, event.power);
  if (carriesBody(event.type)) for (let i = 0; i < BODY_BYTES; i++) view.setUint8(at + EVENT_BYTES + i, event.bytes?.[i] ?? 0);
}

export function readEvent(view, at) {
  const type = NAMES[view.getUint8(at + 10)];
  if (!type) return null;
  const event = {
    author: view.getUint32(at, true),
    seq: view.getUint16(at + 4, true),
    time: view.getUint32(at + 6, true),
    type,
    x: getI24(view, at + 11) / 100,
    z: getI24(view, at + 14) / 100,
    yaw: unpackYaw(view.getUint16(at + 17, true)),
    tilt: unpackTilt(view.getInt8(at + 19)),
    power: view.getUint8(at + 20),
  };
  if (carriesBody(type)) event.bytes = new Uint8Array(view.buffer.slice(view.byteOffset + at + EVENT_BYTES, view.byteOffset + at + STRIKE_EVENT_BYTES));
  return event;
}

export function hashEvent(event) {
  const bytes = new Uint8Array(eventBytes(event.type));
  writeEvent(new DataView(bytes.buffer), 0, event);
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

export const compareEvents = (a, b) => a.time - b.time || a.author - b.author || a.seq - b.seq;
const keyOf = (author, seq) => author * 65536 + seq;
const covers = (entry, seq) => Boolean(entry) && (seq <= entry.contig || entry.held.has(seq));

function wordsOf(entry) {
  let top = 0;
  for (const number of entry.held) top = Math.max(top, number - entry.contig);
  const words = new Array(Math.ceil(top / 32)).fill(0);
  for (const number of entry.held) {
    const gap = number - entry.contig - 1;
    words[gap >> 5] = (words[gap >> 5] | (1 << (gap & 31))) >>> 0;
  }
  return words;
}

export function createSession({ id, now }) {
  const born = now();
  const peers = new Map();
  const log = new Map();
  const authors = new Map();
  const fresh = [];
  const stats = { sent: 0, sentBytes: 0, received: 0, receivedBytes: 0, rejected: 0, steps: 0, rebuilds: 0, diverged: 0 };
  let offset = 0, pending = 0, ticked = born, horizon = null, seq = 0, lastTime = 0, hash = 0;
  let self = { x: 0, z: 0, yaw: 0, tilt: 0, moving: false, digging: false };

  const room = () => now() - born + offset;

  const track = author => {
    let entry = authors.get(author);
    if (!entry) {
      if (authors.size >= AUTHORS_MAX) return null;
      authors.set(author, entry = { floor: 0, contig: 0, held: new Set() });
    }
    return entry;
  };

  const advance = entry => {
    while (entry.held.delete(entry.contig + 1)) entry.contig++;
  };

  const mark = (entry, number) => {
    if (number <= entry.contig || number > entry.contig + WINDOW || entry.held.has(number)) return false;
    entry.held.add(number);
    advance(entry);
    return true;
  };

  const raise = (entry, floor) => {
    if (floor <= entry.floor) return;
    entry.floor = floor;
    if (floor <= entry.contig) return;
    entry.contig = floor;
    for (const number of entry.held) if (number <= floor) entry.held.delete(number);
    advance(entry);
  };
  const drop = (key, record) => {
    hash = (hash - record.hash) >>> 0;
    log.delete(key);
    for (const peer of peers.values()) peer.sent.delete(key);
    const entry = track(record.event.author);
    if (entry) raise(entry, record.event.seq);
  };

  const admit = (event, mine) => {
    if (event.type === 'reset' && (!horizon || compareEvents(event, horizon) > 0)) horizon = event;
    const record = { event, hash: hashEvent(event), seen: now(), mine };
    log.set(keyOf(event.author, event.seq), record);
    hash = (hash + record.hash) >>> 0;
    if (log.size > LOG_MAX) {
      let oldest = null;
      for (const [key, candidate] of log) if (candidate.event !== horizon && (!oldest || compareEvents(candidate.event, oldest[1].event) < 0)) oldest = [key, candidate];
      if (oldest) drop(...oldest);
    }
    return !wiped(event);
  };

  const wiped = event => Boolean(horizon) && (event.type === 'dig' || event.type === 'reset') && compareEvents(event, horizon) < 0;

  function emit(type, { x = 0, z = 0, yaw = 0, tilt = 0, power = 0, bytes } = {}) {
    const entry = track(id);
    if (!TYPES[type] || !entry || seq >= 0xfffe) return null;
    lastTime = Math.max(lastTime + 1, Math.round(room()), horizon ? horizon.time + 1 : 0);
    const event = readBack({ author: id, seq: ++seq, time: lastTime, type, x, z, yaw, tilt, power: clamp(Math.round(power), 0, 255), bytes });
    mark(entry, event.seq);
    admit(event, true);
    for (const peer of peers.values()) peer.urgent = true;
    return event;
  }

  function readBack(event) {
    const view = new DataView(new ArrayBuffer(eventBytes(event.type)));
    writeEvent(view, 0, event);
    return readEvent(view, 0);
  }

  function addPeer(key) {
    if (peers.has(key) || peers.size >= PEERS_MAX) return peers.has(key);
    peers.set(key, {
      key, id: 0, sent: new Map(), known: new Map(), packets: 0, lastSend: -1e9, heard: now(), urgent: true,
      srtt: 800, rttvar: 400, minRtt: 0, sampled: false, echo: 0, echoAt: 0, rate: 4000, budget: PACKET_MAX, budgetAt: now(), adjusted: now(),
      states: [], transit: 0, jitter: 0, play: 0, playAt: 0, shown: null, mismatch: 0,
    });
    return true;
  }

  const removePeer = key => peers.delete(key);

  function summary() {
    return [...authors].map(([author, entry]) => [author, entry.floor, entry.contig, wordsOf(entry)]);
  }

  function rtoOf(peer) {
    return clamp(peer.srtt * 1.25 + 2 * peer.rttvar, 400, 7000);
  }

  function due(peer, time) {
    const rto = rtoOf(peer);
    const out = [];
    for (const [key, record] of log) {
      const { event } = record;
      if (event.author === peer.id) continue;
      const known = peer.known.get(event.author);
      if (covers(known, event.seq) || event.seq > (known?.contig ?? authors.get(event.author).floor) + WINDOW) continue;
      if (!record.mine && time - record.seen < 2 * rto) continue;
      const sent = peer.sent.get(key);
      if (!sent) out.push({ key, record, order: 1 });
      else {
        const since = peer.packets - sent.first;
        if ((sent.count < 3 && (since === 1 || since === 3) && time - record.seen < 2000) || time - sent.last >= rto) out.push({ key, record, order: time - sent.last >= rto ? 0 : 2 });
      }
    }
    return out.sort((a, b) => a.order - b.order || compareEvents(a.record.event, b.record.event));
  }

  function build(peer, time) {
    const entries = summary();
    const base = entries.reduce((sum, entry) => sum + SUMMARY_BYTES + 4 * entry[3].length, HEADER_BYTES + 2);
    const seconds = Math.max(0, time - peer.budgetAt) / 1000;
    peer.budgetAt = time;
    peer.budget = Math.min(PACKET_MAX * 2, peer.budget + seconds * peer.rate);
    const events = [];
    let size = base;
    for (const item of due(peer, time)) {
      const length = eventBytes(item.record.event.type);
      if (size + length > PACKET_MAX) break;
      const free = item.record.mine && !peer.sent.has(item.key) && events.length < 8;
      if (!free && peer.budget < length) break;
      peer.budget -= length;
      events.push(item);
      size += length;
    }
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    view.setUint8(0, MAGIC);
    view.setUint8(1, VERSION);
    view.setUint32(2, id, true);
    view.setUint32(6, Math.round(time - born) >>> 0, true);
    view.setUint32(10, peer.echo, true);
    view.setUint16(14, peer.echoAt ? clamp(Math.round(time - peer.echoAt), 0, 65535) : 65535, true);
    view.setUint32(16, Math.round(room()) >>> 0, true);
    putI24(view, 20, self.x * 100);
    putI24(view, 23, self.z * 100);
    view.setUint16(26, packYaw(self.yaw), true);
    view.setInt8(28, packTilt(self.tilt));
    view.setUint8(29, (self.moving ? 1 : 0) | (self.digging ? 2 : 0));
    view.setUint32(30, hash, true);
    view.setUint16(34, 0, true);
    let at = HEADER_BYTES;
    view.setUint8(at++, entries.length);
    for (const [author, floor, contig, words] of entries) {
      view.setUint32(at, author, true);
      view.setUint16(at + 4, floor, true);
      view.setUint16(at + 6, contig, true);
      view.setUint8(at + 8, words.length);
      at += SUMMARY_BYTES;
      for (const word of words) { view.setUint32(at, word, true); at += 4; }
    }
    view.setUint8(at++, events.length);
    for (const { key, record } of events) {
      writeEvent(view, at, record.event);
      at += eventBytes(record.event.type);
      const sent = peer.sent.get(key);
      if (sent) { sent.count++; sent.last = time; }
      else peer.sent.set(key, { first: peer.packets, last: time, count: 1 });
    }
    peer.packets++;
    return { bytes, events: events.length };
  }

  function tickClock() {
    const time = now();
    const elapsed = time - ticked;
    ticked = time;
    const step = clamp(pending, -elapsed * SLEW, elapsed * SLEW);
    offset += step;
    pending -= step;
  }

  function update(send) {
    tickClock();
    const time = now();
    for (const [key, peer] of peers) {
      if (time - peer.heard > GONE_AFTER_MS) { peers.delete(key); continue; }
      const busy = self.moving || self.digging || peer.urgent || due(peer, time).length > 0;
      const quiet = time - peer.heard > FADE_AFTER_MS;
      if (time - peer.lastSend < (quiet ? 1000 : busy ? BUSY_MS : IDLE_MS) - 1) continue;
      peer.lastSend = time;
      peer.urgent = false;
      const { bytes } = build(peer, time);
      if (send(key, bytes) === false) continue;
      stats.sent++;
      stats.sentBytes += bytes.length;
    }
  }

  function sync(peer, sentAt, echo, hold, theirRoom, time) {
    let rtt = null;
    if (hold !== 65535) {
      const sample = time - born - echo - hold;
      if (sample >= 0 && sample < 30000) {
        rtt = sample;
        if (!peer.sampled) { peer.srtt = sample; peer.rttvar = sample / 4; peer.minRtt = sample; peer.sampled = true; }
        else {
          peer.rttvar += (Math.abs(sample - peer.srtt) - peer.rttvar) / 4;
          peer.srtt += (sample - peer.srtt) / 8;
          peer.minRtt = Math.min(sample, peer.minRtt + 1);
        }
        if (time - peer.adjusted > 1000) {
          peer.adjusted = time;
          peer.rate = peer.srtt > peer.minRtt * 1.6 + 400 ? Math.max(600, peer.rate * 0.7) : Math.min(6000, peer.rate + 300);
        }
      }
    }
    peer.echo = sentAt;
    peer.echoAt = time;
    const ahead = theirRoom + (rtt ?? 0) / 2 - room();
    if (ahead > STEP_AHEAD_MS) {
      offset += ahead;
      pending = 0;
      stats.steps++;
    } else if (rtt !== null && rtt <= peer.minRtt * 1.5 + 100 && peer.id < id && ahead > -STEP_AHEAD_MS) pending = ahead;
  }

  function hear(peer, stateTime, state) {
    const transit = room() - stateTime;
    if (!peer.states.length) { peer.transit = transit; peer.jitter = 100; }
    else {
      peer.jitter += (Math.abs(transit - peer.transit) - peer.jitter) / 8;
      peer.transit += (transit - peer.transit) / 8;
    }
    let at = peer.states.length;
    while (at > 0 && peer.states[at - 1].time > stateTime) at--;
    if (at > 0 && peer.states[at - 1].time === stateTime) return;
    peer.states.splice(at, 0, { time: stateTime, ...state });
    if (peer.states.length > 40) peer.states.shift();
  }

  function compare(peer, theirs, theirHash) {
    const mine = summary();
    const same = mine.length === theirs.size && mine.every(([author, , contig, words]) => {
      const other = theirs.get(author);
      return other && other.contig === contig && !words.length && !other.held.size;
    });
    if (!same || theirHash === hash) { peer.mismatch = 0; return; }
    if (++peer.mismatch < 4) return;
    peer.mismatch = 0;
    stats.diverged++;
    if (id > peer.id && stats.rebuilds < 3) rebuild();
  }

  function rebuild() {
    stats.rebuilds++;
    for (const [key, record] of [...log]) if (!record.mine) { log.delete(key); hash = (hash - record.hash) >>> 0; }
    for (const [author, entry] of authors) if (author !== id) { entry.floor = 0; entry.contig = 0; entry.held.clear(); }
    horizon = null;
    for (const record of log.values()) if (record.event.type === 'reset' && (!horizon || compareEvents(record.event, horizon) > 0)) horizon = record.event;
    fresh.push({ type: 'rebuild' });
  }

  function readSummary(view, length) {
    const entries = new Map();
    let at = HEADER_BYTES + 1;
    for (let i = 0; i < view.getUint8(HEADER_BYTES); i++) {
      if (at + SUMMARY_BYTES > length) return null;
      const who = view.getUint32(at, true), floor = view.getUint16(at + 4, true), contig = view.getUint16(at + 6, true), words = view.getUint8(at + 8);
      at += SUMMARY_BYTES;
      if (words > WINDOW / 32 || at + 4 * words > length) return null;
      const held = new Set();
      for (let w = 0; w < words; w++, at += 4) {
        const word = view.getUint32(at, true);
        for (let bit = 0; bit < 32; bit++) if ((word >>> bit) & 1) held.add(contig + 1 + w * 32 + bit);
      }
      entries.set(who, { floor, contig, held });
    }
    if (at >= length) return null;
    let end = at + 1;
    for (let i = view.getUint8(at); i > 0; i--) {
      if (end + EVENT_BYTES > length) return null;
      end += eventBytes(NAMES[view.getUint8(end + 10)]);
    }
    if (end !== length) return null;
    return { entries, eventsAt: at };
  }

  function receive(key, data) {
    const peer = peers.get(key);
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (!peer || bytes.length < HEADER_BYTES + 2 || bytes.length > PACKET_MAX || bytes[0] !== MAGIC || bytes[1] !== VERSION) { stats.rejected++; return false; }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const author = view.getUint32(2, true);
    const theirs = readSummary(view, bytes.length);
    if (author === id || (peer.id && peer.id !== author) || !theirs) { stats.rejected++; return false; }
    tickClock();
    const time = now();
    peer.id = author;
    peer.heard = time;
    stats.received++;
    stats.receivedBytes += bytes.length;
    const sentAt = view.getUint32(6, true);
    const theirRoom = view.getUint32(16, true);
    const newest = sentAt >= peer.echo;
    if (newest) sync(peer, sentAt, view.getUint32(10, true), view.getUint16(14, true), theirRoom, time);
    hear(peer, theirRoom, {
      x: getI24(view, 20) / 100, z: getI24(view, 23) / 100,
      yaw: unpackYaw(view.getUint16(26, true)), tilt: unpackTilt(view.getInt8(28)),
      moving: Boolean(view.getUint8(29) & 1), digging: Boolean(view.getUint8(29) & 2),
    });
    if (newest) peer.known = theirs.entries;
    const arrived = [];
    for (let i = 0, at = theirs.eventsAt + 1; i < view.getUint8(theirs.eventsAt); i++, at += eventBytes(NAMES[view.getUint8(at + 10)])) {
      const event = readEvent(view, at);
      if (!event || !event.seq || event.author === id) continue;
      arrived.push(event);
    }
    for (const [who, other] of theirs.entries) {
      const entry = who === id ? null : track(who);
      if (entry) raise(entry, other.floor);
    }
    for (const event of arrived.sort(compareEvents)) {
      const entry = track(event.author);
      if (!entry || !mark(entry, event.seq) || log.has(keyOf(event.author, event.seq))) continue;
      if (admit(event, false)) fresh.push(event);
    }
    if (newest) compare(peer, theirs.entries, view.getUint32(30, true));
    return true;
  }

  function snapshot(limit = SAVED_MAX) {
    let events = [...log.values()].map(record => record.event).sort(compareEvents);
    for (let i = 0, over = events.length - limit; over > 0 && i < events.length; i++) {
      if (events[i].type !== 'dig') continue;
      events[i] = null;
      over--;
    }
    events = events.filter(Boolean).slice(-limit);
    return { authors: [...authors].map(([author, entry]) => [author, entry.floor, entry.contig, [...entry.held]]), events };
  }

  function restore(saved, seconds) {
    offset = Math.max(offset, seconds * 1000 - (now() - born));
    for (const [author, floor, contig, held] of saved.authors) {
      const entry = track(author);
      if (entry) Object.assign(entry, { floor, contig, held: new Set(held) });
    }
    for (const source of [...saved.events].sort(compareEvents)) {
      const entry = track(source.author);
      if (!TYPES[source.type] || !entry || log.has(keyOf(source.author, source.seq))) continue;
      if (!covers(entry, source.seq)) {
        if (source.seq > entry.contig + WINDOW) entry.contig = source.seq - 1;
        mark(entry, source.seq);
      }
      const event = readBack(source);
      admit(event, true);
      if (event.author === id) { seq = Math.max(seq, event.seq); lastTime = Math.max(lastTime, event.time); }
    }
    const own = authors.get(id);
    if (own) seq = Math.max(seq, own.contig);
  }

  function drain() {
    return fresh.splice(0);
  }

  const live = () => [...log.values()].map(record => record.event).filter(event => !wiped(event)).sort(compareEvents);

  function sample(peer, at) {
    const states = peer.states;
    let next = 0;
    while (next < states.length && states[next].time <= at) next++;
    if (next === 0) return states[0];
    const a = states[next - 1], b = states[next];
    if (b) {
      const t = (at - a.time) / (b.time - a.time);
      const turn = ((b.yaw - a.yaw) % TURN + TURN * 1.5) % TURN - TURN / 2;
      return { ...b, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t, tilt: a.tilt + (b.tilt - a.tilt) * t };
    }
    const before = states[next - 2];
    if (!a.moving || !before || a.time - before.time > 1000) return a;
    const ahead = Math.min(EXTRAPOLATE_MS, at - a.time) / (a.time - before.time);
    return { ...a, x: a.x + (a.x - before.x) * ahead, z: a.z + (a.z - before.z) * ahead };
  }

  function players() {
    tickClock();
    const time = now();
    const out = [];
    for (const peer of peers.values()) {
      if (!peer.states.length) continue;
      const delay = clamp(peer.transit + 2 * peer.jitter + BUSY_MS, BUSY_MS, DELAY_MAX_MS);
      const target = room() - delay;
      const elapsed = peer.playAt ? time - peer.playAt : 0;
      peer.playAt = time;
      if (!peer.shown || Math.abs(target - peer.play) > 2000) peer.play = target;
      else peer.play += elapsed + clamp(target - peer.play - elapsed, -elapsed * 0.15, elapsed * 0.15);
      const goal = sample(peer, peer.play);
      let shown = peer.shown;
      if (!shown || Math.hypot(goal.x - shown.x, goal.z - shown.z) > SNAP_METRES) shown = peer.shown = { ...goal, speed: 0, travelled: 0 };
      else {
        const k = 1 - Math.pow(0.5, elapsed / 90);
        const dx = (goal.x - shown.x) * k, dz = (goal.z - shown.z) * k;
        const turn = ((goal.yaw - shown.yaw) % TURN + TURN * 1.5) % TURN - TURN / 2;
        shown.x += dx;
        shown.z += dz;
        shown.yaw += turn * k;
        shown.tilt += (goal.tilt - shown.tilt) * k;
        const step = Math.hypot(dx, dz);
        if (elapsed > 0) shown.speed += (step / elapsed * 1000 - shown.speed) * Math.min(1, elapsed / 150);
        shown.travelled += step;
        shown.digging = goal.digging;
      }
      const silent = time - peer.heard;
      out.push({ key: peer.key, id: peer.id, x: shown.x, z: shown.z, yaw: shown.yaw, tilt: shown.tilt, speed: shown.speed, travelled: shown.travelled, digging: shown.digging, presence: clamp(1 - (silent - FADE_AFTER_MS) / 4000, 0, 1), rtt: peer.srtt, delay });
    }
    return out;
  }

  return {
    id, emit, addPeer, removePeer, update, receive, drain, restore, snapshot, live, players, stats,
    setSelf: state => { self = state; },
    time: () => room() / 1000,
    hash: () => hash,
    size: () => log.size,
    peerCount: () => peers.size,
  };
}
