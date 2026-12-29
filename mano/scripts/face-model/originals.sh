#!/bin/sh
# The three public files the models are made from, in the folder given. convert.py checks them.
set -eu
get() { [ -s "$1" ] || curl -fsSL --retry 3 -o "$1" "$2"; }
mkdir -p "$1"
get "$1/yunet.onnx" https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx
get "$1/sface.onnx" https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx
get "$1/glintr100.onnx" https://huggingface.co/fal/AuraFace-v1/resolve/main/glintr100.onnx
