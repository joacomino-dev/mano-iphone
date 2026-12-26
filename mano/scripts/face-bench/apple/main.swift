import CoreGraphics
import Foundation
import ImageIO
import MediaIntelligence
import UniformTypeIdentifiers
// apple folder out minutes: the recogniser of Apple (Media Intelligence, iOS and macOS 27) over the faces of
// library.py. Two uses: it groups the whole library by itself, and it says who is in new photos after seeing
// five examples of each person. Only numbers come out: which photo, which group, how big the face.
let a = CommandLine.arguments, folder = URL(fileURLWithPath: a[1]), out = URL(fileURLWithPath: a[2]), limit = Double(a[3])! * 60, began = Date()
let names = try FileManager.default.contentsOfDirectory(atPath: a[1]).filter { $0.hasSuffix(".jpg") }.sorted()
let frames = out.appending(path: "frames", directoryHint: .isDirectory)
try FileManager.default.createDirectory(at: frames, withIntermediateDirectories: true)
// Twice as large in the middle of 448 × 448, as in vision/main.swift.
DispatchQueue.concurrentPerform(iterations: names.count) { i in autoreleasepool {
    guard let source = CGImageSourceCreateWithURL(folder.appending(path: names[i]) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
          let c = CGContext(data: nil, width: 448, height: 448, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return }
    c.interpolationQuality = .high; c.setFillColor(gray: 0.5, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: 448, height: 448)); c.draw(image, in: CGRect(x: 112, y: 112, width: 224, height: 224))
    guard let to = CGImageDestinationCreateWithURL(frames.appending(path: names[i]) as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { return }
    CGImageDestinationAddImage(to, c.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.95] as CFDictionary); CGImageDestinationFinalize(to)
} }
print("\(names.count) frames in \(Int(Date().timeIntervalSince(began))) s")
func asset(_ name: String) -> MediaIntelligenceImageAsset { .init(id: .init(name), kind: .url(frames.appending(path: name))) }
func number(_ id: MediaIntelligenceImageAsset.ID) -> Int { Int(String(describing: id.rawValue).prefix(7)) ?? -1 }
func analyzer(_ name: String) throws -> FaceGroupAnalyzer {
    let place = out.appending(path: name, directoryHint: .isDirectory); try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    return try FaceGroupAnalyzer(workingDirectory: place)
}
func row(_ photo: Int, _ face: FaceGroupAnalyzer.Face) -> String {
    String(format: "%d %@ %.3f %.3f %.3f %.3f", photo, face.entityID?.rawValue ?? "-", face.bounds.minX, face.bounds.minY, face.bounds.width, face.bounds.height)
}

let wanted = Set(try String(contentsOf: folder.appending(path: "examples.txt"), encoding: .utf8).split(separator: "\n").compactMap { Int($0) })
let second = try analyzer("known")
for try await _ in try await second.insertOrUpdateAssets(names.filter { wanted.contains(Int($0.prefix(7))!) }.map(asset)) {}
var t = Date(); try await second.update(); print("examples: \(wanted.count), grouped in \(Int(Date().timeIntervalSince(t))) s")
var lines: [String] = []; for try await face in second.allFaces { lines.append(row(number(face.assetID), face)) }
try lines.joined(separator: "\n").write(to: out.appending(path: "examples-groups.txt"), atomically: true, encoding: .utf8)
// The photos of the people sought first, in case there is no time for all.
let order = names.filter { !wanted.contains(Int($0.prefix(7))!) }; lines = []; t = Date(); var done = 0
for start in stride(from: 0, to: order.count, by: 200) {
    for try await (id, faces) in try await second.identifyFaces(in: order[start..<min(start + 200, order.count)].map(asset)) { done += 1; if faces.isEmpty { lines.append("\(number(id)) none") } else { lines += faces.map { row(number(id), $0) } } }
    if Date().timeIntervalSince(began) > limit * 0.5 { break }
}
print("identified \(done) of \(order.count), \(Int(Date().timeIntervalSince(t) * 1000) / max(1, done)) ms each")
try lines.joined(separator: "\n").write(to: out.appending(path: "identified.txt"), atomically: true, encoding: .utf8)

let first = try analyzer("whole"); t = Date(); done = 0
for start in stride(from: 0, to: names.count, by: 200) {
    for try await _ in try await first.insertOrUpdateAssets(names[start..<min(start + 200, names.count)].map(asset)) { done += 1 }
    if Date().timeIntervalSince(began) > limit * 0.85 { break }
}
print("inserted \(done) of \(names.count), \(Int(Date().timeIntervalSince(t) * 1000) / max(1, done)) ms each")
t = Date(); try await first.update(); print("grouped in \(Int(Date().timeIntervalSince(t))) s")
lines = []; for try await face in first.allFaces { lines.append(row(number(face.assetID), face)) }
try lines.joined(separator: "\n").write(to: out.appending(path: "groups.txt"), atomically: true, encoding: .utf8)
let store = FileManager.default.enumerator(at: out.appending(path: "whole"), includingPropertiesForKeys: [.fileSizeKey])!.compactMap { try? ($0 as? URL)?.resourceValues(forKeys: [.fileSizeKey]).fileSize }.reduce(0, +)
print("\(lines.count) faces kept in \(store / 1024) KB; \(Int(Date().timeIntervalSince(began))) s in all")
for part in ["frames", "known", "whole"] { try? FileManager.default.removeItem(at: out.appending(path: part)) }
