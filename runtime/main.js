import { createDevice, createMachine } from './gpu.js';
import { gpuApi } from './api.js';
import { readOptions } from './options.js';
import { createPacer, createSimClock } from './clock.js';
import { context as audio } from './sound.js';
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

const options = readOptions(location.search);
if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));

async function start() {
  say('Waking the graphics card…');
  const device = await createDevice({ timed: options.timed });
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
  const light = pointer.touch || options.fast;
  const frameLayout = await import(light ? '../game/phoneFrame.js' : '../game/wideFrame.js');
  const modules = [front, ...rest];
  const machine = await createMachine(device, {
    modules,
    passes: [...front.passes, ...frameLayout.passes],
    canvasFormat: format,
    asset,
    timed: options.timed,
    tier: options.tier,
    small: pointer.touch,
    progress: (done, total) => say('Building the tide… ' + done + ' of ' + total),
  });
  front.setTier(options.tier);
  globalThis.gpu = gpuApi(modules, machine);
  for (const handler of listeners.gpu) handler();

  const skip = new Set(light ? [] : ['phoneBakeGW']);
  const flags = new Set();
  const ceiling = Math.min(devicePixelRatio, 1);
  const adapt = options.fixed ? () => ceiling : createScale(ceiling);
  const pace = createPacer(options.cap);
  const clock = createSimClock(options.tier === 2 ? 30 : 60);
  const report = options.shown ? createStats(document.getElementById('stats')) : null;
  const { bench } = options;
  if (bench) front.replayBreak(bench.route);
  let last = performance.now(), frames = 0, ticks = 0, wanted = '', since = 0, extent = null;

  function measureExtent(now) {
    const next = [view.width, view.height].map(v => Math.max(1, Math.round(v * ceiling)));
    if (next.join() !== wanted) { wanted = next.join(); since = now; }
    if (!extent || now - since > 150) extent = next;
    return extent;
  }

  function tick(now) {
    if (!bench && !pace(now)) return requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const dt = bench ? 1 / 30 : Math.min(0.1, Math.max(0.001, elapsed / 1000));
    const scale = adapt(elapsed) / ceiling;
    const outputSize = measureExtent(now);
    const [width, height] = outputSize.map(v => Math.max(1, Math.round(v * scale)));
    if (screen.width !== outputSize[0] || screen.height !== outputSize[1]) [screen.width, screen.height] = outputSize;
    machine.resize(width, height);
    input.update(dt);
    const sim = bench ? { run: true, dt, frame: dt } : clock(dt, front.urgent());
    front.setSimDt(sim.dt);
    if (sim.run) front.setBank(++ticks % 2 ? 147456 : 0);
    front.step(dt);
    releaseLockWhenFree();
    for (const handler of listeners.frame) handler(now / 1000, dt);
    flags.clear();
    if (audio.state === 'running') flags.add('audio');
    machine.frame({ output: context.getCurrentTexture().createView(), outputSize, flags, skip, sim });
    input.settle();
    report?.(now, width, height, machine.timings);
    if (++frames === 2) say('');
    document.body.dataset.frames = frames;
    if (frames === bench?.frames) document.body.dataset.bench = JSON.stringify(Object.fromEntries(machine.timings()));
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

start().catch(error => {
  console.error(error);
  say(error.message);
});
