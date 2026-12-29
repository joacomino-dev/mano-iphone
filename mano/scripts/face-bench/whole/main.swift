import CoreGraphics
import Foundation
import ImageIO
// whole FaceModels folder faces.bin: the code of the app (FaceEye) over whole public photos (photos.py), as it
// would meet them on an iPhone. It keeps the face of the middle of each, in the format of phone/main.swift.
// With -D BEFORE it builds with FaceMath and FaceEye as they were when only Vision looked, to compare.
let a = CommandLine.arguments, folder = URL(fileURLWithPath: a[2])
let list = try String(contentsOf: folder.appendingPathComponent("people.txt"), encoding: .utf8).split(separator: "\n").map { $0.split(separator: " ").map { Int($0)! } }
struct Seen { var who: Int, kind: Int, face: StoredFace? }
func picture(_ url: URL) -> CGImage? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
    // They are 250 pixels wide; in a photo of 448 the face is as large as in a normal one at the size the app looks.
    let side = 448, c = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    let k = Double(side) / Double(max(image.width, image.height)), w = Double(image.width) * k, h = Double(image.height) * k
    c.interpolationQuality = .high; c.setFillColor(gray: 0, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: side, height: side))
    c.draw(image, in: CGRect(x: (Double(side) - w) / 2, y: (Double(side) - h) / 2, width: w, height: h))
    return c.makeImage()
}
let workers = max(1, min(4, ProcessInfo.processInfo.activeProcessorCount)), lock = NSLock()
var out = [Seen?](repeating: nil, count: list.count), missing = 0, spent = 0.0, next = 0, trouble: Error?
DispatchQueue.concurrentPerform(iterations: workers) { _ in
    do {
        #if BEFORE
        let eye = try FaceEye(model: URL(fileURLWithPath: a[1]).appendingPathComponent("FacePrintA.mlmodelc"), units: .cpuOnly)
        #else
        let eye = try FaceEye(models: URL(fileURLWithPath: a[1]), units: .cpuOnly)
        #endif
        while true {
            lock.lock(); let i = next; next += 1; lock.unlock()
            guard i < list.count else { return }
            try autoreleasepool {
                let row = list[i]
                guard let image = picture(folder.appendingPathComponent(String(format: "%06d.jpg", row[0]))) else { lock.lock(); missing += 1; lock.unlock(); return }
                let start = Date(), found = try eye.look(image, asset: ""), time = Date().timeIntervalSince(start)
                func far(_ f: StoredFace) -> Double { abs(f.box[0] + f.box[2] / 2 - 0.5) + abs(f.box[1] + f.box[3] / 2 - 0.5) }
                // Somebody at the edge is not the one the photo is of.
                let middle = found.filter { !$0.print.isEmpty && far($0) < 0.35 }.min { far($0) < far($1) }
                lock.lock(); out[i] = Seen(who: row[1], kind: row[2], face: middle); spent += time; lock.unlock()
            }
        }
    } catch { lock.lock(); trouble = error; next = list.count; lock.unlock() }
}
if let trouble { print("FAILED", trouble); exit(1) }
let seen = out.compactMap { $0 }, good = seen.filter { $0.face != nil }
for (kind, name) in ["from the front", "from the side", "another age"].enumerated() {
    let all = seen.filter { $0.kind == kind }, none = all.filter { $0.face == nil }.count
    print(String(format: "%@: %d photos, %d where the face was not found (%.2f %%)", name, all.count, none, 100 * Double(none) / Double(max(1, all.count))))
}
print(String(format: "%d photos could not be read | %.0f ms for each photo on this Mac, only with the processor, %d at a time", missing, 1000 * spent / Double(max(1, seen.count)), workers))
var data = Data()
func put<T>(_ v: T) { withUnsafeBytes(of: v) { data.append(contentsOf: $0) } }
put(Int32(good.count)); good.forEach { put(Int32($0.who)) }; good.forEach { put(UInt8($0.kind)) }
#if !BEFORE
good.forEach { put(Float($0.face!.clear)) }
#endif
good.forEach { $0.face!.print.forEach { put(Float($0)) } }
try data.write(to: URL(fileURLWithPath: a[3]))
