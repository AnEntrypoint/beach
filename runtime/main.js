import { createDevice, createMachine } from './gpu.js';
import { pointer, pointers, view, createControls, createBoxes, watchPointer, thumbStick, releaseLockWhenFree } from './input.js';
import settings from './settings.js';
import { createScale } from './scale.js';
import { createStats } from './stats.js';
import * as navigatorB from '../game/navigatorB.js';

const MODULES = ['front', 'tide', 'swash', 'ripples', 'arrival', 'breakers', 'beach', 'look', 'barrelLight', 'pocket', 'bough'];
const screen = document.getElementById('screen');
const notice = document.getElementById('notice');
const say = text => { notice.textContent = text; notice.hidden = !text; };
const asset = async path => {
  const response = await fetch(new URL('../game/' + path, import.meta.url));
  if (!response.ok) throw new Error(path + ' answered ' + response.status);
  return response;
};

const options = new URLSearchParams(location.search);
const quality = options.get('quality');
const timed = options.has('stats');
if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));

async function start() {
  say('Waking the graphics card…');
  const device = await createDevice({ timed });
  device.lost.then(info => say('The graphics device was lost. Reload the page. ' + info.message));
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = screen.getContext('webgpu');
  context.configure({ device, format, alphaMode: 'opaque' });

  const input = createControls(navigatorB.schema, navigatorB.starts);
  const boxes = createBoxes(document.getElementById('boxes'));
  const me = { name: 'you' };
  const things = [
    { player: me, navigatorB: input.controls },
    ...Object.entries(settings).map(([name, fields]) => ({ [name]: Object.fromEntries(Object.entries(fields).map(([k, value]) => [k, { value }])) })),
  ];
  const listeners = { gpu: [], frame: [] };

  Object.assign(globalThis, {
    pointer, pointers, canvas: view, me,
    on: (type, handler) => listeners[type].push(handler),
    having: (...names) => things.filter(thing => names.every(name => name in thing)),
    spawn: boxes.spawn,
    destroy: boxes.destroy,
    files: { bytes: async path => new Uint8Array(await (await asset(path)).arrayBuffer()) },
  });

  watchPointer(screen);
  if (pointer.touch) {
    const stick = document.getElementById('stick');
    stick.hidden = false;
    thumbStick(stick);
  }
  const measure = () => { view.width = screen.clientWidth; view.height = screen.clientHeight; };
  addEventListener('resize', measure);
  measure();

  say('Reading the shore…');
  const [front, ...rest] = await Promise.all(MODULES.map(name => import('../game/' + name + '.js')));
  const light = pointer.touch || quality === 'fast';
  const frameLayout = await import(light ? '../game/phoneFrame.js' : '../game/wideFrame.js');
  const machine = await createMachine(device, {
    modules: [front, ...rest],
    passes: [...front.passes, ...frameLayout.passes],
    canvasFormat: format,
    asset,
    timed,
    progress: (done, total) => say('Building the tide… ' + done + ' of ' + total),
  });
  globalThis.gpu = machine.api;
  for (const handler of listeners.gpu) handler();

  const skip = new Set(['storeWaveGW', ...(light ? [] : ['phoneBakeGW'])]);
  const ceiling = Math.min(devicePixelRatio, 1);
  const adapt = quality === 'sharp' ? () => ceiling : createScale(ceiling);
  const report = timed ? createStats(document.getElementById('stats')) : null;
  let last = performance.now(), frames = 0;

  function tick(now) {
    const elapsed = now - last;
    last = now;
    const dt = Math.min(0.1, Math.max(0.001, elapsed / 1000));
    const scale = adapt(elapsed);
    const width = Math.max(1, Math.round(view.width * scale)), height = Math.max(1, Math.round(view.height * scale));
    if (screen.width !== width || screen.height !== height) { screen.width = width; screen.height = height; }
    machine.resize(width, height);
    input.update(dt);
    front.step(dt);
    releaseLockWhenFree();
    for (const handler of listeners.frame) handler(now / 1000, dt);
    machine.frame(dt, context.getCurrentTexture().createView(), skip);
    input.settle();
    report?.(now, width, height, machine.timings);
    if (++frames === 2) say('');
    document.body.dataset.frames = frames;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

start().catch(error => {
  console.error(error);
  say(error.message);
});
