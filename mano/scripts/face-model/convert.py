"""The three models of «Personas» to Core ML. Nothing is retrained; each original is checked by its SHA-256.

    python convert.py <folder with the originals> <output folder>

FaceFinder    YuNet (MIT). Input `picture`: 1×3×640×640, BGR, 0 to 255. Outputs, one line per place it looks at:
              `score` and `place`, x, y, width, height and the five points, in pixels of the picture.
FacePrintA    AuraFace (fal/AuraFace-v1, Apache 2.0). Input `face`: 1×3×112×112, RGB, (pixel - 127.5) / 127.5.
              Output `print`: 512 numbers, not normalised. Weights in 6 bits.
FacePrintB    SFace (OpenCV Zoo, Apache 2.0). The same input. Output `print`: 128 numbers. Weights in 8 bits.
Measured: docs/ai-handoff/PERSONAS_MEDIDAS.md.
"""
import hashlib
import os
import sys

import coremltools as ct
import coremltools.optimize.coreml as cto
import numpy as np
import onnx
from coremltools.converters.mil import Builder as mb
from onnx import helper, numpy_helper

MODELS = {
    "FaceFinder": ("yunet.onnx", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4", "OpenCV Zoo (YuNet)", "MIT",
                   "Finds faces and their eyes, nose and mouth, also from the side."),
    "FacePrintA": ("glintr100.onnx", "a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60", "fal (AuraFace-v1)", "Apache 2.0",
                   "Turns an aligned 112×112 face into 512 comparable numbers. Weights reduced to 6 bits."),
    "FacePrintB": ("sface.onnx", "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79", "OpenCV Zoo (SFace)", "Apache 2.0",
                   "Turns an aligned 112×112 face into 128 comparable numbers. Weights reduced to 8 bits."),
}
SIDE = 640


def layers(graph, x):
    """The layers of the original, one by one. Returns what each one gives, by name."""
    consts = {t.name: numpy_helper.to_array(t) for t in graph.initializer}
    values = {graph.input[0].name: x}
    for node in graph.node:
        a = {x.name: helper.get_attribute_value(x) for x in node.attribute}
        x, c = values.get(node.input[0]), [consts.get(name) for name in node.input[1:]]
        if node.op_type == "Conv":
            y = mb.conv(x=x, weight=c[0], strides=a["strides"], pad_type="custom", groups=a["group"],
                        pad=[a["pads"][0], a["pads"][2], a["pads"][1], a["pads"][3]], **({"bias": c[1]} if len(c) > 1 else {}))
        elif node.op_type == "PRelu":
            y = mb.prelu(x=x, alpha=c[0].reshape(-1))
        elif node.op_type == "Relu":
            y = mb.relu(x=x)
        elif node.op_type == "Sigmoid":
            y = mb.sigmoid(x=x)
        elif node.op_type == "MaxPool":
            y = mb.max_pool(x=x, kernel_sizes=a["kernel_shape"], strides=a["strides"], pad_type="valid")
        elif node.op_type == "Resize":  # Twice as large, each pixel repeated.
            y = mb.upsample_nearest_neighbor(x=x, scale_factor_height=2, scale_factor_width=2)
        elif node.op_type == "BatchNormalization":
            if len(x.shape) == 2:  # The last one, over the numbers of the face: a scale and an offset.
                scale = c[0] / np.sqrt(c[3] + a["epsilon"])
                y = mb.add(x=mb.mul(x=x, y=scale[None].astype(np.float32)), y=(c[1] - c[2] * scale)[None].astype(np.float32), name="print")
            else:
                y = mb.batch_norm(x=x, gamma=c[0], beta=c[1], mean=c[2], variance=c[3], epsilon=a["epsilon"])
        elif node.op_type == "Add":
            y = mb.add(x=x, y=values[node.input[1]])
        elif node.op_type == "Sub":  # SFace prepares the pixels itself: here they come ready.
            y = x
        elif node.op_type == "Mul":
            y = mb.mul(x=x, y=np.float32(127.5 * c[0].item()))
        elif node.op_type == "Dropout":
            y = x
        elif node.op_type == "Flatten":
            y = mb.reshape(x=x, shape=[1, -1])
        elif node.op_type == "Gemm":
            y = mb.linear(x=x, weight=c[0], bias=c[1])
        elif node.op_type == "Transpose":
            y = mb.transpose(x=x, perm=a["perm"])
        elif node.op_type == "Reshape":
            y = mb.reshape(x=x, shape=c[0].tolist())
        else:
            raise SystemExit(f"Unexpected layer: {node.op_type}")
        values[node.output[0]] = y
    return values


