import concurrent.futures
import hashlib
import io
import pathlib
import struct
import subprocess
import sys
import tempfile
import urllib.request

import numpy as np
from PIL import Image

from make_small import TEXTURES, halve, psnr

ENCODER_SOURCE = 'https://raw.githubusercontent.com/BinomialLLC/basis_universal/v2_1_0/webgl/encoder/build/'
ENCODER_FILES = {
    'basis_encoder.js': '19743a4e7419e6f9140b5d9da2a1d5fab116d4c838e417994e515921f70b59ce',
    'basis_encoder.wasm': '725edb82cd86737211bed1a9124902f065afd4bad87f784476b37f5dad32b6aa',
}
RDO_LAMBDA = {'leafSurfaceGW': 1.0}
UNSAMPLED_CHANNEL = {'rockReliefGW': 2}
LARGER_THAN_WORTH = {'eveningGW'}
BC7_UNORM_DXGI = 98


def fetch_encoder(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, digest in ENCODER_FILES.items():
        target = folder / name
        if not target.exists():
            urllib.request.urlretrieve(ENCODER_SOURCE + name, target)
        if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
            raise SystemExit(f'{target} does not match the pinned encoder release')


def decode_bc7(data, width, height):
    header = (b'DDS ' + struct.pack('<7I', 124, 0x81007, height, width, len(data), 0, 1) + bytes(44)
              + struct.pack('<2I4s5I', 32, 4, b'DX10', 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1000, 0, 0, 0, 0)
              + struct.pack('<5I', BC7_UNORM_DXGI, 3, 0, 1, 0))
    return np.asarray(Image.open(io.BytesIO(header + data)).convert('RGBA'))


def quality(decoded, original, name):
    channels = [0, 1] if name == 'rockReliefGW' else [0, 1, 2]
    text = f'PSNR {psnr(decoded[..., channels], original[..., channels]):.2f}'
    if name == 'leafSurfaceGW':
        text += f' alpha {psnr(decoded[..., 3], original[..., 3]):.2f}'
    return text


def encode(job, encoder, images, work):
    name, variant, pixels, kind, source_bytes = job
    height, width = pixels.shape[:2]
    stem = work / f'{name}.{variant}'
    pixels.tofile(f'{stem}.raw')
    script = pathlib.Path(__file__).with_name('encode_ktx2.mjs')
    colour_space = 'linear' if kind == 'data' else 'srgb'
    subprocess.run(['node', script, encoder, f'{stem}.raw', str(width), str(height), colour_space,
                    str(RDO_LAMBDA.get(name, 0)), f'{stem}.ktx2', stem], check=True, capture_output=True)
    data = pathlib.Path(f'{stem}.ktx2').read_bytes()
    target = images / f'value.{hashlib.sha256(data).hexdigest()}.ktx2'
    target.write_bytes(data)
    bc7 = decode_bc7(pathlib.Path(f'{stem}.bc7').read_bytes(), width, height)
    astc = np.frombuffer(pathlib.Path(f'{stem}.astc').read_bytes(), np.uint8).reshape(height, width, 4)
    return (f'{name} {variant} {target.name} {width}x{height} {len(data)} bytes (image {source_bytes}) '
            f'BC7 {quality(bc7, pixels, name)} | ASTC {quality(astc, pixels, name)}')


def jobs(images):
    for name, (prefix, kind) in TEXTURES.items():
        if kind == 'basis' or name in LARGER_THAN_WORTH:
            continue
        source = next(p for p in images.glob(prefix + '*') if p.suffix != '.ktx2')
        pixels = np.array(Image.open(source).convert('RGBA'))
        if name in UNSAMPLED_CHANNEL:
            pixels[..., UNSAMPLED_CHANNEL[name]] = 0
        yield name, 'full', pixels, kind, source.stat().st_size
        yield name, 'small', np.array(Image.fromarray(halve(pixels, kind)).convert('RGBA')), kind, source.stat().st_size


def main(images, encoder):
    images, encoder = pathlib.Path(images), pathlib.Path(encoder)
    fetch_encoder(encoder)
    with tempfile.TemporaryDirectory() as work, concurrent.futures.ThreadPoolExecutor(12) as pool:
        for line in pool.map(lambda job: encode(job, encoder, images, pathlib.Path(work)), jobs(images)):
            print(line, flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
