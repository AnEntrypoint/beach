import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [encoderFolder, rawPath, width, height, colorSpace, lambda, target, decodedPrefix] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const basisFolder = resolve(encoderFolder);
const createBasis = require(resolve(basisFolder, 'basis_encoder.js'));
const basis = await createBasis({ wasmBinary: readFileSync(resolve(basisFolder, 'basis_encoder.wasm')) });
basis.initializeBasis();

const srgb = colorSpace === 'srgb';
const rdo = Number(lambda);
const encoder = new basis.BasisEncoder();
encoder.setSliceSourceImage(0, new Uint8Array(readFileSync(rawPath)), Number(width), Number(height), basis.ldr_image_type.cRGBA32.value);
encoder.setCreateKTX2File(true);
encoder.setFormatMode(basis.basis_tex_format.cUASTC_LDR_4x4.value);
encoder.setPackUASTCFlags(2);
encoder.setRDOUASTC(rdo > 0);
if (rdo > 0) encoder.setRDOUASTCQualityScalar(rdo);
encoder.setKTX2UASTCSupercompression(true);
encoder.setMipGen(true);
encoder.setMipFilter(0);
encoder.setMipWrapping(true);
encoder.setPerceptual(srgb);
encoder.setMipSRGB(srgb);
encoder.setKTX2AndBasisSRGBTransferFunc(srgb);
const output = new Uint8Array(32 * 1024 * 1024);
const length = encoder.encode(output);
if (!length) throw new Error('encoding failed');
const bytes = output.slice(0, length);
writeFileSync(target, bytes);

const file = new basis.KTX2File(bytes);
if (!file.startTranscoding()) throw new Error('transcoding failed to start');
const checks = { bc7: basis.transcoder_texture_format.cTFBC7_RGBA.value, astc: basis.transcoder_texture_format.cTFRGBA32.value };
for (const [name, format] of Object.entries(checks)) {
  const decoded = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, format));
  if (!file.transcodeImage(decoded, 0, 0, 0, format, 0, -1, -1)) throw new Error('transcoding failed for ' + name);
  writeFileSync(decodedPrefix + '.' + name, decoded);
}
file.close();
file.delete();
encoder.delete();
