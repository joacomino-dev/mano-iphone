#!/bin/sh
# macOS: leaves build/face-model/AuraFace.mlmodelc, made from the public file. Nothing of it goes to Git.
#   sh scripts/face-model/build.sh
set -eu
cd "$(dirname "$0")/../.."
out=build/face-model
[ -d "$out/AuraFace.mlmodelc" ] && exit 0
mkdir -p "$out"
[ -d "$out/venv" ] || python3 -m venv "$out/venv"
"$out/venv/bin/pip" -q install 'coremltools==9.0' 'onnx==1.24.0' numpy scikit-learn
if [ ! -d "$out/AuraFace.mlpackage" ]; then
  curl -fsSL --retry 3 -o "$out/glintr100.onnx" https://huggingface.co/fal/AuraFace-v1/resolve/main/glintr100.onnx
  "$out/venv/bin/python" scripts/face-model/convert.py "$out/glintr100.onnx" "$out/AuraFace.mlpackage"
fi
xcrun coremlcompiler compile "$out/AuraFace.mlpackage" "$out"
du -sh "$out/AuraFace.mlmodelc"
