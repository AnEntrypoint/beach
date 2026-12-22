import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, PACKET_MAX } from '../net/protocol.js';

const random = seed => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const PROFILES = {
  idle: { delay: 150, jitter: 115, loss: 0.04 },
  loaded: { delay: 875, jitter: 225, loss: 0.09 },
  awful: { delay: 1200, jitter: 800, loss: 0.2, burst: 8, duplicate: 0.02 },
};

function world(profile, seed = 1) {
  const rand = random(seed);
  const clock = { time: 1000 };
  const queue = [];
  const nodes = new Map();
  const cut = new Set();
  let burst = 0;
  const net = { tamper: null, largest: 0 };

  function send(from, to, bytes) {
    net.largest = Math.max(net.largest, bytes.length);
    if (cut.has(from) || cut.has(to)) return true;
    if (burst > 0) { burst--; return true; }
    if (rand() < profile.loss) { if (profile.burst) burst = Math.floor(rand() * profile.burst); return true; }
    const copies = profile.duplicate && rand() < profile.duplicate ? 2 : 1;
    for (let i = 0; i < copies; i++) {
      const late = Math.max(5, profile.delay + (rand() * 2 - 1) * profile.jitter * (rand() < 0.03 ? 6 : 1));
      const data = bytes.slice();
      net.tamper?.(data, from, to);
      queue.push({ at: clock.time + late, from, to, data });
    }
    return true;
  }

  function join(name, id) {
    const session = createSession({ id, now: () => clock.time });
    for (const [other, node] of nodes) { session.addPeer(other); node.session.addPeer(name); }
    nodes.set(name, { session, events: [], walk: null });
    return session;
  }

  function run(ms) {
    for (const end = clock.time + ms; clock.time < end;) {
      clock.time += 10;
      queue.sort((a, b) => a.at - b.at);
      while (queue.length && queue[0].at <= clock.time) {
        const { from, to, data } = queue.shift();
        if (!cut.has(to)) nodes.get(to)?.session.receive(from, data);
      }
      for (const [name, node] of nodes) {
        if (node.walk) node.session.setSelf(node.walk(clock.time));
        node.session.update((to, bytes) => send(name, to, bytes));
        node.events.push(...node.session.drain());
      }
    }
  }

  return { clock, nodes, cut, net, join, run, session: name => nodes.get(name).session };
}

const walker = (speed, phase) => time => ({ x: speed * Math.sin(time / 3000 + phase) * 3, z: 6 + phase, yaw: time / 3000, tilt: 0, moving: true, digging: false });
const dig = (session, i) => session.emit('dig', { x: (i % 40) * 0.25, z: 5 + (i % 7), tilt: 0, power: 25, yaw: i % 2 });
const same = (a, b) => {
  assert.equal(a.size(), b.size());
  assert.equal(a.hash(), b.hash());
  assert.deepEqual(a.live(), b.live());
};

for (const [label, profile] of Object.entries(PROFILES)) {
  test('events converge and players stay smooth: ' + label, () => {
    const w = world(profile, 7);
    const a = w.join('a', 100), b = w.join('b', 200);
    w.nodes.get('a').walk = walker(1, 0);
    w.nodes.get('b').walk = walker(1, 1);
    w.run(15000);
    let worst = 0, previous = null;
    for (let i = 0; i < 160; i++) {
      dig(a, i);
      if (i % 3 === 0) dig(b, i);
      w.run(250);
      const [seen] = b.players();
      if (previous) worst = Math.max(worst, Math.hypot(seen.x - previous.x, seen.z - previous.z));
      previous = seen;
    }
    w.run(40000);
    same(a, b);
    assert.equal(a.stats.diverged + b.stats.diverged, 0);
    assert.equal(b.stats.rejected, 0);
    assert.ok(w.net.largest <= PACKET_MAX);
    assert.ok(Math.abs(a.time() - b.time()) < profile.jitter / 1000 * 2 + 0.3, 'clocks ' + (a.time() - b.time()));
    assert.ok(worst < 1.6, 'largest step between samples ' + worst);
  });

  test('late join gets the log and the older clock: ' + label, () => {
    const w = world(profile, 11);
    const a = w.join('a', 500), b = w.join('b', 600);
    for (let i = 0; i < 1500; i++) { dig(i % 2 ? a : b, i); w.run(50); }
    w.run(60000);
    same(a, b);
    const c = w.join('c', 1);
    const started = w.clock.time;
    while (c.size() < a.size() && w.clock.time - started < 180000) w.run(500);
    const seconds = (w.clock.time - started) / 1000;
    w.run(10000);
    same(a, c);
    assert.ok(Math.abs(a.time() - c.time()) < 1.5, 'clock ' + (a.time() - c.time()));
    assert.ok(a.time() > 100);
    console.log('late join of 1500 events,', label, seconds, 's');
  });

  test('reset wipes older digs, keeps damage, survives a disconnect: ' + label, () => {
    const w = world(profile, 3);
    const a = w.join('a', 10), b = w.join('b', 20);
    for (let i = 0; i < 100; i++) { dig(a, i); dig(b, i); w.run(100); }
    a.emit('damage', { x: 3, z: 4, power: 1 });
    w.run(20000);
    w.cut.add('b');
    w.run(3000);
    for (let i = 0; i < 20; i++) { dig(b, i); w.run(100); }
    a.emit('reset');
    for (let i = 0; i < 10; i++) { dig(a, i); w.run(100); }
    w.cut.delete('b');
    w.run(60000);
    same(a, b);
    assert.equal(a.live().filter(e => e.type === 'dig').length, 10);
    assert.equal(a.live().filter(e => e.type === 'damage').length, 1);
    const c = w.join('c', 30);
    w.run(90000);
    assert.deepEqual(c.live(), a.live());
    assert.ok(b.stats.sent > 0);
  });
}

