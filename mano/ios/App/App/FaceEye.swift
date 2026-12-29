import CoreGraphics
import CoreML
import Foundation
import Vision

/// Looks at one upright picture and says where its faces are and, of each one, the numbers that tell it
/// from others. Two find them: Apple's (Vision) and YuNet, tiny, that also sees the ones from the side.
/// Two say whose they are: SFace, small, that looks six times, and AuraFace, large, that looks once, the
/// way SFace saw it best. Everything on the iPhone. No UIKit, no Photos: macOS checks the same code
/// (.github/workflows/faces.yml).
final class FaceEye {
    enum Problem: Error { case model }
    /// A face as YuNet gives it, in pixels of the picture, from its top left corner.
    struct Spot { var x: Double, y: Double, width: Double, height: Double, score: Double, points: FacePoints?
        var middle: SIMD2<Double> { SIMD2(x + width / 2, y + height / 2) }
        var side: Double { max(width, height) }
    }
    private static let board = 640, half = 320
    /// Under this there is nobody.
    static let seen = 0.6
    /// The two closer looks: a square this many times as wide as the face.
    private static let closer = [2.4, 1.8]

    private let finder: MLModel, large: MLModel, small: MLModel
    private let picture: MLMultiArray, face: MLMultiArray, wide: CGContext, canvas: CGContext

