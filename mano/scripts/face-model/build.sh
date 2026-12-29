#!/bin/sh
# macOS: leaves build/face-model/FaceModels, the three models of «Personas», made from the public files.
# Nothing of it goes to Git.
#   sh scripts/face-model/build.sh
set -eu
cd "$(dirname "$0")/../.."
out=build/face-model
models="FaceFinder FacePrintA FacePrintB"
[ -d "$out/FaceModels/FacePrintB.mlmodelc" ] && exit 0
if [ ! -d "$out/packages/FacePrintB.mlpackage" ]; then
  sh scripts/face-model/originals.sh "$out"
  [ -d "$out/venv" ] || python3 -m venv "$out/venv"
  "$out/venv/bin/pip" -q install 'coremltools==9.0' 'onnx==1.24.0' numpy scikit-learn
  "$out/venv/bin/python" scripts/face-model/convert.py "$out" "$out/packages"
fi
mkdir -p "$out/FaceModels"
for model in $models; do xcrun coremlcompiler compile "$out/packages/$model.mlpackage" "$out/FaceModels"; done
du -sh "$out/FaceModels"/*
