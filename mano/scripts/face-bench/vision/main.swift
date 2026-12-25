import CoreGraphics
import Foundation
import ImageIO
// vision AuraFace.mlmodelc folder [limit]: the whole way of the app (Vision finds and straightens, the model
// turns into numbers) over public photos already straightened by others, set in a larger picture.
// The figure that matters: how much is lost by straightening with Vision. Only numbers come out.
let a = CommandLine.arguments, eye = try FaceEye(model: URL(fileURLWithPath: a[1])), limit = a.count > 3 ? Int(a[3])! : 1500
let files = FileManager.default.enumerator(at: URL(fileURLWithPath: a[2]), includingPropertiesForKeys: nil)!.compactMap { $0 as? URL }.filter { $0.pathExtension == "jpg" }.sorted { $0.path < $1.path }.prefix(limit)
func name(_ u: URL) -> String { let s = u.deletingPathExtension().lastPathComponent; return String(s[..<(s.lastIndex(of: "_") ?? s.endIndex)]) }
let same = FacePoints(FaceMath.template.map { $0 + 0.5 })!
var who: [String] = [], theirs: [[Float]] = [], ours: [[Float]] = [], none = 0, off = SIMD2<Double>.zero, seconds = 0.0
var error = [Double](repeating: 0, count: 5)
for file in files { autoreleasepool {
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil), image.width == 112 else { return }
    // Twice as large in the middle of 448 × 448, with grey around: Vision needs some room.
    let c = CGContext(data: nil, width: 448, height: 448, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    c.interpolationQuality = .high; c.setFillColor(gray: 0.5, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: 448, height: 448)); c.draw(image, in: CGRect(x: 112, y: 112, width: 224, height: 224))
    guard let reference = try? eye.numbers(image, same) else { return }
    let started = Date(), found = (try? eye.look(c.makeImage()!, asset: "")) ?? []; seconds += Date().timeIntervalSince(started)
    guard let face = found.first(where: { $0.print.count == 512 }) else { none += 1; return }
    var t = FaceTable(); t.append(face.print); who.append(name(file)); theirs.append(reference); ours.append(t.row(0))
    for i in 0..<5 { let x = (face.points[2 * i] * 448 - 112) / 2 - FaceMath.template[i].x - 0.5, y = (face.points[2 * i + 1] * 448 - 112) / 2 - FaceMath.template[i].y - 0.5; error[i] += (x * x + y * y).squareRoot(); if i == 2 { off += SIMD2(x, y) } }
} }
func dot(_ a: [Float], _ b: [Float]) -> Float { var s: Float = 0; for i in 0..<512 { s += a[i] * b[i] }; return s }
let n = who.count; print("\(n) faces, \(none) not found, \(Int(seconds * 1000) / max(1, files.count)) ms each")
print("points off (112 px): " + error.map { String(format: "%.1f", $0 / Double(n)) }.joined(separator: " ") + String(format: " | nose %.1f %.1f", off.x / Double(n), off.y / Double(n)))
print(String(format: "likeness of the two ways: %.3f", (0..<n).map { dot(ours[$0], theirs[$0]) }.reduce(0, +) / Float(n)))
for (title, e) in [("straightened by others", theirs), ("straightened by Vision", ours)] {
    var good: [Float] = [], bad: [Float] = []
    for i in 0..<n { for j in 0..<i { let s = dot(e[i], e[j]); if who[i] == who[j] { good.append(s) } else { bad.append(s) } } }
    bad.sort(by: >); let l = [1e-3, 1e-4].map { bad[Int($0 * Double(bad.count))] }
    print("\(title): \(good.count) pairs; recognised " + l.map { v in String(format: "%.1f %% (over %.3f)", 100 * Double(good.filter { $0 >= v }.count) / Double(good.count), v) }.joined(separator: " at 1/1000, ") + " at 1/10000")
}