    /// `folder`: the three models (scripts/face-model).
    init(models folder: URL, units: MLComputeUnits = .all) throws {
        let settings = MLModelConfiguration(); settings.computeUnits = units
        func model(_ name: String) throws -> MLModel { try MLModel(contentsOf: folder.appendingPathComponent(name + ".mlmodelc", isDirectory: true), configuration: settings) }
        finder = try model("FaceFinder"); large = try model("FacePrintA"); small = try model("FacePrintB")
        func array(_ side: Int) throws -> MLMultiArray { try MLMultiArray(shape: [1, 3, NSNumber(value: side), NSNumber(value: side)], dataType: .float32) }
        picture = try array(FaceEye.board); face = try array(FaceMath.side)
        func context(_ side: Int) throws -> CGContext {
            guard let space = CGColorSpace(name: CGColorSpace.sRGB),
                  let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Problem.model }
            context.interpolationQuality = .high
            return context
        }
        wide = try context(FaceEye.board); canvas = try context(FaceMath.side)
    }

    /// The faces of a picture, largest first. Those too small to tell whose they are carry no numbers:
    /// there is somebody there, and that is all that is known.
    func look(_ image: CGImage, asset: String) throws -> [StoredFace] {
        let w = Double(image.width), h = Double(image.height), handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
        let marks = VNDetectFaceLandmarksRequest(); try handler.perform([marks])
        let apple = (marks.results ?? []).filter { $0.confidence >= 0.3 }
        var good: [UUID: Double] = [:]
        if !apple.isEmpty {
            let quality = VNDetectFaceCaptureQualityRequest(); quality.inputFaceObservations = apple
            // Hardware without it only loses the figure.
            if (try? handler.perform([quality])) != nil { for f in quality.results ?? [] { good[f.uuid] = Double(f.faceCaptureQuality ?? 0) } }
        }
        // Whoever only one of the two sees counts as well.
        var others = try find(image), all: [(spot: Spot, first: FacePoints?, apple: FacePoints?, quality: Double)] = []
        for f in apple {
            let b = f.boundingBox, box = Spot(x: Double(b.minX) * w, y: Double(1 - b.maxY) * h, width: Double(b.width) * w, height: Double(b.height) * h, score: Double(f.confidence), points: nil)
            let same = others.indices.filter { FaceEye.same(others[$0], box) }.max { others[$0].score < others[$1].score }
            all.append((box, same.map { others[$0].points } ?? nil, FaceEye.points(f, w, h), good[f.uuid] ?? 0))
            others.removeAll { FaceEye.same($0, box) }
        }
        all += others.map { ($0, $0.points, nil, 0) }
        all = Array(all.sorted { $0.spot.width > $1.spot.width }.prefix(60))
        let near = try closer(image, all.map { $0.spot })
        return try zip(all, near).map { one, looks in
            let s = one.spot; var ways = [one.first].compactMap { $0 } + looks
            if ways.isEmpty, let points = one.apple { ways = [points] }
            var found = StoredFace(asset: asset, box: [s.x / w, s.y / h, s.width / w, s.height / h], points: (looks.first ?? ways.first)?.points.flatMap { [$0.x / w, $0.y / h] } ?? [],
                                   pixels: s.width, quality: one.quality, print: [])
            guard s.width >= FaceMath.smallest, !ways.isEmpty, let (print, clear) = try numbers(image, ways) else { return found }
            found.print = FaceMath.pack(print); found.clear = clear
            return found
        }
    }
    /// The same face for both: the middle of one falls inside the other.
    static func same(_ a: Spot, _ b: Spot) -> Bool {
        func holds(_ a: Spot, _ p: SIMD2<Double>) -> Bool { p.x > a.x && p.x < a.x + a.width && p.y > a.y && p.y < a.y + a.height }
        return holds(a, b.middle) && holds(b, a.middle)
    }

    // MARK: Finding

    /// Every face of the whole picture.
    func find(_ image: CGImage) throws -> [Spot] {
        let side = Double(FaceEye.board), scale = side / Double(max(image.width, image.height))
        clear(wide, FaceEye.board); draw(image, FaceTransform(a: scale, b: 0, tx: 0, ty: 0), on: wide, FaceEye.board)
        return try spots().map { s in
            Spot(x: s.x / scale, y: s.y / scale, width: s.width / scale, height: s.height / scale, score: s.score, points: s.points.flatMap { FacePoints($0.points.map { $0 / scale }) })
        }
    }
    /// The points of each face, looked at from closer, four squares at a time.
    private func closer(_ image: CGImage, _ faces: [Spot]) throws -> [[FacePoints]] {
        var out = [[FacePoints]](repeating: [], count: faces.count); let half = Double(FaceEye.half)
        let looks = faces.indices.filter { faces[$0].width >= FaceMath.smallest }.flatMap { i in FaceEye.closer.map { (face: i, scale: half / (faces[i].side * $0)) } }
        for start in stride(from: 0, to: looks.count, by: 4) {
            let four = Array(looks[start..<min(start + 4, looks.count)])
            clear(wide, FaceEye.board)
            for (n, look) in four.enumerated() {
                let m = faces[look.face].middle, at = SIMD2(Double(n % 2) * half, Double(n / 2) * half)
                wide.saveGState(); wide.clip(to: CGRect(x: at.x, y: Double(FaceEye.board) - at.y - half, width: half, height: half))
                draw(image, FaceTransform(a: look.scale, b: 0, tx: at.x + half / 2 - look.scale * m.x, ty: at.y + half / 2 - look.scale * m.y), on: wide, FaceEye.board)
                wide.restoreGState()
            }
            let found = try spots()
            for (n, look) in four.enumerated() {
                let centre = SIMD2((Double(n % 2) + 0.5) * half, (Double(n / 2) + 0.5) * half), m = faces[look.face].middle
                func far(_ s: Spot) -> Double { let d = s.middle - centre; return abs(d.x) + abs(d.y) }
                // The one in the middle, not whoever is next to them.
                guard let best = found.filter({ far($0) < 90 }).min(by: { far($0) - 60 * $0.score < far($1) - 60 * $1.score }), let points = best.points,
                      let real = FacePoints(points.points.map { ($0 - centre) / look.scale + m }) else { continue }
                out[look.face].append(real)
            }
        }
        return out
    }
    /// What YuNet sees in what is drawn on `wide`, without repeating anybody.
    private func spots() throws -> [Spot] {
        let side = FaceEye.board, count = side * side
        guard let pixels = wide.data?.assumingMemoryBound(to: UInt8.self) else { throw Problem.model }
        let line = wide.bytesPerRow, to = picture.dataPointer.assumingMemoryBound(to: Float.self)
        // It wants blue first.
        for y in 0..<side { let from = pixels + y * line, row = to + y * side; for x in 0..<side { row[x] = Float(from[x * 4 + 2]); row[count + x] = Float(from[x * 4 + 1]); row[2 * count + x] = Float(from[x * 4]) } }
        let answer = try finder.prediction(from: MLDictionaryFeatureProvider(dictionary: ["picture": picture]))
        guard let a = answer.featureValue(for: "score")?.multiArrayValue, let b = answer.featureValue(for: "place")?.multiArrayValue, b.count == a.count * 14 else { throw Problem.model }
        let scores = MLShapedArray<Float>(converting: a).scalars, places = MLShapedArray<Float>(converting: b).scalars
        var out: [Spot] = []
        for i in scores.indices.filter({ Double(scores[$0]) >= FaceEye.seen }).sorted(by: { scores[$0] > scores[$1] }) {
            let p = (0..<14).map { Double(places[i * 14 + $0]) }
            let spot = Spot(x: p[0], y: p[1], width: p[2], height: p[3], score: Double(scores[i]), points: FacePoints((0..<5).map { SIMD2(p[4 + 2 * $0], p[5 + 2 * $0]) }))
            if spot.width > 0, spot.height > 0, !out.contains(where: { FaceStore.overlap([$0.x, $0.y, $0.width, $0.height], Array(p[0..<4])) > 0.3 }) { out.append(spot) }
        }
        return out
    }

    /// The five points the models want, from the ones Vision gives: only when YuNet has none.
    static func points(_ face: VNFaceObservation, _ w: Double, _ h: Double) -> FacePoints? {
        guard let marks = face.landmarks else { return nil }
        let size = CGSize(width: w, height: h)
        func all(_ region: VNFaceLandmarkRegion2D?) -> [SIMD2<Double>] { (region?.pointsInImage(imageSize: size) ?? []).map { SIMD2(Double($0.x), h - Double($0.y)) } }
        func middle(_ p: [SIMD2<Double>]) -> SIMD2<Double>? { p.isEmpty ? nil : p.reduce(.zero, +) / Double(p.count) }
        func dot(_ a: SIMD2<Double>, _ b: SIMD2<Double>) -> Double { a.x * b.x + a.y * b.y }
        guard var left = middle(all(marks.leftPupil)) ?? middle(all(marks.leftEye)), var right = middle(all(marks.rightPupil)) ?? middle(all(marks.rightEye)) else { return nil }
        let lips = all(marks.outerLips), nose = all(marks.noseCrest) + all(marks.nose)
        guard let mouth = middle(lips), !nose.isEmpty else { return nil }
        // Whatever way up the face is, going from the first eye to the second leaves the mouth on the right.
        let down = mouth - (left + right) / 2, across = right - left
        if across.x * down.y - across.y * down.x < 0 { swap(&left, &right) }
        let along = right - left, ordered = lips.sorted { dot($0, along) < dot($1, along) }
        // The tip of the nose: the lowest point of its crest, towards the mouth.
        let crest = all(marks.noseCrest), tip = (crest.isEmpty ? nose : crest).max { dot($0, down) < dot($1, down) }!
        return FacePoints([left, right, tip, ordered.first!, ordered.last!])
    }

    // MARK: Telling

    /// The numbers of a face from several ways of straightening it, and how clearly it is seen: how long
    /// the answers of SFace are before making them all length one (PERSONAS_MEDIDAS.md).
    func numbers(_ image: CGImage, _ ways: [FacePoints]) throws -> ([Float], Double)? {
        var sum = [Float](repeating: 0, count: FaceMath.smallSize), lengths: [Double] = [], best: (Double, FacePoints)?
        for way in ways {
            guard straighten(image, way) else { continue }
            var both = 0.0
            for mirror in [false, true] {
                fill(mirror: mirror)
                let (print, length) = try answer(small, FaceMath.smallSize)
                guard length > 0 else { continue }
                for i in sum.indices { sum[i] += print[i] / Float(length) }
                lengths.append(length); both += length
            }
            if both > best?.0 ?? 0 { best = (both, way) }
        }
        guard let best, straighten(image, best.1) else { return nil }
        fill(mirror: false)
        guard let print = FaceMath.join(try answer(large, FaceMath.largeSize).0, sum) else { return nil }
        return (print, lengths.reduce(0, +) / Double(lengths.count))
    }
    /// The face, straightened to 112 × 112, on `canvas`.
    private func straighten(_ image: CGImage, _ points: FacePoints) -> Bool {
        guard var t = FaceMath.align(points) else { return false }
        t.tx += 0.5; t.ty += 0.5      // The template counts pixels by their centre.
        clear(canvas, FaceMath.side); draw(image, t, on: canvas, FaceMath.side)
        return true
    }
    /// What is on `canvas`, ready for either of the two.
    private func fill(mirror: Bool) {
        let side = FaceMath.side, count = side * side
        guard let pixels = canvas.data?.assumingMemoryBound(to: UInt8.self) else { return }
        let line = canvas.bytesPerRow, to = face.dataPointer.assumingMemoryBound(to: Float.self)
        for y in 0..<side { for x in 0..<side { let from = pixels + y * line + (mirror ? side - 1 - x : x) * 4; for c in 0..<3 { to[c * count + y * side + x] = (Float(from[c]) - 127.5) / 127.5 } } }
    }
    /// What one of the two says of the face that is ready, and how long its answer is.
    private func answer(_ model: MLModel, _ size: Int) throws -> ([Float], Double) {
        let answer = try model.prediction(from: MLDictionaryFeatureProvider(dictionary: ["face": face]))
        guard let out = answer.featureValue(for: "print")?.multiArrayValue, out.count == size else { throw Problem.model }
        let print = MLShapedArray<Float>(converting: out).scalars
        return (print, Double(print.reduce(0) { $0 + $1 * $1 }).squareRoot())
    }

    // MARK: Drawing

    private func clear(_ context: CGContext, _ side: Int) { context.setFillColor(red: 0, green: 0, blue: 0, alpha: 1); context.fill(CGRect(x: 0, y: 0, width: side, height: side)) }
    /// `t` counts from the top left corner; Core Graphics, from the bottom.
    private func draw(_ image: CGImage, _ t: FaceTransform, on context: CGContext, _ side: Int) {
        let h = Double(image.height)
        context.saveGState()
        context.concatenate(CGAffineTransform(a: t.a, b: -t.b, c: t.b, d: t.a, tx: t.tx - t.b * h, ty: Double(side) - t.a * h - t.ty))
        context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
        context.restoreGState()
    }
}
