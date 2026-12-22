export const context = globalThis.AudioContext ? new AudioContext() : null;
export const output = context?.destination;

const wake = () => { if (context.state === 'suspended') context.resume(); };
if (context) for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, wake, { capture: true });

export const live = () => context?.state === 'running';

export function sample(data) {
  const buffer = context.createBuffer(1, data.length, context.sampleRate);
  buffer.getChannelData(0).set(data);
  return buffer;
}

export function place(x, z, listener) {
  const dx = x - listener.x, dz = z - listener.z, away = Math.hypot(dx, dz);
  const side = dx * Math.cos(listener.yaw) + dz * Math.sin(listener.yaw);
  return { gain: away > 40 ? 0 : 2 / (2 + Math.max(0, away - 2) * 1.2), pan: Math.max(-.85, Math.min(.85, side / (away + .6))) };
}

function route(gain, pan) {
  const level = context.createGain(), side = context.createStereoPanner();
  level.gain.value = gain;
  side.pan.value = pan;
  level.connect(side).connect(output);
  return { level, side };
}

export function play(buffer, { gain, pan, rate = 1 }) {
  const source = context.createBufferSource(), { level } = route(gain, pan);
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(level);
  source.start();
}

export function loop(buffer) {
  const source = context.createBufferSource(), { level, side } = route(0, 0);
  source.buffer = buffer;
  source.loop = true;
  source.connect(level);
  source.start();
  return {
    set({ gain, pan, rate = 1 }) {
      level.gain.setTargetAtTime(gain, context.currentTime, .07);
      side.pan.setTargetAtTime(pan, context.currentTime, .07);
      source.playbackRate.setTargetAtTime(rate, context.currentTime, .1);
    },
    stop() { source.stop(context.currentTime + .4); },
  };
}
