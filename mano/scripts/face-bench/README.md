# Banco de pruebas de caras

Mide motores de reconocimiento para Personas y Modo ex. Resultados: `docs/ai-handoff/PERSONAS_MEDIDAS.md`.
No forma parte de la app ni de la CI. Las fotos y los modelos no se suben al repositorio.

Copia esta carpeta como `code/` dentro de una carpeta de trabajo fuera del repositorio, con:
- `m/`: `sface.onnx`, `yunet.onnx` (OpenCV Zoo) y `auraface.onnx` (`glintr100.onnx` de fal/AuraFace-v1).
- `d/lfw`, `d/cplfw` (LSIbabnikz, `.tar`) y `d/calfw/aligned.parquet` (marcelohaps), y una carpeta `emb/` vacía.

Orden: `pack`, `align 0..3` (y unir en `emb/all.npz`), `emb <modelo> <parte> <partes>`; después `ver`, `album`, `loop`, `groups`, `side`, `small`, `hide`, `attack`, `shrink`.
Python 3 con numpy, scipy, onnx, onnxruntime, opencv-python-headless y pyarrow.

`phone/` mide el código de la app (`FaceMath.swift`), no el de Python: lee un archivo sin fotos (persona, clase, nitidez y los 640 números de cada cara) y las reparte en fototecas inventadas.
`whole/` hace el recorrido completo de la app (`FaceEye.swift`, con Vision y los tres modelos) sobre las fotos públicas enteras que elige `photos.py`, y deja ese archivo para `phone`. Va en `.github/workflows/faces-whole.yml`, con el código de ahora y con el de antes, y borra las fotos al terminar.
`library.py` elige siempre las mismas 10.328 caras. Con ellas, `.github/workflows/faces-apple.yml` mide en macOS 27 lo que solo Apple puede decir y lo deja en el registro, comprimido y sin nombres: `apple/` (el reconocedor de Media Intelligence) y `vision/` (qué caras y puntos encuentra Vision).
