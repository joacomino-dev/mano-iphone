"""AuraFace (fal/AuraFace-v1, Apache 2.0) to Core ML, with its weights in 6 bits.

    python convert.py glintr100.onnx AuraFace.mlpackage

Input `face`: 1×3×112×112, RGB, each value (pixel - 127.5) / 127.5. Output `print`: 1×512, not normalised.
The original is checked by its SHA-256; nothing is retrained. Measured: docs/ai-handoff/PERSONAS_MEDIDAS.md.
"""
import hashlib
import sys

import coremltools as ct
import coremltools.optimize.coreml as cto
import numpy as np
import onnx
from coremltools.converters.mil import Builder as mb
from onnx import helper, numpy_helper

SHA256 = "a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60"


def program(graph):
    consts = {t.name: numpy_helper.to_array(t) for t in graph.initializer}

    @mb.program(input_specs=[mb.TensorSpec(shape=(1, 3, 112, 112))], opset_version=ct.target.iOS18)
    def network(face):
        values = {graph.input[0].name: face}
        for node in graph.node:
            a = {x.name: helper.get_attribute_value(x) for x in node.attribute}
            x, c = values.get(node.input[0]), [consts.get(name) for name in node.input[1:]]
            if node.op_type == "Conv":
                y = mb.conv(x=x, weight=c[0], bias=c[1], strides=a["strides"], pad_type="custom",
                            pad=[a["pads"][0], a["pads"][2], a["pads"][1], a["pads"][3]], groups=a["group"])
            elif node.op_type == "PRelu":
                y = mb.prelu(x=x, alpha=c[0].reshape(-1))
            elif node.op_type == "BatchNormalization":
                if len(x.shape) == 2:  # The last one, over the 512 numbers: a scale and an offset.
                    scale = c[0] / np.sqrt(c[3] + a["epsilon"])
                    y = mb.add(x=mb.mul(x=x, y=scale[None].astype(np.float32)), y=(c[1] - c[2] * scale)[None].astype(np.float32), name="print")
                else:
                    y = mb.batch_norm(x=x, gamma=c[0], beta=c[1], mean=c[2], variance=c[3], epsilon=a["epsilon"])
            elif node.op_type == "Add":
                y = mb.add(x=x, y=values[node.input[1]])
            elif node.op_type == "Flatten":
                y = mb.reshape(x=x, shape=[1, -1])
            elif node.op_type == "Gemm":
                y = mb.linear(x=x, weight=c[0], bias=c[1])
            else:
                raise SystemExit(f"Unexpected layer: {node.op_type}")
            values[node.output[0]] = y
        return values[graph.output[0].name]

    return network


def main(source, target):
    digest = hashlib.sha256(open(source, "rb").read()).hexdigest()
    if digest != SHA256:
        raise SystemExit(f"Not the expected AuraFace file: {digest}")
    model = ct.convert(program(onnx.load(source).graph), convert_to="mlprogram", minimum_deployment_target=ct.target.iOS18,
                       compute_precision=ct.precision.FLOAT16, compute_units=ct.ComputeUnit.CPU_ONLY, skip_model_load=True)
    config = cto.OptimizationConfig(global_config=cto.OpPalettizerConfig(mode="kmeans", nbits=6, granularity="per_grouped_channel", group_size=64))
    model = cto.palettize_weights(model, config)
    model.author, model.license = "fal (AuraFace-v1)", "Apache 2.0"
    model.short_description = "Turns an aligned 112×112 face into 512 comparable numbers. Weights reduced to 6 bits."
    model.version = "1"
    model.save(target)


if __name__ == "__main__":
    main(*sys.argv[1:3])
