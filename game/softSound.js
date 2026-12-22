import { context, live, sample, play, loop, place } from '../runtime/sound.js';
import { knock, splash, slap, flap, rustle, wobble, roll } from './softVoices.js';
import { readOptions } from '../runtime/options.js';
import { pose } from './front.js';
import { heard } from './soft.js';

const NUTS = [16, 28];
let bank = null, reading = false, seen = null, last = {};
const loops = new Map();

function voices() {
  const rate = context.sampleRate, three = make => [1, 2, 3].map(seed => sample(make(seed)));
  return bank ??= {
    knocks: [0, 1, 2].map(surface => three(seed => knock(rate, surface, seed * 7 + surface))),
    splashes: [.15, .55, 1].map(size => three(seed => splash(rate, size, seed * 11))),
    slaps: three(seed => slap(rate, seed * 5)),
    flaps: three(seed => flap(rate, seed * 3)),
    rustle: sample(rustle(rate, 23)),
    wobble: sample(wobble(rate)),
    roll: sample(roll(rate, 41)),
  };
}

const any = list => list[Math.random() * list.length | 0];

function once(key, buffers, at, loudness, spread = .08) {
  const now = context.currentTime;
  if (now - (last[key] ?? -1) < .075) return;
  last[key] = now;
  const { gain, pan } = place(heard[at], heard[at + 2], pose());
  if (gain * loudness > .004) play(any(buffers), { gain: gain * loudness, pan, rate: 1 + (Math.random() - .5) * spread * 2 });
}

function held(key, buffer, at, loudness, rate = 1) {
  let voice = loops.get(key);
  if (!voice) {
    if (loudness < .006) return;
    loops.set(key, voice = { ...loop(buffer), quiet: context.currentTime });
  }
  const { gain, pan } = place(heard[at], heard[at + 2], pose());
  if (loudness >= .006) voice.quiet = context.currentTime;
  voice.set({ gain: gain * loudness, pan, rate });
  if (context.currentTime - voice.quiet > 2) { voice.stop(); loops.delete(key); }
}

const unit = v => Math.max(0, Math.min(1, v));

function react() {
  const b = voices();
  const fresh = at => heard[at] !== seen[at];
  const size = strength => b.splashes[strength > 1.8 ? 2 : strength > .9 ? 1 : 0];
  if (fresh(4)) once('flap', b.flaps, 0, .1 + .35 * unit(heard[5] / 2), .15);
  if (fresh(6)) once('clothSplash', size(heard[7]), 0, .15 + .4 * unit(heard[7] / 2.5));
  held('rustle', b.rustle, 0, .3 * unit((heard[3] - .03) / .6), .85 + .35 * unit(heard[3]));
  if (fresh(12)) once('slap', b.slaps, 8, .12 + .5 * unit(heard[13] / 2), .12);
  if (fresh(14)) once('jellySplash', size(heard[15]), 8, .2 + .5 * unit(heard[15] / 2.5));
  held('wobble', b.wobble, 8, .34 * unit((heard[11] - .025) / .35), .9 + .25 * unit(heard[11]));
  for (const [k, at] of NUTS.entries()) {
    if (fresh(at + 4)) once('knock' + k, b.knocks[heard[at + 6] | 0], at, .08 + .6 * unit((heard[at + 5] - .3) / 2.2));
    if (fresh(at + 8)) once('splash' + k, size(heard[at + 9]), at, .2 + .55 * unit(heard[at + 9] / 3));
    held('roll' + k, b.roll, at, .22 * unit((heard[at + 3] - .08) / .9), .7 + .6 * unit(heard[at + 3] / 2));
  }
}

const enabled = globalThis.location && readOptions(location.search).props;

if (enabled) on('frame', () => {
  if (reading || !globalThis.gpu || !live()) return;
  reading = true;
  gpu.readBuffer(heard).then(() => {
    if (seen) react();
    seen = heard.slice();
    reading = false;
  });
});
