import CoreML
import Foundation
// parity AuraFace.mlmodelc parity.bin: the model of the app against the original, on the same pictures.
let a = CommandLine.arguments, data = try Data(contentsOf: URL(fileURLWithPath: a[2])), eye = try FaceEye(model: URL(fileURLWithPath: a[1]), units: .cpuOnly)
let count = data.withUnsafeBytes { Int($0.load(as: Int32.self)) }, n = 3 * 112 * 112
var worst: Float = 1, at = 4
let picture = try MLMultiArray(shape: [1, 3, 112, 112], dataType: .float32), started = Date()
for _ in 0..<count {
    data.withUnsafeBytes { picture.dataPointer.copyMemory(from: $0.baseAddress! + at, byteCount: n * 4) }; at += n * 4
    let original = FaceMath.unit(data.withUnsafeBytes { b in (0..<512).map { b.loadUnaligned(fromByteOffset: at + $0 * 4, as: Float.self) } })!; at += 2048
    let ours = try eye.numbers(picture)!, likeness = zip(original, ours).reduce(Float(0)) { $0 + $1.0 * $1.1 }
    print(likeness); worst = min(worst, likeness)
}
print("PARITY worst \(worst), \(Int(Date().timeIntervalSince(started) * 1000) / count) ms each")
if worst < 0.97 { exit(1) }
