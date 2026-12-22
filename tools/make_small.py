import hashlib
import io
import pathlib
import sys

import numpy as np
from PIL import Image

QUALITY = 95

TEXTURES = {
    'rockFaceGW': ('value.ea48', 'color'),
    'rockReliefGW': ('value.c642', 'data'),
    'leafSurfaceGW': ('value.3b76', 'cutout'),
    'palmBark': ('value.1ade', 'color'),
    'eveningGW': ('value.033c', 'color'),
    'sandPic': ('value.8f6d', 'color'),
    'poreBasisGW': ('value.7f9b', 'basis'),
}


def to_linear(v):
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def to_srgb(v):
    return np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 0), 1 / 2.4) - .055)


def resize(plane, size):
    return np.asarray(Image.fromarray(plane.astype(np.float32), 'F').resize(size, Image.LANCZOS), np.float32)


def halve(pixels, kind):
    size = (pixels.shape[1] // 2, pixels.shape[0] // 2)
    values = pixels.astype(np.float32) / 255
    if kind == 'data':
        out = np.stack([resize(values[..., k], size) for k in range(values.shape[2])], 2)
        return np.round(np.clip(out, 0, 1) * 255).astype(np.uint8)
    color = to_linear(values[..., :3])
    weight = np.ones_like(values[..., :1])
    if kind == 'cutout':
        weight = np.maximum(values[..., 3:], 1 / 255)
    small_weight = np.maximum(resize(weight[..., 0], size), 1 / 255)
    out = np.stack([resize(color[..., k] * weight[..., 0], size) / small_weight for k in range(3)], 2)
    out = to_srgb(np.clip(out, 0, 1))
    if kind == 'cutout':
        out = np.concatenate([out, np.clip(resize(values[..., 3], size), 0, 1)[..., None]], 2)
    return np.round(np.clip(out, 0, 1) * 255).astype(np.uint8)


def psnr(a, b):
    error = ((a.astype(float) - b.astype(float)) ** 2).mean()
    return float('inf') if error == 0 else 10 * np.log10(255 ** 2 / error)


def stand_in(pixels, kind):
    values = pixels.astype(np.float64) / 255
    if kind in ('data', 'basis'):
        mean = values[..., :3].reshape(-1, 3).mean(0)
        alpha = 1.0
    elif kind == 'cutout':
        weight = values[..., 3:]
        mean = (to_linear(values[..., :3]) * weight).reshape(-1, 3).sum(0) / weight.sum()
        alpha = float(weight.mean())
    else:
        mean = to_linear(values[..., :3]).reshape(-1, 3).mean(0)
        alpha = 1.0
    return [int(round(float(v) * 255)) for v in (*mean, alpha)]


def encode(pixels, kind):
    buffer = io.BytesIO()
    image = Image.fromarray(pixels)
    if kind == 'data':
        image.save(buffer, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    else:
        image.save(buffer, 'WEBP', quality=QUALITY, alpha_quality=100, method=6, exact=True)
    return buffer.getvalue()


def main(folder):
    folder = pathlib.Path(folder)
    for name, (prefix, kind) in TEXTURES.items():
        source = next(p for p in folder.glob(prefix + '*') if p.suffix != '.ktx2')
        image = Image.open(source)
        pixels = np.asarray(image.convert('RGBA' if image.mode == 'RGBA' else 'RGB'))
        print(name, 'later', stand_in(pixels, kind))
        if kind == 'basis':
            continue
        small = halve(pixels, kind)
        data = encode(small, kind)
        target = folder / f'value.{hashlib.sha256(data).hexdigest()}.webp'
        target.write_bytes(data)
        decoded = np.asarray(Image.open(io.BytesIO(data)).convert(Image.fromarray(small).mode))
        print(name, 'small', target.name, small.shape[1], 'x', small.shape[0], len(data), 'bytes, from',
              source.stat().st_size, 'PSNR vs lossless half size', round(psnr(decoded[..., :3], small[..., :3]), 2))


if __name__ == '__main__':
    main(sys.argv[1])
