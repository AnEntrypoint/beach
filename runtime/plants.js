const QUANTISED_MAGIC = 0x31515747;
const HEADER_WORDS = 112;
const PLANT_COUNT = 27;
const WORD_COUNT = 2224700;
const STREAM_STEP = 1 / 8192;
const HALF_LEAST_EXPONENT = -14;
const LEAF_PADDING = 0.000002;
const U_LOW = -1;
const U_SPAN = 3;
const V_SPAN = 48;
const TONE_SCALE = 128;

export const PLANT_PACK_WORDS = 1400000;
export const PLANT_PACK_HEADER_WORDS = 56;

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function unpackPlants(bytes) {
  const packed = await inflate(bytes);
  if (new Uint32Array(packed, 0, 1)[0] !== QUANTISED_MAGIC) throw new Error('not a packed shore model');
  return unpackQuantised(packed);
}

const octToNormal = (x, y) => {
  let a = (x - 128) / 127, b = (y - 128) / 127;
  const c = 1 - Math.abs(a) - Math.abs(b);
  if (c < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)];
  const length = Math.hypot(a, b, c);
  return [a / length, b / length, c / length];
};

const normalToOct = (x, y, z) => {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / sum, b = y / sum;
  if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)];
  return Math.round(a * 127) + 128 | Math.round(b * 127) + 128 << 8;
};

const packedNormal = (x, y) => x === 0 ? 0 : octToNormal(x, y).reduce((total, part) => total * 256 + Math.round(127 * part + 128), 0);

function unpackQuantised(packed) {
  const [, nodeCount, triangleCount, vertexCount] = new Uint32Array(packed, 0, 4);
  const header = new Uint32Array(packed, 16, HEADER_WORDS);
  let offset = 16 + HEADER_WORDS * 4;
  const take = length => {
    const view = new Uint8Array(packed, offset, length);
    offset += length;
    return view;
  };
  const takeWide = length => {
    const low = take(length), high = take(length);
    return i => low[i] | high[i] << 8;
  };
  const counts = take(nodeCount);
  const kinds = take(triangleCount);
  const tones = take(triangleCount);
  const reference = takeWide(triangleCount * 3);
  const deltas = [0, 1, 2, 3, 4].map(() => takeWide(vertexCount));
  const normalX = take(vertexCount), normalY = take(vertexCount);

  const vertices = new Int32Array(vertexCount * 5);
  const previous = [0, 0, 0, 0, 0];
  for (let i = 0; i < vertexCount; i++) {
    for (let k = 0; k < 5; k++) {
      const zigzag = deltas[k](i);
      previous[k] = previous[k] + (zigzag >>> 1 ^ -(zigzag & 1)) & 0xffff;
      vertices[i * 5 + k] = k < 3 ? previous[k] << 16 >> 16 : previous[k];
    }
  }

  const floats = new Float32Array(WORD_COUNT);
  new Uint32Array(floats.buffer).set(header);
  let node = 0, triangle = 0, seen = 0, attributeRow = 0;
  const corners = [0, 0, 0];
  const u = at => vertices[at + 3] / 65535 * U_SPAN + U_LOW;
  const v = at => vertices[at + 4] / 65535 * V_SPAN;

  const walk = row => {
    const count = counts[node++];
    const low = [32767, 32767, 32767], high = [-32767, -32767, -32767];
    let following = row + 2;
    if (count === 0) {
      for (let child = 0; child < 2; child++) {
        const bounds = walk(following);
        following = bounds.following;
        for (let k = 0; k < 3; k++) {
          low[k] = Math.min(low[k], bounds.low[k]);
          high[k] = Math.max(high[k], bounds.high[k]);
        }
      }
    }
    for (let n = 0; n < count; n++, triangle++, following += 3, attributeRow += 2) {
      for (let corner = 0; corner < 3; corner++) {
        const back = reference(triangle * 3 + corner);
        corners[corner] = back === 0 ? seen++ : seen - back;
      }
      const into = following * 4, attributes = attributeRow * 4;
      const a = corners[0] * 5, b = corners[1] * 5, c = corners[2] * 5;
      for (let k = 0; k < 3; k++) {
        const x = vertices[a + k], y = vertices[b + k], z = vertices[c + k];
        low[k] = Math.min(low[k], x, y, z);
        high[k] = Math.max(high[k], x, y, z);
        floats[into + k] = x * STREAM_STEP;
        floats[into + 4 + k] = (y - x) * STREAM_STEP;
        floats[into + 8 + k] = (z - x) * STREAM_STEP;
      }
      floats[into + 3] = attributeRow;
      floats[into + 7] = kinds[triangle] + tones[triangle] / TONE_SCALE * .0625;
      floats[into + 11] = u(a);
      floats[attributes] = u(b);
      floats[attributes + 1] = u(c);
      floats[attributes + 2] = v(a);
      floats[attributes + 3] = v(b);
      floats[attributes + 4] = v(c);
      for (let i = 0; i < 3; i++) floats[attributes + 5 + i] = packedNormal(normalX[corners[i]], normalY[corners[i]]);
    }
    for (let k = 0; k < 3; k++) {
      floats[row * 4 + k] = low[k] * STREAM_STEP - LEAF_PADDING;
      floats[row * 4 + 4 + k] = high[k] * STREAM_STEP + LEAF_PADDING;
    }
    floats[row * 4 + 3] = following;
    floats[row * 4 + 7] = count;
    return { low, high, following };
  };

  for (let plant = 0; plant < PLANT_COUNT; plant++) {
    const [start, end] = floats.subarray(plant * 4, plant * 4 + 2);
    attributeRow = end;
    walk(start);
  }
  return floats;
}

