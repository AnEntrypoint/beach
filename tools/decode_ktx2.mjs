import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [source, prefix] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const folder = fileURLToPath(new URL('../vendor/basis-2.1.0/', import.meta.url));
const basis = await require(folder + 'basis_transcoder.js')({ wasmBinary: readFileSync(folder + 'basis_transcoder.wasm') });
basis.initializeBasis();

const file = new basis.KTX2File(new Uint8Array(readFileSync(source)));
if (!file.startTranscoding()) throw new Error('transcoding failed to start');
const width = file.getWidth(), height = file.getHeight();
const formats = basis.transcoder_texture_format;
const timed = {};
for (const [name, format] of [['bc7', formats.cTFBC7_RGBA], ['rgba', formats.cTFRGBA32]]) {
  const started = performance.now();
  for (let level = file.getLevels() - 1; level >= 0; level--) {
    const decoded = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, format.value));
    if (!file.transcodeImage(decoded, level, 0, 0, format.value, 0, -1, -1)) throw new Error('transcoding failed for ' + name);
    if (level === 0) writeFileSync(prefix + '.' + name, decoded);
  }
  timed[name] = Math.round(performance.now() - started);
}
file.close();
file.delete();
console.log(JSON.stringify({ width, height, milliseconds: timed }));
