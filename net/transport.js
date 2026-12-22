import * as xstate from '../vendor/xstate/dist/xstate.esm.js';
import { createFSM } from '../vendor/wireweave/src/fsm.js';
import { createDataSession } from '../vendor/wireweave/src/data.js';
import { NostrAuth } from '../vendor/wireweave/src/auth.js';
import { RelayPool } from '../vendor/wireweave/src/relay-pool.js';
import { sessionSeal } from '../vendor/wireweave/src/session-seal.js';

const NAMESPACE = 'glasswater-beach';

const digest = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);

export async function openTransport({ nostrTools, room, relays, iceServers, createPeerConnection, onData, onPeer, onGone }) {
  const auth = new NostrAuth({ nostrTools });
  const { privkey } = auth.generateKey();
  const pool = new RelayPool({ ...(relays ? { relays, fallbackRelays: [], autoRotate: false } : {}), verifyEvent: nostrTools.verifyEvent });
  const seal = sessionSeal({ nostrTools, secretKey: privkey, admits: () => true });
  const session = createDataSession({ fsm: createFSM(xstate), xstate, relayPool: pool, auth, namespace: NAMESPACE, seal, iceServers, ...(createPeerConnection ? { createPeerConnection } : {}) });
  session.addEventListener('data', ({ detail }) => { if (detail.unreliable) onData(detail.peerPubkey, new Uint8Array(detail.data)); });
  session.addEventListener('peer-open', ({ detail }) => { if (detail.unreliable) onPeer(detail.peerPubkey); });
  session.addEventListener('peer-closed', ({ detail }) => onGone(detail.peerPubkey));
  pool.connect();
  await session.connect(await digest(NAMESPACE + ':' + room), { displayName: 'walker' });
  const heal = setInterval(() => pool.heal?.(), 15000);
  return {
    send: (key, bytes) => session.sendUnreliable(key, bytes),
    async close() {
      clearInterval(heal);
      await session.disconnect();
      pool.disconnect();
    },
  };
}
