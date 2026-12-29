"""Pictures made of random numbers and what the originals say of them, for parity/main.swift.

    python parity.py <folder with the originals> parity.bin
"""
import sys

import numpy as np
import onnxruntime as ort

rng = np.random.default_rng(5)


def pictures(side, count):
    # From smooth blobs to noise: no photos and nobody's face.
    for i in range(count):
        n = 4 + 9 * i
        small = rng.uniform(-1, 1, (1, 3, n, n)).astype(np.float32)
        at = np.linspace(0, n - 1, side).round().astype(int)
        yield small[:, :, at][:, :, :, at]


def session(name):
    s = ort.InferenceSession(f"{sys.argv[1]}/{name}.onnx", providers=["CPUExecutionProvider"])
    return lambda x: s.run(None, {s.get_inputs()[0].name: x})


def places(answer):
    # As OpenCV reads it: cls, obj, bbox and kps for squares of 8, 16 and 32 pixels.
    scores, out = [], []
    for i, stride in enumerate((8, 16, 32)):
        n = 640 // stride
        rows, columns = np.meshgrid(np.arange(n), np.arange(n), indexing="ij")
        at = np.stack([columns, rows], -1).reshape(-1, 2)
        cls, obj, box, points = (answer[i + 3 * j][0] for j in range(4))
        size = np.exp(box[:, 2:]) * stride
        scores.append(np.sqrt(cls * obj)[:, 0])
        out.append(np.hstack([(box[:, :2] + at) * stride - size / 2, size, (points + np.tile(at, 5)) * stride]))
    return np.concatenate(scores), np.concatenate(out)


large, small, finder = session("glintr100"), session("sface"), session("yunet")
with open(sys.argv[2], "wb") as f:
    def put(x):
        f.write(np.asarray(x, np.float32).tobytes())

    for x in pictures(112, 12):
        put(x), put(large(x)[0]), put(small(x * 127.5 + 127.5)[0])
    for x in pictures(640, 4):
        x = np.round(x * 127.5 + 127.5)
        score, place = places(finder(x))
        put(x), put(score), put(place)
