import gzip
import hashlib
import pathlib
import struct
import sys

import numpy as np

HEADER_WORDS = 112
PLANTS = 27


def words_of(path):
    data = pathlib.Path(path).read_bytes()
    start = 28 + struct.unpack_from('<I', data, 12)[0]
    total = struct.unpack_from('<I', data, start + 106 * 4)[0]
    total = int(struct.unpack('<f', struct.pack('<I', total))[0])
    return np.frombuffer(data, '<u4', total * 4, start)


def split(words):
    floats = words.view('<f4')
    header = floats[:HEADER_WORDS].reshape(-1, 4)
    counts, bounds, positions, tags, attributes = [], [], [], [], []

    def walk(row, parent):
        count = int(floats[row * 4 + 7])
        own = np.concatenate([words[row * 4:row * 4 + 3], words[row * 4 + 4:row * 4 + 7]])
        counts.append(count)
        bounds.append(own ^ parent)
        following = row + 2
        if count == 0:
            following = walk(walk(following, own), own)
        for _ in range(count):
            triangle = words[following * 4:following * 4 + 12]
            positions.append(np.concatenate([triangle[0:3], triangle[4:7], triangle[8:11]]))
            tags.append(triangle[[7, 11]])
            following += 3
        return following

    for plant in range(PLANTS):
        start, end, stop = (int(v) for v in header[plant][:3])
        walk(start, np.zeros(6, '<u4'))
        attributes.append(words[end * 4:stop * 4])
    attributes = np.concatenate(attributes).reshape(-1, 8)
    return (np.array(counts, np.uint8), np.array(bounds, '<u4'), np.array(positions, '<u4'),
            np.array(tags, '<u4'), attributes)


def pack(words):
    counts, bounds, positions, tags, attributes = split(words)
    head = struct.pack('<4sIIII', b'GWP1', len(words), len(counts), len(positions), len(attributes))
    padded = counts.tobytes() + bytes(-len(counts) % 4)
    body = [head, words[:HEADER_WORDS].tobytes(), padded, bounds.tobytes(), positions.tobytes(), tags.tobytes(),
            attributes[:, 0:2].tobytes(), attributes[:, 2:5].tobytes(), attributes[:, 5:8].tobytes()]
    return gzip.compress(b''.join(body), 9, mtime=0)


def main(source, folder):
    packed = pack(words_of(source))
    target = pathlib.Path(folder) / f'value.{hashlib.sha256(packed).hexdigest()}.bin'
    target.write_bytes(packed)
    print(target, len(packed))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
