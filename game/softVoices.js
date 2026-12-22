function random(seed) {
  let state = seed * 2654435761 >>> 0 || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296 * 2 - 1;
  };
}

const onePole = (rate, cutoff) => {
  let held = 0;
  return (x, hz = cutoff) => held += (x - held) * (1 - Math.exp(-6.28318 * hz / rate));
};

function normalise(data, peak) {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < data.length; i++) data[i] *= peak / top;
  return data;
}

function seamless(data, fade) {
  const out = data.slice(0, data.length - fade);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] = out[i] * Math.sqrt(k) + data[out.length + i] * Math.sqrt(1 - k);
  }
  return out;
}

const SHELL = [[540, .034, 1], [905, .024, .7], [1490, .015, .45], [2320, .008, .25]];
const TIMBER = [[212, .05, .8], [486, .03, .55]];
const KNOCKS = [
  { modes: SHELL.map(([f, t, a]) => [f, t * .35, a * .3]), thud: 1.3, cutoff: 420, click: .08, decay: .028 },
  { modes: [...SHELL, ...TIMBER], thud: .35, cutoff: 1600, click: .5, decay: .008 },
  { modes: SHELL.flatMap(([f, t, a]) => [[f, t, a], [f * 1.13, t * .8, a * .7]]), thud: .12, cutoff: 2600, click: .7, decay: .005 },
];

export function knock(rate, surface, seed) {
  const { modes, thud, cutoff, click, decay } = KNOCKS[surface], noise = random(seed);
  const data = new Float32Array(Math.round(rate * .22));
  const low = onePole(rate, cutoff), lower = onePole(rate, cutoff);
  const detune = modes.map(() => 1 + noise() * .04), phase = modes.map(() => noise() * .6);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, onset = Math.min(1, t / .0012);
    let v = 0;
    for (let k = 0; k < modes.length; k++) {
      const [f, tau, a] = modes[k];
      v += a * Math.exp(-t / tau) * Math.sin(6.28318 * f * detune[k] * t + phase[k]);
    }
    const n = noise();
    v += thud * 3 * lower(low(n)) * Math.exp(-t / decay) + click * n * Math.exp(-t / .0016);
    data[i] = v * onset;
  }
  return normalise(data, .9);
}

export function splash(rate, size, seed) {
  const noise = random(seed), length = .28 + .5 * size;
  const data = new Float32Array(Math.round(rate * (length + .25)));
  const low = onePole(rate, 3000), rumble = onePole(rate, 140);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, envelope = Math.min(1, t / .006) * Math.exp(-t / (length * .28));
    const sheet = low(noise(), 500 + 4200 * Math.exp(-t / (length * .3)));
    data[i] = (sheet - rumble(sheet)) * envelope * 1.6;
  }
  const bubbles = Math.round(10 + 34 * size);
  for (let b = 0; b < bubbles; b++) {
    const start = Math.floor(rate * (.012 + Math.pow(Math.abs(noise()), 1.6) * length));
    const pitch = 380 + Math.pow(Math.abs(noise()), 2) * (2600 - 1700 * size);
    const tau = .008 + Math.abs(noise()) * .022, loud = (.08 + .22 * Math.abs(noise())) * Math.exp(-start / rate / length);
    let angle = 0;
    for (let i = 0; i < rate * tau * 5 && start + i < data.length; i++) {
      const t = i / rate;
      angle += 6.28318 * pitch * (1 + t / tau * .22) / rate;
      data[start + i] += Math.sin(angle) * Math.exp(-t / tau) * Math.min(1, t / .002) * loud;
    }
  }
  return normalise(data, .85);
}

export function slap(rate, seed) {
  const noise = random(seed), data = new Float32Array(Math.round(rate * .5));
  const low = onePole(rate, 900), mouth = onePole(rate, 1400), body = onePole(rate, 220);
  let angle = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, onset = Math.min(1, t / .002);
    const wet = mouth(low(noise()));
    const wobble = 1 + .16 * Math.sin(6.28318 * 11 * t) * Math.exp(-t / .2);
    angle += 6.28318 * (96 + 70 * Math.exp(-t / .045)) * wobble / rate;
    data[i] = onset * ((wet - body(wet)) * 2.4 * Math.exp(-t / .022) + Math.sin(angle) * Math.exp(-t / .12) * (.75 + .25 * Math.sin(6.28318 * 11 * t)));
  }
  return normalise(data, .85);
}

export function flap(rate, seed) {
  const noise = random(seed), data = new Float32Array(Math.round(rate * .28));
  const low = onePole(rate, 1100), bottom = onePole(rate, 110), crisp = onePole(rate, 3800);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, n = noise();
    const air = low(n);
    data[i] = (air - bottom(air)) * Math.min(1, t / .012) * Math.exp(-t / .055) * 2
      + (n - crisp(n)) * .2 * Math.exp(-t / .03) * Math.min(1, t / .004);
  }
  return normalise(data, .8);
}

export function rustle(rate, seed) {
  const noise = random(seed), fade = Math.round(rate * .25);
  const data = new Float32Array(Math.round(rate * 2) + fade);
  const top = onePole(rate, 3300), soft = onePole(rate, 4200), bottom = onePole(rate, 700), swell = onePole(rate, 9), grain = onePole(rate, 70);
  for (let i = 0; i < data.length; i++) {
    const band = soft(top(noise()));
    const creases = Math.abs(grain(noise())) * 9, breath = .55 + swell(noise()) * 14;
    data[i] = (band - bottom(band)) * Math.max(0, breath) * (.35 + creases);
  }
  return normalise(seamless(data, fade), .7);
}

export function wobble(rate) {
  const data = new Float32Array(rate), squish = onePole(rate, 500), noise = random(17);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, sway = Math.sin(6.28318 * 7 * t);
    const tone = Math.sin(6.28318 * 92 * t + 2.2 * sway) + .45 * Math.sin(6.28318 * 184 * t + 3.1 * sway) + .2 * Math.sin(6.28318 * 276 * t + sway);
    data[i] = tone * (.55 + .45 * Math.sin(6.28318 * 7 * t + 1.3)) + squish(noise()) * .5 * Math.max(0, sway) * Math.sin(3.14159 * t);
  }
  return normalise(data, .6);
}

export function roll(rate, seed) {
  const noise = random(seed), fade = Math.round(rate * .15);
  const data = new Float32Array(rate + fade);
  const low = onePole(rate, 700), lower = onePole(rate, 700), hiss = onePole(rate, 2600);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, n = noise();
    const bump = .45 + .55 * Math.pow(Math.max(0, Math.sin(6.28318 * 8 * t)), 3);
    data[i] = lower(low(n)) * bump * 3 + (n - hiss(n)) * .05 * bump;
  }
  return normalise(seamless(data, fade), .6);
}
