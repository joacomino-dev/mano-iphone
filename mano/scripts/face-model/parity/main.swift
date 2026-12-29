import CoreML
import Foundation
// parity FaceModels parity.bin: the models of the app against the originals, on the same pictures (parity.py).
let a = CommandLine.arguments, data = try Data(contentsOf: URL(fileURLWithPath: a[2])), settings = MLModelConfiguration()
settings.computeUnits = .cpuOnly
var at = 0
func take(_ count: Int) -> [Float] { defer { at += count * 4 }; return data.withUnsafeBytes { b in (0..<count).map { b.loadUnaligned(fromByteOffset: at + $0 * 4, as: Float.self) } } }
func model(_ name: String) throws -> MLModel { try MLModel(contentsOf: URL(fileURLWithPath: a[1]).appendingPathComponent(name + ".mlmodelc"), configuration: settings) }
func ask(_ model: MLModel, _ input: String, _ values: [Float], _ side: Int, _ outputs: [String]) throws -> [[Float]] {
    let array = try MLMultiArray(shape: [1, 3, NSNumber(value: side), NSNumber(value: side)], dataType: .float32)
    values.withUnsafeBytes { array.dataPointer.copyMemory(from: $0.baseAddress!, byteCount: $0.count) }
    let answer = try model.prediction(from: MLDictionaryFeatureProvider(dictionary: [input: array]))
    return outputs.map { MLShapedArray<Float>(converting: answer.featureValue(for: $0)!.multiArrayValue!).scalars }
}
func alike(_ a: [Float], _ b: [Float]) -> Float {
    precondition(a.count == b.count); var ab: Float = 0, aa: Float = 0, bb: Float = 0
    for i in a.indices { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] }
    return ab / (aa * bb).squareRoot()
}
let large = try model("FacePrintA"), small = try model("FacePrintB"), finder = try model("FaceFinder")
var worst: [Float] = [1, 1], time = [0.0, 0.0, 0.0]
for _ in 0..<12 {
    let picture = take(3 * 112 * 112)
    for (i, (model, size)) in [(large, 512), (small, 128)].enumerated() {
        let original = take(size), t = Date(), ours = try ask(model, "face", picture, 112, ["print"])[0]
        time[i] += Date().timeIntervalSince(t); worst[i] = min(worst[i], alike(original, ours))
    }
}
var score: Float = 0, place: [Float] = []
for _ in 0..<4 {
    let picture = take(3 * 640 * 640), scores = take(8400), places = take(8400 * 14), t = Date(), ours = try ask(finder, "picture", picture, 640, ["score", "place"])
    time[2] += Date().timeIntervalSince(t)
    precondition(ours[0].count == 8400 && ours[1].count == 8400 * 14)
    for i in scores.indices { score = max(score, abs(scores[i] - ours[0][i])) }
    place += zip(places, ours[1]).map { abs($0 - $1) }
}
place.sort()
let far = place[place.count * 99 / 100]
print(String(format: "PARITY AuraFace %.4f (%.0f ms), SFace %.4f (%.0f ms), YuNet score %.4f, place %.2f px (%.0f ms)", worst[0], time[0] * 1000 / 12, worst[1], time[1] * 1000 / 12, score, far, time[2] * 1000 / 4))
if worst[0] < 0.97 || worst[1] < 0.97 || score > 0.05 || far > 1.5 { exit(1) }
