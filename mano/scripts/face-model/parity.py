"""Pictures made of random numbers and what the original says of them, for parity/main.swift.

    python parity.py glintr100.onnx parity.bin
"""
import sys

import numpy as np
import onnxruntime as ort

rng = np.random.default_rng(5)
inputs = []
for i in range(12):
    # From smooth blobs to noise: no photos and nobody's face.
    small = rng.uniform(-1, 1, (1, 3, 4 + 9 * i, 4 + 9 * i)).astype(np.float32)
    ys = np.linspace(0, small.shape[2] - 1, 112).round().astype(int)
    inputs.append(small[:, :, ys][:, :, :, ys])
session = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
with open(sys.argv[2], "wb") as f:
    f.write(np.int32(len(inputs)).tobytes())
    for x in inputs:
        f.write(x.tobytes())
        f.write(session.run(None, {session.get_inputs()[0].name: x})[0].astype(np.float32).tobytes())
