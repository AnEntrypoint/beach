import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createEphemeralRelay } from '../vendor/wireweave/src/ephemeral-relay.js';
import { installRtcGlobals } from './fakeRtc.mjs';

const wireweave = process.env.WIREWEAVE_DIR ?? new URL('../../wireweave', import.meta.url).pathname;
const skip = !existsSync(wireweave + '/node_modules/ws') && 'needs the ws package from a wireweave checkout';

const uploads = [];
const element = () => ({ style: {}, dataset: {}, appendChild: child => child });
Object.assign(globalThis, {
  location: { search: '' }, addEventListener: () => {}, pointer: { x: 0, y: 0, down: false }, pointers: [], canvas: { width: 800, height: 600 }, me: {},
  on: () => {}, having: () => [], spawn: () => ({ press: {} }), destroy: () => {}, files: { bytes: () => new Promise(() => {}) },
  document: { body: element(), head: element(), createElement: element },
  gpu: { writeBuffer: data => uploads.push(data.slice()) },
});

test('the front module carries room time, brushes and a wipe to the shader input', async () => {
  const front = await import('../game/front.js');
  front.setRoom(12.5, false, [[1, 2, -0.25], [3, 4, 0.5]]);
  front.step(0.016);
  let hand = uploads.at(-1);
  assert.equal(hand.length, 112);
  assert.equal(hand[4], 12.5);
  assert.deepEqual([...hand.slice(48, 49), ...hand.slice(52, 59)], [2, 1, 2, -0.25, 0, 3, 4, 0.5]);
  assert.equal(hand[15], 0);
  front.setRoom(13, true, []);
  front.step(0.016);
  hand = uploads.at(-1);
  assert.equal(hand[15], 1);
  assert.equal(hand[48], 0);
  assert.equal(front.netState().reset, 0);
});

test('two rooms share digs, reset, damage and figures through the game glue', { skip, timeout: 40000 }, async () => {
  installRtcGlobals();
  globalThis.NostrTools = new Function(await readFile(new URL('../vendor/nostr-tools/nostr.bundle.js', import.meta.url), 'utf8') + ';return NostrTools')();
  const { WebSocketServer } = createRequire(wireweave + '/package.json')('ws');
  const { joinRoom } = await import('../net/room.js');
  const relay = createEphemeralRelay({ WebSocketServer });
  await new Promise(done => relay.wss.once('listening', done));
  const player = (x, digging) => {
    const state = { x, z: 6, digging, reset: 0, bus: null };
    const seen = { brushes: [], wipes: 0, strikes: [] };
    const front = {
      shiftSpawn: () => {},
      setRoom: (time, wipe, brushes) => { seen.time = time; seen.wipes += wipe; seen.brushes.push(...brushes); },
      netState: () => ({ digging: state.digging, reset: state.reset }),
      pose: () => ({ x: state.x, z: state.z, yaw: 0.5, tilt: 0.1 }),
    };
    const fell = {
      connect: bus => { state.bus = bus; },
      ingest: event => { if (event.bytes) seen.strikes.push(event); },
      replace: () => {},
    };
    return { state, seen, room: joinRoom({ name: 'cove', relay: relay.url, front, fell }) };
  };
  const a = player(0, 0), b = player(3, 0);
  const sim = { run: true, dt: 1 / 60 };
  const flags = new Set();
  const frames = setInterval(() => { for (const p of [a, b]) { p.room.before(sim); p.room.after(sim, flags); } }, 16);
  const until = async condition => { const end = Date.now() + 20000; while (!condition()) { assert.ok(Date.now() < end, 'timed out'); await new Promise(done => setTimeout(done, 30)); } };
  const poured = () => b.seen.brushes.reduce((sum, brush) => sum + brush[2], 0);
  try {
    await until(() => a.room.api.players().length === 1 && b.room.api.players().length === 1 && flags.has('peers'));
    for (let i = 0; i < 5; i++) a.state.bus.emit('dig', { x: 7, z: 8, tilt: -1, power: 25 });
    await new Promise(done => setTimeout(done, 1500));
    assert.ok(a.seen.brushes.length === 0, 'own digs are not applied twice');
    assert.ok(poured() < -0.8 && poured() > -2, 'remote sand moved for as long as it was dug: ' + poured());
    assert.deepEqual(b.seen.brushes[0].slice(0, 2), [7, 8]);
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => i * 7 + 1);
    a.state.bus.emit('damage', { x: 1, z: 2, yaw: 1, tilt: 0.2, bytes });
    a.state.bus.emit('ignite', { x: 1, z: 2, yaw: 1, tilt: 0.2, bytes });
    await until(() => b.seen.strikes.length === 2);
    assert.equal(b.seen.strikes[0].x, 1);
    assert.deepEqual(b.seen.strikes[0].bytes, bytes);
    assert.ok(b.seen.strikes[0].time < b.seen.strikes[1].time);
    const wipes = b.seen.wipes;
    a.state.reset = 1;
    a.state.bus.emit('reset');
    await until(() => b.seen.wipes === wipes + 1);
    a.state.reset = 0;
    assert.equal(a.room.api.hash(), b.room.api.hash());
  } finally {
    clearInterval(frames);
    await relay.close();
    setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
  }
});
