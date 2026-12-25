"""How much is lost by straightening the faces with Vision, over the points that a Mac left (vision/main.swift points).

    python vision.py auraface.onnx shard-000000.tar points.txt out.npz [part parts]     the slow part
    python vision.py out-0.npz out-1.npz …                                             the figures
Only numbers are saved. The photos are read from the archive, never written to disk.
"""
import os
import sys
import tarfile

import cv2
import numpy as np

TEMPLATE = np.array([[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]])


def straighten(frame, points):
    """The similarity of FaceMath.align (Umeyama), over the same 448 × 448 picture that Vision saw."""
    p, q = points - points.mean(0), TEMPLATE - TEMPLATE.mean(0)
    a, b = (p * q).sum() / (p * p).sum(), (p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]).sum() / (p * p).sum()
    m = np.array([[a, -b], [b, a]])
    return cv2.warpAffine(frame, np.hstack([m, (TEMPLATE.mean(0) - m @ points.mean(0))[:, None]]), (112, 112), flags=cv2.INTER_AREA if a < .5 else cv2.INTER_LINEAR)


def embed(model, tar, points, out, part=0, parts=1):
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    net = ort.InferenceSession(model, options, providers=["CPUExecutionProvider"])
    archive = tarfile.open(tar)
    members = sorted((m for m in archive if m.name.endswith(".jpg")), key=lambda m: m.name)
    lines = open(points).read().split("\n")[:-1]
    who, ours, theirs, yaw, missing = [], [], [], [], 0
    for i in range(int(part), min(len(lines), len(members)), int(parts)):
        name = os.path.basename(members[i].name)[:-4].rsplit("_", 1)[0]
        if lines[i] == "-":
            missing += 1
            continue
        values = np.array(lines[i].split(), float)
        image = cv2.imdecode(np.frombuffer(archive.extractfile(members[i]).read(), np.uint8), cv2.IMREAD_COLOR)[:, :, ::-1]
        frame = np.full((448, 448, 3), 128, np.uint8)
        frame[112:336, 112:336] = cv2.resize(image, (224, 224), interpolation=cv2.INTER_CUBIC)
        # Pixels counted by their corner on the Mac and by their centre here and in the template.
        faces = np.stack([image, straighten(frame, values[:10].reshape(5, 2) - .5)]).transpose(0, 3, 1, 2).astype(np.float32)
        a, b = net.run(None, {net.get_inputs()[0].name: (faces - 127.5) / 127.5})[0]
        who.append(name), theirs.append(a / np.linalg.norm(a)), ours.append(b / np.linalg.norm(b)), yaw.append(values[11])
    np.savez(out, who=who, theirs=theirs, ours=ours, yaw=yaw, missing=missing)


def figures(files):
    z = [np.load(f) for f in files]
    who, theirs, ours = (np.concatenate([f[k] for f in z]) for k in ("who", "theirs", "ours"))
    print(f"{len(who)} faces, {sum(int(f['missing']) for f in z)} without points; likeness of the two ways {(theirs * ours).sum(1).mean():.3f}")
    i, j = np.tril_indices(len(who), -1)
    same = who[i] == who[j]
    for title, e in (("straightened by others", theirs), ("straightened by Vision", ours)):
        s = (e @ e.T)[i, j]
        good, bad = s[same], np.sort(s[~same])[::-1]
        print(f"{title}: {len(good)} pairs; " + "; ".join(f"{(good >= bad[int(r * len(bad))]).mean():.1%} at 1/{round(1 / r)} (over {bad[int(r * len(bad))]:.3f})" for r in (1e-3, 1e-4, 1e-5)))


if __name__ == "__main__":
    (figures if sys.argv[1].endswith(".npz") else lambda a: embed(*a))(sys.argv[1:])
