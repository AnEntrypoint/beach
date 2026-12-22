import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createEphemeralRelay } from '../vendor/wireweave/src/ephemeral-relay.js';
import { openTransport } from '../net/transport.js';
import { createSession } from '../net/protocol.js';
import { Connection, installRtcGlobals } from './fakeRtc.mjs';

const wireweave = process.env.WIREWEAVE_DIR ?? new URL('../../wireweave', import.meta.url).pathname;
const skip = !existsSync(wireweave + '/node_modules/ws') && 'needs the ws package from a wireweave checkout';

test('two sessions meet through a local relay and exchange events on the unreliable channel', { skip, timeout: 30000 }, async () => {
  installRtcGlobals();
  const nostrTools = new Function(await readFile(new URL('../vendor/nostr-tools/nostr.bundle.js', import.meta.url), 'utf8') + ';return NostrTools')();
  const { WebSocketServer } = createRequire(wireweave + '/package.json')('ws');
  const relay = createEphemeralRelay({ WebSocketServer });
  await new Promise(done => relay.wss.once('listening', done));
  const ends = [1, 2].map(id => ({ session: createSession({ id, now: () => performance.now() }) }));
  for (const end of ends) end.link = await openTransport({
    nostrTools, room: 'test-cove', relays: [relay.url], iceServers: [], createPeerConnection: () => new Connection(),
    onData: (key, bytes) => end.session.receive(key, bytes),
    onPeer: key => end.session.addPeer(key),
    onGone: key => end.session.removePeer(key),
  });
  const pump = setInterval(() => { for (const end of ends) end.session.update(end.link.send); }, 20);
  const until = async condition => { const end = Date.now() + 15000; while (!condition()) { assert.ok(Date.now() < end, 'timed out'); await new Promise(done => setTimeout(done, 50)); } };
  try {
    await until(() => ends.every(end => end.session.peerCount() === 1));
    ends[0].session.emit('dig', { x: 1, z: 2, power: 25 });
    await until(() => ends[1].session.size() === 1);
    assert.equal(ends[1].session.hash(), ends[0].session.hash());
    const signals = relay.events.filter(event => event.tags.some(tag => tag[0] === 'p'));
    assert.ok(signals.length > 0);
    assert.ok(signals.every(event => JSON.parse(event.content).enc === 'nip44'), 'signals are sealed');
    assert.ok(!JSON.stringify(relay.events).includes('test-cove'), 'room name never published');
  } finally {
    clearInterval(pump);
    for (const end of ends) await end.link.close();
    await relay.close();
  }
});