test('damage and ignite arrive once, in order, with their values', () => {
  const w = world(PROFILES.awful, 5);
  const a = w.join('a', 1), b = w.join('b', 2);
  w.run(3000);
  a.emit('damage', { x: -12.34, z: 56.78, yaw: 1.5, tilt: -0.4, power: 3 });
  a.emit('ignite', { x: 1, z: 2, yaw: 0, tilt: 0, power: 1 });
  w.run(30000);
  const got = w.nodes.get('b').events;
  assert.deepEqual(got.map(e => e.type), ['damage', 'ignite']);
  assert.equal(got[0].x, -12.34);
  assert.equal(got[0].z, 56.78);
  assert.ok(Math.abs(got[0].yaw - 1.5) < 0.001);
  assert.deepEqual(got, a.live());
  same(a, b);
});

test('a corrupted event is detected by the state hash and repaired', () => {
  const w = world({ delay: 100, jitter: 10, loss: 0 }, 9);
  const a = w.join('a', 1), b = w.join('b', 2);
  w.run(2000);
  let once = true;
  w.net.tamper = (data, from) => {
    if (from !== 'a' || !once || data[data.length - 22] !== 1) return;
    data[data.length - 21 + 11] ^= 1;
    once = false;
  };
  dig(a, 1);
  w.run(8000);
  assert.ok(b.stats.diverged > 0, 'detected');
  w.run(10000);
  same(a, b);
});

test('a silent peer fades and leaves, garbage is rejected', () => {
  const w = world(PROFILES.idle, 2);
  const a = w.join('a', 1);
  w.join('b', 2);
  w.nodes.get('b').walk = walker(1, 0);
  w.run(5000);
  assert.equal(a.players()[0].presence, 1);
  assert.equal(a.receive('b', new Uint8Array(50)), false);
  assert.equal(a.receive('nobody', new Uint8Array(50)), false);
  w.cut.add('b');
  w.run(13000);
  assert.equal(a.players()[0].presence, 0);
  w.run(25000);
  assert.equal(a.peerCount(), 0);
});

for (const [label, players] of [['two', 2], ['four', 4], ['eight', 8]]) {
  test('bytes per second: ' + label + ' players', () => {
    for (const state of ['idle', 'walking', 'digging']) {
      const w = world(PROFILES.idle, 4);
      for (let i = 0; i < players; i++) w.join('p' + i, i + 1);
      if (state !== 'idle') for (const node of w.nodes.values()) node.walk = walker(1, 0);
      w.run(10000);
      const me = w.session('p0');
      const bytes = me.stats.sentBytes, packets = me.stats.sent;
      for (let i = 0; i < 120; i++) {
        if (state === 'digging') for (const node of w.nodes.values()) dig(node.session, i);
        w.run(250);
      }
      console.log(players, 'players', state, 'upload payload', Math.round((me.stats.sentBytes - bytes) / 30), 'B/s,', Math.round((me.stats.sent - packets) / 30), 'packets/s');
    }
  });
}
