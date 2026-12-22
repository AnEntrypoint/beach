import { cachedFetch } from './cache.js';

const TRANSCODER = new URL('../vendor/basis-2.1.0/', import.meta.url);
const BLOCK_BYTES = 16;

const TARGETS = [
  { feature: 'texture-compression-astc', family: 'astc' },
  { feature: 'texture-compression-bc', family: 'bc' },
];

let worker = null, requests = 0;
const waiting = new Map();

const targetFor = device => TARGETS.find(target => device.features.has(target.feature));

export const compressedFeatures = TARGETS.map(target => target.feature);

export const supportsCompressed = device => targetFor(device) !== undefined;

function transcode(basis, bytes, family) {
  const file = new basis.KTX2File(bytes);
  try {
    if (!file.isValid() || !file.startTranscoding()) throw new Error('not a readable KTX2 texture');
    const blockWidth = family === 'astc' ? file.getBlockWidth() : 4;
    const blockHeight = family === 'astc' ? file.getBlockHeight() : 4;
    const target = family === 'bc' ? 'cTFBC7_RGBA'
      : blockWidth === 4 && blockHeight === 4 ? 'cTFASTC_4x4_RGBA'
      : 'cTFASTC_LDR_' + blockWidth + 'x' + blockHeight + '_RGBA';
    const format = basis.transcoder_texture_format[target].value;
    const levels = Array.from({ length: file.getLevels() }, (_, level) => {
      const blocks = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, format));
      if (!file.transcodeImage(blocks, level, 0, 0, format, 0, -1, -1)) throw new Error('level ' + level + ' failed to transcode');
      return blocks;
    });
    const name = family === 'bc' ? 'bc7-rgba-unorm' : 'astc-' + blockWidth + 'x' + blockHeight + '-unorm';
    return {
      width: file.getWidth(), height: file.getHeight(), blockWidth, blockHeight,
      format: file.isSRGB() ? name + '-srgb' : name, levels,
    };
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
  onmessage = async ({ data: { id, bytes, family } }) => {
    try {
      const image = run(await ready, new Uint8Array(bytes), family);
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

function transcodeInWorker(bytes, family) {
  worker ??= startWorker();
  return new Promise((resolve, reject) => {
    const id = ++requests;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, bytes, family }, [bytes]);
  });
}

export async function loadCompressed(device, url) {
  const target = targetFor(device);
  if (!target) return null;
  const response = await cachedFetch(url);
  if (!response.ok) throw new Error(url + ' answered ' + response.status);
  const { width, height, blockWidth, blockHeight, format, levels } = await transcodeInWorker(await response.arrayBuffer(), target.family);
  if (width % blockWidth || height % blockHeight) throw new Error(url + ' is not a whole number of blocks');
  const texture = device.createTexture({
    label: String(url),
    size: [width, height],
    format,
    mipLevelCount: levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  levels.forEach((blocks, level) => {
    const columns = Math.ceil(Math.max(1, width >> level) / blockWidth);
    const rows = Math.ceil(Math.max(1, height >> level) / blockHeight);
    device.queue.writeTexture({ texture, mipLevel: level }, blocks,
      { bytesPerRow: columns * BLOCK_BYTES, rowsPerImage: rows }, [columns * blockWidth, rows * blockHeight]);
  });
  return texture;
}
