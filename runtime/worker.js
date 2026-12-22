import { createRenderer } from './renderer.js';

const REPORT_EVERY = 500;
const never = new Promise(() => {});
Object.assign(globalThis, {
  on: () => {}, having: () => [], spawn: () => ({}), destroy: () => {},
  pointer: {}, pointers: new Map(), canvas: {}, me: {}, files: { bytes: () => never },
});

let renderer = null, reported = 0;

const handlers = {
  async create({ names, canvas, ...config }) {
    const modules = await Promise.all(names.map(name => import('../game/' + name + '.js')));
    renderer = await createRenderer({
      ...config, canvas, modules,
      progress: (done, total) => postMessage({ type: 'progress', done, total }),
      lost: message => postMessage({ type: 'lost', message }),
    });
    postMessage({ type: 'ready', features: renderer.features });
  },
  render({ frame }) {
    renderer.render(frame);
    const now = performance.now();
    const timings = now - reported > REPORT_EVERY ? renderer.timings() : null;
    if (timings) reported = now;
    postMessage({ type: 'drawn', timings, armed: renderer.armed() });
  },
  write({ name, offset, bytes }) {
    renderer.write(name, offset, bytes);
  },
  async read({ id, name, length }) {
    const bytes = await renderer.read(name, length);
    postMessage({ type: 'read', id, bytes }, [bytes]);
  },
  async settle() {
    await renderer.settled();
    postMessage({ type: 'settled', timings: renderer.timings(), memory: renderer.memory() });
  },
};

onmessage = async ({ data }) => {
  try {
    await handlers[data.type](data);
  } catch (error) {
    postMessage({ type: 'failed', message: error.message });
  }
};

postMessage({ type: 'hello', capable: Boolean(navigator.gpu && self.OffscreenCanvas) });
