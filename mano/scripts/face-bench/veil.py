"""What is left of a face once the app covers it (veil/main.swift, the code that ships).

    python veil.py <folder of photos.py> <models> <veil binary> <work folder> [styles]

For each way of covering: how often YuNet still finds that face, and how often SFace and AuraFace, told where
the face was, still pick the right person among all of them. Leaves a sheet of examples in the work folder.
"""
import os, subprocess, sys
import cv2, numpy as np, onnxruntime as ort

pics, models, tool, work = sys.argv[1:5]
styles = sys.argv[5].split(",") if len(sys.argv) > 5 else ["heart", "pixels", "band", "emoji:😎", "heart_head", "pixels_head"]
os.makedirs(work, exist_ok=True); rows = [l.split() for l in open(f"{pics}/people.txt")]
TEMPLATE = np.array([[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]], np.float32)
finder = cv2.FaceDetectorYN.create(f"{models}/yunet.onnx", "", (640, 640), 0.6, 0.3, 50)
opts = ort.SessionOptions(); opts.log_severity_level = 3; opts.intra_op_num_threads = 1
nets = {n: ort.InferenceSession(f"{models}/{n}.onnx", opts, providers=["CPUExecutionProvider"]) for n in ("sface", "auraface")}


def faces(img):
    k = 640 / max(img.shape[:2]); big = cv2.resize(img, None, fx=k, fy=k); finder.setInputSize((big.shape[1], big.shape[0]))
    _, found = finder.detect(big)
    return np.zeros((0, 15)) if found is None else np.hstack([found[:, :14] / k, found[:, 14:]])


def numbers(img, points):
    m, _ = cv2.estimateAffinePartial2D(points.astype(np.float32), TEMPLATE, method=cv2.LMEDS); a = cv2.warpAffine(img, m, (112, 112)); out = {}
    for n, net in nets.items():
        x = a.transpose(2, 0, 1).astype(np.float32) if n == "sface" else (a[:, :, ::-1].transpose(2, 0, 1).astype(np.float32) - 127.5) / 127.5
        v = net.run(None, {net.get_inputs()[0].name: x[None]})[0][0]; out[n] = v / np.linalg.norm(v)
    return out


def emoji(char, side=256):
    from PIL import Image, ImageDraw, ImageFont
    one = Image.new("RGBA", (136, 128)); ImageDraw.Draw(one).text((0, 0), char, font=ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf", 109), embedded_color=True)
    a = np.array(one.crop(one.getbbox()).resize((side, side))).astype(np.float32); a[:, :, :3] *= a[:, :, 3:] / 255; a.round().astype(np.uint8).tofile(f"{work}/emoji.rgba")


files = sorted(f for f in os.listdir(pics) if f.endswith(".jpg")); data = []
for f in files:
    img = cv2.imread(f"{pics}/{f}"); found = faces(img)
    if not len(found): continue
    mid = np.array([img.shape[1], img.shape[0]]) / 2; face = min(found, key=lambda q: np.abs(q[:2] + q[2:4] / 2 - mid).sum())
    if face[2] < 40: continue
    order = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13]; data.append((f, img, face[:4], face[order].reshape(5, 2), rows[int(f[:6])][1], int(rows[int(f[:6])][2])))
print(len(files), "photos,", len(data), "with a face")
people = sorted({d[4] for d in data}); seen, gallery, probes = {}, {}, []
for i, d in enumerate(data):
    if d[5] == 0 and seen.get(d[4], 0) < 5: seen[d[4]] = seen.get(d[4], 0) + 1; gallery.setdefault(d[4], []).append(i)
    elif sum(data[q][4] == d[4] for q in probes) < 4: probes.append(i)
own = {i: numbers(data[i][1], data[i][3]) for i in probes + sum(gallery.values(), [])}
centre = {n: np.stack([np.mean([own[i][n] for i in gallery[p]], 0) for p in people]) for n in nets}
for n in nets: centre[n] /= np.linalg.norm(centre[n], axis=1, keepdims=True)
right = np.array([people.index(data[i][4]) for i in probes])


def tell(marks):
    out = []
    for n in nets: out.append(100 * (np.stack([m[n] for m in marks]) @ centre[n].T).argmax(1).__eq__(right).mean())
    return out


emoji("😎"); print(f"{'uncovered':14} found 100.0%   told by SFace {tell([own[i] for i in probes])[0]:5.1f}%  AuraFace {tell([own[i] for i in probes])[1]:5.1f}%   chance {100 / len(people):.1f}%")
for i in probes: cv2.cvtColor(data[i][1], cv2.COLOR_BGR2RGBA).tofile(f"{work}/{i}.rgba")
sheet = [[cv2.resize(data[i][1], (200, 200)) for i in probes[:: max(1, len(probes) // 12)][:12]]]
for style in styles:
    lines = []
    for i in probes:
        _, img, box, points, _, _ = data[i]; h, w = img.shape[:2]
        where = [box[0] / w, box[1] / h, box[2] / w, box[3] / h] + (points / [w, h]).ravel().tolist()
        lines.append(f"{work}/{i}.rgba {w} {h} {work}/{i}.out {style} {i} " + " ".join(f"{v:.6f}" for v in where))
    open(f"{work}/list.txt", "w").write("\n".join(lines)); said = subprocess.run([tool, f"{work}/list.txt", f"{work}/emoji.rgba", "256"], capture_output=True, text=True, check=True).stdout.strip()
    left, marks, done = 0, [], {}
    for i in probes:
        img = cv2.cvtColor(np.fromfile(f"{work}/{i}.out", np.uint8).reshape(data[i][1].shape[0], data[i][1].shape[1], 4), cv2.COLOR_RGBA2BGR); done[i] = img
        b = data[i][2]; mid = b[:2] + b[2:] / 2
        left += any(f[0] < mid[0] < f[0] + f[2] and f[1] < mid[1] < f[1] + f[3] and f[2] < b[2] * 2 for f in faces(img)); marks.append(numbers(img, data[i][3]))
    s, a = tell(marks); print(f"{style:14} found {100 * left / len(probes):5.1f}%   told by SFace {s:5.1f}%  AuraFace {a:5.1f}%   {said}", flush=True)
    sheet.append([cv2.resize(done[i], (200, 200)) for i in probes[:: max(1, len(probes) // 12)][:12]])
cv2.imwrite(f"{work}/sheet.png", np.vstack([np.hstack(r) for r in sheet]))
