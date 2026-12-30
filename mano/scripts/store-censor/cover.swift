import AppKit
import CoreGraphics
import Foundation
import ImageIO
// macOS: covers him in the photos of the store screen with the code of the app, each with its own cover, and with Apple's emoji.
// He is pointed at once, in the first photo (the face nearest to that fraction of its width); in the others
// the app has to find him by itself, or this fails. The couple is generated: nobody real.
//   swiftc FaceMath.swift FaceVeil.swift FaceStore.swift FaceEye.swift main.swift && ./cover FaceModels 0.6 outdir one.webp=emoji:💩 two.webp=band three.webp=pixels
let a = CommandLine.arguments, place = Double(a[2])!, out = URL(fileURLWithPath: a[3]), wanted = a[4...].map { $0.split(separator: "=").map(String.init) }, files = wanted.map { URL(fileURLWithPath: $0[0]) }
func fail(_ why: String) -> Never { print("FAILED", why); exit(1) }
let space = CGColorSpace(name: CGColorSpace.sRGB)!
func context(_ w: Int, _ h: Int, _ alpha: CGImageAlphaInfo) -> CGContext { CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space, bitmapInfo: alpha.rawValue)! }

/// As FaceGuard.stamp does it on the iPhone: the emoji at its own size, without the margin of its letter, in a square of 512.
func stamp(_ emoji: String) -> FacePaint.Stamp? {
    let text = NSAttributedString(string: emoji, attributes: [.font: NSFont.systemFont(ofSize: 160)]), size = text.size(), w = Int(size.width.rounded(.up)), h = Int(size.height.rounded(.up))
    guard w > 1, h > 1 else { return nil }
    let c = context(w, h, .premultipliedLast), before = NSGraphicsContext.current
    NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false); text.draw(at: .zero); NSGraphicsContext.current = before
    guard let letter = c.makeImage(), let all = c.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
    var left = w, right = -1, top = h, bottom = -1
    for y in 0..<h { for x in 0..<w where all[y * c.bytesPerRow + x * 4 + 3] > 24 { left = min(left, x); right = max(right, x); top = min(top, y); bottom = max(bottom, y) } }
    guard right > left, bottom > top, let own = letter.cropping(to: CGRect(x: left, y: top, width: right - left + 1, height: bottom - top + 1)) else { return nil }
    let side = 512, square = context(side, side, .premultipliedLast), k = Double(side) / Double(max(own.width, own.height)), wide = Double(own.width) * k, high = Double(own.height) * k
    square.interpolationQuality = .high; square.draw(own, in: CGRect(x: (Double(side) - wide) / 2, y: (Double(side) - high) / 2, width: wide, height: high))
    return FacePaint.Stamp(side: side, pixels: [UInt8](Data(bytes: square.data!, count: side * side * 4)))
}

let eye = try FaceEye(models: URL(fileURLWithPath: a[1]), units: .cpuOnly)
var table = FaceTable(), clear: [Float] = [], of: [(photo: Int, face: StoredFace)] = [], images: [CGImage] = []
for (n, file) in files.enumerated() {
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { fail("cannot read \(file.lastPathComponent)") }
    images.append(image)
    // Somebody far away in the park is too small to have numbers: neither of the two.
    for face in try eye.look(image, asset: "\(n)") where !face.print.isEmpty { table.append(face.print); clear.append(Float(face.clear)); of.append((n, face)) }
}
let first = of.indices.filter { of[$0].photo == 0 }
guard first.count == 2, let him = first.min(by: { abs(of[$0].face.box[0] + of[$0].face.box[2] / 2 - place) < abs(of[$1].face.box[0] + of[$1].face.box[2] / 2 - place) }) else { fail("\(first.count) faces in the first photo") }
var crowd = FaceCrowd([], of: table); crowd.measure(table)
var search = FaceSearch(yes: [him], no: []); search.run(table, crowd, clear)
for i in of.indices { print("photo \(of[i].photo + 1), face at \(String(format: "%.2f", of[i].face.box[0] + of[i].face.box[2] / 2)): \(i == him ? "pointed at" : "\(search.verdict(i)) (\(String(format: "%.1f", search.scores[i])))")") }
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
for (n, image) in images.enumerated() {
    let his = of.indices.filter { of[$0].photo == n && search.verdict($0) == .sure }
    guard his.count == 1 else { fail("found \(his.count) times in photo \(n + 1)") }
    guard let veil = FaceVeil(wanted[n][1]) else { fail("no such cover: \(wanted[n][1])") }
    if wanted[n][1].hasPrefix("emoji:"), stamp(String(wanted[n][1].dropFirst(6))) == nil { fail("the emoji") }
    let face = of[his[0]].face, c = context(image.width, image.height, .noneSkipLast)
    c.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
    FacePaint.paint([FaceCover(box: face.box, points: face.points, veil: veil, seed: 1)], on: .init(pixels: c.data!.assumingMemoryBound(to: UInt8.self), width: image.width, height: image.height, line: c.bytesPerRow), stamp: { stamp($0) })
    let to = out.appendingPathComponent(files[n].deletingPathExtension().lastPathComponent + ".jpg")
    guard let file = CGImageDestinationCreateWithURL(to as CFURL, "public.jpeg" as CFString, 1, nil), let image = c.makeImage() else { fail("cannot write") }
    CGImageDestinationAddImage(file, image, [kCGImageDestinationLossyCompressionQuality: 0.92] as CFDictionary)
    guard CGImageDestinationFinalize(file) else { fail("cannot write") }
}
print("COVERED", images.count)
