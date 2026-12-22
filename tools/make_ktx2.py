import hashlib
import io
import json
import os
import pathlib
import struct
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

from make_small import TEXTURES, psnr

ENCODER_REPOSITORY = 'https://github.com/BinomialLLC/basis_universal.git'
ENCODER_COMMIT = '45d5f41015eecd9570d5a3f89ab9cc0037a25063'
ENCODER_FOLDERS = ['encoder', 'transcoder', 'zstd', 'example', 'example_capi', 'example_transcoding']
BC7_UNORM_DXGI = 98
COMMON = ['-ktx2', '-effort', '4', '-xuastc_arith', '-max_threads', '4', '-srgb']
RECIPES = {
    'rockFaceGW': ['-ldr_4x4i', '-quality', '92', '-mipmap'],
    'leafSurfaceGW': ['-ldr_4x4i', '-quality', '95', '-mipmap'],
    'sandPic': ['-ldr_4x4i', '-xs', '-xp', '-mipmap'],
    'eveningGW': ['-ldr_8x8i', '-quality', '85'],
}


def build_encoder(folder):
    source, build = folder / 'source', folder / 'build'
    binary = source / 'bin' / 'basisu'
    if not binary.exists():
        subprocess.run(['git', 'clone', '--quiet', '--filter=blob:none', '--no-checkout', ENCODER_REPOSITORY, source], check=True)
        subprocess.run(['git', '-C', source, 'sparse-checkout', 'set', *ENCODER_FOLDERS], check=True)
        subprocess.run(['git', '-C', source, 'checkout', '--quiet', ENCODER_COMMIT], check=True)
        subprocess.run(['cmake', '-S', source, '-B', build, '-DCMAKE_BUILD_TYPE=Release', '-DSSE=TRUE', '-DOPENCL=FALSE'], check=True)
        subprocess.run(['cmake', '--build', build, '--target', 'basisu', '--parallel', '4'], check=True)
    head = subprocess.run(['git', '-C', source, 'rev-parse', 'HEAD'], check=True, capture_output=True, text=True).stdout.strip()
    if head != ENCODER_COMMIT:
        raise SystemExit(f'{source} is not at the pinned encoder release')
    return binary


def decode_bc7(data, width, height):
    header = (b'DDS ' + struct.pack('<7I', 124, 0x81007, height, width, len(data), 0, 1) + bytes(44)
              + struct.pack('<2I4s5I', 32, 4, b'DX10', 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1000, 0, 0, 0, 0)
              + struct.pack('<5I', BC7_UNORM_DXGI, 3, 0, 1, 0))
    return np.asarray(Image.open(io.BytesIO(header + data)).convert('RGBA'))


def quality(decoded, original, cutout):
    if not cutout:
        return f'PSNR {psnr(decoded[..., :3], original[..., :3]):.2f}'
    weight = original[..., 3:] / 255
    error = (((decoded[..., :3].astype(float) - original[..., :3]) ** 2) * weight).sum() / (weight.sum() * 3)
    return f'PSNR where opaque {10 * np.log10(255 ** 2 / error):.2f} alpha {psnr(decoded[..., 3], original[..., 3]):.2f}'


def encode(name, encoder, images, work):
    prefix, kind = TEXTURES[name]
    source = next(p for p in images.glob(prefix + '*') if p.suffix != '.ktx2')
    cutout = kind == 'cutout'
    pixels = np.array(Image.open(source).convert('RGBA'))
    picture, stem = work / f'{name}.png', work / name
    Image.fromarray(pixels if cutout else pixels[..., :3]).save(picture, compress_level=1)
    subprocess.run([encoder, *COMMON, *RECIPES[name], '-file', picture, '-output_file', f'{stem}.ktx2'], check=True, capture_output=True, cwd=work)
    data = pathlib.Path(f'{stem}.ktx2').read_bytes()
    target = images / f'value.{hashlib.sha256(data).hexdigest()}.ktx2'
    target.write_bytes(data)
    script = pathlib.Path(__file__).with_name('decode_ktx2.mjs')
    info = json.loads(subprocess.run(['node', script, target, stem], check=True, capture_output=True, text=True).stdout)
    height, width = pixels.shape[:2]
    bc7 = decode_bc7(pathlib.Path(f'{stem}.bc7').read_bytes(), width, height)
    astc = np.frombuffer(pathlib.Path(f'{stem}.rgba').read_bytes(), np.uint8).reshape(height, width, 4)
    print(f'{name} {target.name} {width}x{height} {len(data)} bytes (image {source.stat().st_size}) '
          f'BC7 {quality(bc7, pixels, cutout)} | ASTC {quality(astc, pixels, cutout)} | transcode ms {info["milliseconds"]}', flush=True)


def main(images, cache, names):
    os.nice(10)
    images, cache = pathlib.Path(images).resolve(), pathlib.Path(cache).resolve()
    encoder = build_encoder(cache)
    with tempfile.TemporaryDirectory() as work:
        for name in names or RECIPES:
            encode(name, encoder, images, pathlib.Path(work))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
