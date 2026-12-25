# Banco de pruebas de caras

Mide motores de reconocimiento para Personas y Modo ex. Resultados: `docs/ai-handoff/PERSONAS_MEDIDAS.md`.
No forma parte de la app ni de la CI. Las fotos y los modelos no se suben al repositorio.

Copia esta carpeta como `code/` dentro de una carpeta de trabajo fuera del repositorio, con:
- `m/`: `sface.onnx`, `yunet.onnx` (OpenCV Zoo) y `auraface.onnx` (`glintr100.onnx` de fal/AuraFace-v1).
- `d/lfw`, `d/cplfw` (LSIbabnikz, `.tar`) y `d/calfw/aligned.parquet` (marcelohaps), y una carpeta `emb/` vacía.

Orden: `pack`, `align 0..3` (y unir en `emb/all.npz`), `emb <modelo> <parte> <partes>`; después `ver`, `album`, `loop`, `groups`, `side`, `small`, `hide`, `attack`, `shrink`.
Python 3 con numpy, scipy, onnx, onnxruntime, opencv-python-headless y pyarrow.
