import { createRenderer, asset } from './renderer.js';
import { connectWorker } from './remote.js';
import { gpuApi } from './api.js';
import { readOptions, claimRoom } from './options.js';
import { createPacer, createSimClock } from './clock.js';
import { context as audio } from './sound.js';
import { pointer, pointers, view, createControls, createBoxes, watchPointer, thumbStick, releaseLockWhenFree } from './input.js';
import settings from './settings.js';
import { createScale } from './scale.js';
import { createStats } from './stats.js';
import * as navigatorB from '../game/navigatorB.js';
import { createWoodcraft } from './woodcraft.js';

const MODULES = ['front', 'tide', 'swash', 'ripples', 'arrival', 'breakers', 'beach', 'look', 'barrelLight', 'pocket', 'bough', 'atmosphere', 'terrain', 'ocean', 'cover', 'soft'];
const screen = document.getElementById('screen');
const notice = document.getElementById('notice');
const say = text => { notice.textContent = text; notice.hidden = !text; };
claimRoom(location, history);
const options = readOptions(location.search);
if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));

const seedOf = text => [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0, 0x811c9dc5);

function benchPose(route, frame) {
  const s = frame / 30;
  const headway = Math.min(5.4, Math.max(0, (s - 1) * 3)) + Math.min(8, Math.max(0, (s - 8) * 3));
  return route === 2 ? { x: 0, z: 6 + Math.min(12, Math.max(0, 2 * (s - 2))) } : { x: -0.17 * headway, z: 6 - headway };
}

async function start() {
  say('Waking the graphics card…');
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
  const names = options.room ? [...MODULES, 'figures'] : MODULES;
  const [front, ...rest] = await Promise.all(names.map(name => import('../game/' + name + '.js')));
  const fell = await import('../game/fell.js');
  const { tickFell, fellFrame, placeFrame } = fell;
  const persistent = !options.bench && (options.woodcraft || options.room);
  fell.openWorld({ name: persistent && !options.room ? '' : null, seed: options.room ? seedOf(options.room) : 0, quality: options.tier, fresh: options.fresh });
  if (persistent) addEventListener('pagehide', fell.persist);
  const light = pointer.touch || options.fast;
  const [phone, wide] = await Promise.all(['phoneFrame', 'wideFrame'].map(name => import('../game/' + name + '.js')));
  const standIn = phone.passes.map(pass => ({ ...pass, standIn: true }));
  const bakes = front.passes.map(pass => pass.shader === 'phoneBakeGW' && !light ? { ...pass, standIn: true } : pass);
  const layout = light ? phone.passes : options.bench ? wide.passes : [...standIn, ...wide.passes.map(pass => ({ ...pass, late: true }))];
  const modules = [front, ...rest];
  const config = {
    canvas: screen,
    modules,
    names,
    passes: [...(!light && options.bench ? front.passes.filter(pass => pass.shader !== 'phoneBakeGW') : bakes), ...(options.props ? rest[MODULES.indexOf('soft') - 1].passes : []), ...layout, ...(options.room ? rest[names.indexOf('figures') - 1].figurePasses(light) : [])],
    timed: options.timed,
    tier: options.tier,
    small: pointer.touch,
    eager: options.bench !== null,
    generated: options.generated,
    looks: options.looks,
    later: options.woodcraft || options.room ? [] : ['fire', 'felled'],
    progress: (done, total) => say('Building the tide… ' + done + ' of ' + total),
    lost: message => say('The graphics device was lost. Reload the page. ' + message),
  };
  const remote = options.worker ? await connectWorker(screen) : null;
  const machine = remote ? await remote(config) : await createRenderer(config);
  front.setTier(options.tier, options.windowed);
  const woodcraft = options.woodcraft ? createWoodcraft(boxes, input.controls) : { wishes: () => ({}) };
  globalThis.gpu = gpuApi(modules, machine);
  const room = options.room ? (await import('../net/room.js')).joinRoom({ name: options.room, relay: options.relay, front, fell, fresh: options.fresh }) : null;
  if (room) globalThis.beachRoom = room.api;
  for (const handler of listeners.gpu) handler();

  const skip = new Set();
  const flags = new Set();
  const dense = Math.min(devicePixelRatio, 1);
  const ceiling = options.fixed ? dense : Math.min(devicePixelRatio, 2);
  const adapt = options.fixed ? () => ceiling : createScale(ceiling, dense);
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
    if (machine.busy() || (!bench && !pace(now))) return requestAnimationFrame(tick);
    const elapsed = now - last;
    last = now;
    const dt = bench ? 1 / 30 : Math.min(0.1, Math.max(0.001, elapsed / 1000));
    const scale = adapt(elapsed) / ceiling;
    const outputSize = measureExtent(now);
    const [width, height] = outputSize.map(v => Math.max(1, Math.round(v * scale)));
    input.update(dt);
    const sim = bench ? { run: true, dt, frame: dt } : clock(dt, front.urgent());
    front.setSimDt(sim.dt);
    if (sim.run) front.setBank(++ticks % 2 ? 147456 : 0);
    room?.before(sim);
    front.step(dt);
    const wishes = woodcraft.wishes(!machine.armed || machine.armed());
    if (bench) placeFrame(benchPose(bench.route, frames), 4 + frames / 30);
    const burning = !bench && tickFell(dt, { view: front.pose(), tool: front.tool(), reset: front.netState().reset, sim, ...wishes });
    releaseLockWhenFree();
    for (const handler of listeners.frame) handler(now / 1000, dt);
    flags.clear();
    if (audio.state === 'running') flags.add('audio');
    if (burning) flags.add('fire');
    if (!bench) fellFrame(flags);
    room?.after(sim, flags);
    machine.render({ size: [width, height], outputSize, flags, skip, sim });
    input.settle();
    report?.(now, width, height, machine.timings);
    if (++frames === 2) say('');
    document.body.dataset.frames = frames;
    if (frames === bench?.frames) machine.settled().then(() => { document.body.dataset.memory = machine.memory();
      document.body.dataset.bench = JSON.stringify(Object.fromEntries(machine.timings())); });
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

start().catch(error => {
  console.error(error);
  say(error.message);
});
