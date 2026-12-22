import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createEphemeralRelay } from '../vendor/wireweave/src/ephemeral-relay.js';

const from = resolve(process.argv[2] ?? '../wireweave');
const require = createRequire(pathToFileURL(resolve(from, 'package.json')));
const { WebSocketServer } = require('ws');
const relay = createEphemeralRelay({ WebSocketServer, port: Number(process.argv[3]) || 7777 });
relay.wss.on('listening', () => console.log('relay listening on ' + relay.url));