def faceprint(graph):
    @mb.program(input_specs=[mb.TensorSpec(shape=(1, 3, 112, 112))], opset_version=ct.target.iOS18)
    def network(face):
        return layers(graph, face)[graph.output[0].name]

    return network


def finder(graph):
    @mb.program(input_specs=[mb.TensorSpec(shape=(1, 3, SIDE, SIDE))], opset_version=ct.target.iOS18)
    def network(picture):
        values, scores, places = layers(graph, picture), [], []
        for stride in (8, 16, 32):
            # Each place looks at a square of the picture and answers with respect to it.
            n = SIDE // stride
            rows, columns = np.meshgrid(np.arange(n), np.arange(n), indexing="ij")
            at = np.stack([columns, rows], -1).reshape(1, -1, 2).astype(np.float32)
            scores.append(mb.sqrt(x=mb.mul(x=values[f"cls_{stride}"], y=values[f"obj_{stride}"])))
            box, points = values[f"bbox_{stride}"], values[f"kps_{stride}"]
            middle = mb.mul(x=mb.add(x=mb.slice_by_index(x=box, begin=[0, 0, 0], end=[1, n * n, 2]), y=at), y=np.float32(stride))
            size = mb.mul(x=mb.exp(x=mb.slice_by_index(x=box, begin=[0, 0, 2], end=[1, n * n, 4])), y=np.float32(stride))
            corner = mb.sub(x=middle, y=mb.mul(x=size, y=np.float32(0.5)))
            places.append(mb.concat(values=[corner, size, mb.mul(x=mb.add(x=points, y=np.tile(at, 5)), y=np.float32(stride))], axis=2))
        return mb.concat(values=scores, axis=1, name="score"), mb.concat(values=places, axis=1, name="place")

    return network


def main(source, target):
    os.makedirs(target, exist_ok=True)
    for name, (file, digest, author, license, about) in MODELS.items():
        path = os.path.join(source, file)
        if hashlib.sha256(open(path, "rb").read()).hexdigest() != digest:
            raise SystemExit(f"Not the expected file: {path}")
        graph, small = onnx.load(path).graph, name != "FaceFinder"
        model = ct.convert((faceprint if small else finder)(graph), convert_to="mlprogram", minimum_deployment_target=ct.target.iOS18,
                           compute_precision=ct.precision.FLOAT16, compute_units=ct.ComputeUnit.CPU_ONLY, skip_model_load=True)
        if small:
            # The large one loses nothing with 6 bits. The small one does (0.89 on its worst face, and its
            # answers get shorter, which is what says how clearly a face is seen); with 8 for each channel, no.
            if name == "FacePrintA":
                model = cto.palettize_weights(model, cto.OptimizationConfig(global_config=cto.OpPalettizerConfig(mode="kmeans", nbits=6, granularity="per_grouped_channel", group_size=64)))
            else:
                model = cto.linear_quantize_weights(model, cto.OptimizationConfig(global_config=cto.OpLinearQuantizerConfig(mode="linear_symmetric", dtype="int8", granularity="per_channel")))
        model.author, model.license, model.short_description, model.version = author, license, about, "1"
        model.save(os.path.join(target, f"{name}.mlpackage"))
        print(name, "done", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:3])
