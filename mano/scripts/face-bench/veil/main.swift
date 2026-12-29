import Foundation
// Draws the covers of the app (FaceVeil.swift) on public photos, for ../veil.py.
//   swiftc -O ../../../ios/App/App/FaceMath.swift ../../../ios/App/App/FaceVeil.swift main.swift -o veil && ./veil list.txt [emoji.rgba side]
// Each line: photo.rgba width height out.rgba veil seed x y w h [ten numbers of the points], in fractions, `_` for the spaces of the veil.
let a = CommandLine.arguments
let stamp: FacePaint.Stamp? = try a.count > 3 ? FacePaint.Stamp(side: Int(a[3])!, pixels: [UInt8](Data(contentsOf: URL(fileURLWithPath: a[2])))) : nil
var spent = 0.0, count = 0
for line in try String(contentsOf: URL(fileURLWithPath: a[1]), encoding: .utf8).split(separator: "\n") {
    let p = line.split(separator: " ").map(String.init), w = Int(p[1])!, h = Int(p[2])!, n = p[6...].map { Double($0)! }
    var pixels = [UInt8](try Data(contentsOf: URL(fileURLWithPath: p[0])))
    let cover = FaceCover(box: Array(n[0..<4]), points: Array(n[4...]), veil: FaceVeil(p[4].replacingOccurrences(of: "_", with: " "))!, seed: UInt64(p[5])!)
    let from = Date()
    pixels.withUnsafeMutableBufferPointer { FacePaint.paint([cover], on: .init(pixels: $0.baseAddress!, width: w, height: h, line: w * 4), stamp: { _ in stamp }) }
    spent += Date().timeIntervalSince(from); count += 1
    try Data(pixels).write(to: URL(fileURLWithPath: p[3]))
}
print("\(count) covers, \(String(format: "%.1f", spent / Double(max(1, count)) * 1000)) ms each")