const clamped = (value, low, high) => Math.min(high, Math.max(low, value));
const unorm = value => clamped(Math.round(value * 65535), 0, 65535);
const pair = (low, high) => (low | high << 16) >>> 0;
function half(value, round) {
  if (value === 0) return 0;
  const size = Math.abs(value);
  const exponent = Math.max(HALF_LEAST_EXPONENT, Math.floor(Math.log2(size)));
  const units = size * 2 ** (10 - exponent);
  const sign = value < 0 ? 0x8000 : 0;
  const magnitude = sign ? -round(-units) : round(units);
  return (exponent - HALF_LEAST_EXPONENT << 10) + magnitude | sign;
}
const gridPoint = value => Math.round(value / STREAM_STEP) & 0xffff;
const below = value => half(Math.floor(value / STREAM_STEP) * STREAM_STEP, Math.floor);
const above = value => half(Math.ceil(value / STREAM_STEP) * STREAM_STEP, Math.ceil);
const texU = value => unorm((value - U_LOW) / U_SPAN);
const texV = value => unorm(value / V_SPAN);

function packedOct(value) {
  if (value === 0) return 0;
  return normalToOct(((value >>> 16 & 255) - 128) / 127, ((value >>> 8 & 255) - 128) / 127, ((value & 255) - 128) / 127);
}

export function packPlantHeader(floats, out) {
  for (let plant = 0; plant < PLANT_COUNT; plant++) {
    out[plant * 2] = floats[plant * 4];
    out[plant * 2 + 1] = floats[plant * 4 + 1];
  }
  out[PLANT_COUNT * 2] = floats[PLANT_COUNT * 4];
  out[PLANT_COUNT * 2 + 1] = 0;
}

export function packPlant(floats, out, plant) {
  const corners = new Uint32Array(9);
  const [start, end, stop] = floats.subarray(plant * 4, plant * 4 + 3);
  for (let row = start; row < end;) {
    const at = row * 4, count = floats[at + 7];
    let to = row * 2;
    out[to++] = pair(below(floats[at]), below(floats[at + 1]));
    out[to++] = pair(below(floats[at + 2]), above(floats[at + 4]));
    out[to++] = pair(above(floats[at + 5]), above(floats[at + 6]));
    out[to] = (floats[at + 3] | count << 24) >>> 0;
    row += 2;
    for (let n = 0; n < count; n++, row += 3) {
      const from = row * 4;
      for (let k = 0; k < 3; k++) {
        corners[k] = gridPoint(floats[from + k]);
        corners[3 + k] = gridPoint(floats[from + k] + floats[from + 4 + k]);
        corners[6 + k] = gridPoint(floats[from + k] + floats[from + 8 + k]);
      }
      const tag = floats[from + 7], kind = Math.floor(tag);
      const tone = clamped(Math.round((tag - kind) * 16 * TONE_SCALE), 0, 255);
      let into = row * 2;
      for (let k = 0; k < 8; k += 2) out[into++] = pair(corners[k], corners[k + 1]);
      out[into++] = pair(corners[8], texU(floats[from + 11]));
      out[into] = (floats[from + 3] | kind << 20 | tone << 24) >>> 0;
    }
  }
  for (let row = end; row < stop; row += 2) {
    const at = row * 4;
    let to = row * 2;
    out[to++] = pair(texU(floats[at]), texU(floats[at + 1]));
    out[to++] = pair(texV(floats[at + 2]), texV(floats[at + 3]));
    out[to++] = pair(texV(floats[at + 4]), packedOct(floats[at + 5]));
    out[to] = pair(packedOct(floats[at + 6]), packedOct(floats[at + 7]));
  }
}
