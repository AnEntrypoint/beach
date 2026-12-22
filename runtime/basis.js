const TRANSCODER = new URL('../vendor/basis-2.1.0/', import.meta.url);
const BLOCK_BYTES = 16;
const BLOCK_SIDE = 4;
const PLANT_MAGIC = 0x31505747;
const PLANT_HEADER_WORDS = 112;
const PLANT_COUNT = 27;

const TARGETS = [
  { feature: 'texture-compression-bc', transcode: 'cTFBC7_RGBA', format: 'bc7-rgba-unorm' },
  { feature: 'texture-compression-astc', transcode: 'cTFASTC_4x4_RGBA', format: 'astc-4x4-unorm' },
];

let worker = null, requests = 0;
const waiting = new Map();

const targetFor = device => TARGETS.find(target => device.features.has(target.feature));

export const compressedFeatures = TARGETS.map(target => target.feature);

export const supportsCompressed = device => targetFor(device) !== undefined;

function transcode(basis, bytes, targetName) {
  const file = new basis.KTX2File(bytes);
  try {
    if (!file.isValid() || !file.startTranscoding()) throw new Error('not a readable KTX2 texture');
    const format = basis.transcoder_texture_format[targetName].value;
    const levels = Array.from({ length: file.getLevels() }, (_, level) => {
      const blocks = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, format));
      if (!file.transcodeImage(blocks, level, 0, 0, format, 0, -1, -1)) throw new Error('level ' + level + ' failed to transcode');
      return blocks;
    });
    return { width: file.getWidth(), height: file.getHeight(), srgb: Boolean(file.isSRGB()), levels };
  } finally {
    file.close();
    file.delete();
  }
}

function serve(transcoderFolder, run) {
  importScripts(transcoderFolder + 'basis_transcoder.js');
  const ready = fetch(transcoderFolder + 'basis_transcoder.wasm')
    .then(response => {
      if (!response.ok) throw new Error('transcoder answered ' + response.status);
      return response.arrayBuffer();
    })
    .then(wasmBinary => BASIS({ wasmBinary }))
    .then(basis => {
      basis.initializeBasis();
      return basis;
    });
  onmessage = async ({ data: { id, bytes, targetName } }) => {
    try {
      const image = run(await ready, new Uint8Array(bytes), targetName);
      postMessage({ id, image }, image.levels.map(level => level.buffer));
    } catch (error) {
      postMessage({ id, failure: String(error && error.message || error) });
    }
  };
}

function startWorker() {
  const source = '(' + serve + ')(' + JSON.stringify(TRANSCODER.href) + ',' + transcode + ');';
  const started = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
  started.onmessage = ({ data: { id, image, failure } }) => {
    const request = waiting.get(id);
    waiting.delete(id);
    if (failure) request.reject(new Error(failure));
    else request.resolve(image);
  };
  started.onerror = event => {
    for (const request of waiting.values()) request.reject(new Error('transcoder worker failed: ' + event.message));
    waiting.clear();
    started.terminate();
    worker = null;
  };
  return started;
}

function transcodeInWorker(bytes, targetName) {
  worker ??= startWorker();
  return new Promise((resolve, reject) => {
    const id = ++requests;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, bytes, targetName }, [bytes]);
  });
}

export async function loadCompressed(device, url) {
  const target = targetFor(device);
  if (!target) return null;
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' answered ' + response.status);
  const { width, height, srgb, levels } = await transcodeInWorker(await response.arrayBuffer(), target.transcode);
  const texture = device.createTexture({
    label: String(url),
    size: [width, height],
    format: srgb ? target.format + '-srgb' : target.format,
    mipLevelCount: levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  levels.forEach((blocks, level) => {
    const columns = Math.ceil(Math.max(1, width >> level) / BLOCK_SIDE);
    const rows = Math.ceil(Math.max(1, height >> level) / BLOCK_SIDE);
    device.queue.writeTexture({ texture, mipLevel: level }, blocks,
      { bytesPerRow: columns * BLOCK_BYTES, rowsPerImage: rows }, [columns * BLOCK_SIDE, rows * BLOCK_SIDE]);
  });
  return texture;
}

export async function unpackPlants(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const packed = await new Response(stream).arrayBuffer();
  const [magic, wordCount, nodeCount, triangleCount, attributeCount] = new Uint32Array(packed, 0, 5);
  if (magic !== PLANT_MAGIC) throw new Error('not a packed shore model');
  let offset = 20;
  const take = (Type, length) => {
    const view = new Type(packed, offset, length);
    offset += Math.ceil(view.byteLength / 4) * 4;
    return view;
  };
  const header = take(Uint32Array, PLANT_HEADER_WORDS);
  const counts = take(Uint8Array, nodeCount);
  const bounds = take(Uint32Array, nodeCount * 6);
  const positions = take(Uint32Array, triangleCount * 9);
  const tags = take(Uint32Array, triangleCount * 2);
  const attributeStreams = [2, 3, 3].map(width => ({ width, values: take(Uint32Array, attributeCount * width) }));

  const words = new Uint32Array(wordCount);
  const floats = new Float32Array(words.buffer);
  words.set(header);
  let node = 0, triangle = 0, attribute = 0, attributeRow = 0;

  const walk = (row, parent) => {
    const own = node++;
    const count = counts[own];
    const at = row * 4;
    for (let k = 0; k < 6; k++) {
      const slot = k < 3 ? k : k + 1;
      words[at + slot] = bounds[own * 6 + k] ^ (parent < 0 ? 0 : words[parent + slot]);
    }
    let following = row + 2;
    if (count === 0) following = walk(walk(following, at), at);
    for (let n = 0; n < count; n++, triangle++, following += 3, attributeRow += 2) {
      const into = following * 4, from = triangle * 9;
      for (let k = 0; k < 3; k++) {
        words[into + k] = positions[from + k];
        words[into + 4 + k] = positions[from + 3 + k];
        words[into + 8 + k] = positions[from + 6 + k];
      }
      floats[into + 3] = attributeRow;
      words[into + 7] = tags[triangle * 2];
      words[into + 11] = tags[triangle * 2 + 1];
    }
    floats[at + 3] = following;
    floats[at + 7] = count;
    return following;
  };

  for (let plant = 0; plant < PLANT_COUNT; plant++) {
    const [start, end, stop] = floats.subarray(plant * 4, plant * 4 + 3);
    attributeRow = end;
    walk(start, -1);
    for (let at = end * 4; at < stop * 4; at += 8, attribute++) {
      let slot = at;
      for (const { width, values } of attributeStreams) {
        for (let k = 0; k < width; k++) words[slot++] = values[attribute * width + k];
      }
    }
  }
  return floats;
}
