import gzip
import hashlib
import pathlib
import struct
import sys

import numpy as np

HEADER_WORDS = 112
PLANTS = 27
WORD_COUNT = 2224700
STREAM_STEP = 1 / 8192
TONE_SCALE = 128
U_LOW, U_SPAN, V_SPAN = -1.0, 3.0, 48.0


def words_of(path):
    data = pathlib.Path(path).read_bytes()
    start = 28 + struct.unpack_from('<I', data, 12)[0]
    total = struct.unpack_from('<I', data, start + 106 * 4)[0]
    total = int(struct.unpack('<f', struct.pack('<I', total))[0])
    return np.frombuffer(data, '<u4', total * 4, start)


def octahedral(packed):
    x, y, z = (((packed >> shift & 255) - 128) / 127 for shift in (16, 8, 0))
    total = abs(x) + abs(y) + abs(z) or 1
    a, b = x / total, y / total
    if z < 0:
        a, b = (1 - abs(b)) * (1 if a >= 0 else -1), (1 - abs(a)) * (1 if b >= 0 else -1)
    return round(a * 127) + 128, round(b * 127) + 128


def texel(value, low, span):
    return min(65535, max(0, round((value - low) / span * 65535)))


def wide(values):
    return (values & 255).astype(np.uint8).tobytes() + (values >> 8).astype(np.uint8).tobytes()


def quantise(words):
    floats = words.view('<f4')
    counts, kinds, tones, references, vertices, normals = [], [], [], [], [], []

    def walk(row, attribute_start, known):
        count = int(floats[row * 4 + 7])
        counts.append(count)
        following = row + 2
        if count == 0:
            following = walk(walk(following, attribute_start, known), attribute_start, known)
        for _ in range(count):
            at = following * 4
            face = floats[at:at + 12].astype(np.float64)
            skin = floats[int(face[3]) * 4:int(face[3]) * 4 + 8].astype(np.float64)
            kinds.append(int(face[7]))
            tones.append(min(255, max(0, round(float(face[7] % 1) * 16 * TONE_SCALE))))
            coordinates = [(face[11], skin[2]), (skin[0], skin[3]), (skin[1], skin[4])]
            for corner, (u, v) in enumerate(coordinates):
                point = face[0:3] + (face[4 * corner:4 * corner + 3] if corner else 0)
                packed = int(skin[5 + corner])
                key = (*(round(float(p) / STREAM_STEP) & 65535 for p in point),
                       texel(u, U_LOW, U_SPAN), texel(v, 0.0, V_SPAN),
                       *(octahedral(packed) if packed else (0, 0)))
                index = known.get(key)
                if index is None:
                    known[key] = len(vertices)
                    references.append(0)
                    vertices.append(key[:5])
                    normals.append(key[5:])
                else:
                    references.append(len(vertices) - index)
            following += 3
        return following

    for plant in range(PLANTS):
        start, end = (int(v) for v in floats[plant * 4:plant * 4 + 2])
        walk(start, end, {})

    table = np.array(vertices, np.int64)
    deltas = np.diff(table, axis=0, prepend=0).astype(np.int16).astype(np.int64)
    zigzag = (deltas << 1 ^ deltas >> 63) & 65535
    head = struct.pack('<4sIII', b'GWQ1', len(counts), len(kinds), len(vertices))
    body = [head, words[:HEADER_WORDS].tobytes(), bytes(counts), bytes(kinds), bytes(tones),
            wide(np.array(references, np.int64))]
    body += [wide(zigzag[:, k]) for k in range(5)]
    body.append(np.array(normals, np.uint8).T.tobytes())
    return gzip.compress(b''.join(body), 9, mtime=0)


def write(packed, folder):
    target = pathlib.Path(folder) / f'value.{hashlib.sha256(packed).hexdigest()}.bin'
    target.write_bytes(packed)
    print(target, len(packed))


def main(source, folder):
    words = words_of(source)
    assert len(words) == WORD_COUNT
    write(quantise(words), folder)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
