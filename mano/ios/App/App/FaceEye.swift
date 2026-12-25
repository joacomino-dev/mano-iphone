import CoreGraphics
import CoreML
import Foundation
import Vision

/// Looks at one upright picture and says where its faces are and, of each one, the 512 numbers that tell
/// it from others. Apple finds them (Vision); AuraFace, on the iPhone, turns them into numbers. No UIKit,
/// no Photos: macOS checks the same code (.github/workflows/faces.yml).
final class FaceEye {
    enum Problem: Error { case model }
    private let model: MLModel, input: MLMultiArray, canvas: CGContext

    /// `model`: AuraFace.mlmodelc (scripts/face-model).
    init(model url: URL, units: MLComputeUnits = .all) throws {
        let settings = MLModelConfiguration(); settings.computeUnits = units
        model = try MLModel(contentsOf: url, configuration: settings)
        let side = FaceMath.side
        input = try MLMultiArray(shape: [1, 3, NSNumber(value: side), NSNumber(value: side)], dataType: .float32)
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Problem.model }
        context.interpolationQuality = .high
        canvas = context
    }

    /// The faces of a picture, largest first. Those too small to tell whose they are carry no numbers:
    /// there is somebody there, and that is all that is known.
    func look(_ image: CGImage, asset: String) throws -> [StoredFace] {
        let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]), marks = VNDetectFaceLandmarksRequest()
        try handler.perform([marks])
        guard let seen = marks.results, !seen.isEmpty else { return [] }
        let quality = VNDetectFaceCaptureQualityRequest(); quality.inputFaceObservations = seen
        var good: [UUID: Double] = [:]
        // Hardware without it only loses the figure.
        if (try? handler.perform([quality])) != nil { for face in quality.results ?? [] { good[face.uuid] = Double(face.faceCaptureQuality ?? 0) } }
        let w = Double(image.width), h = Double(image.height)
        return try seen.sorted { $0.boundingBox.width > $1.boundingBox.width }.prefix(60).map { face in
            let b = face.boundingBox, pixels = Double(b.width) * w
            var found = StoredFace(asset: asset, box: [Double(b.minX), Double(1 - b.maxY), Double(b.width), Double(b.height)], points: [], pixels: pixels, quality: good[face.uuid] ?? 0, print: [])
            guard let points = FaceEye.points(face, w, h) else { return found }
            found.points = points.points.flatMap { [$0.x / w, $0.y / h] }
            guard pixels >= FaceMath.smallest, face.confidence >= 0.3, let numbers = try numbers(image, points) else { return found }
            found.print = FaceMath.pack(numbers)
            return found
        }
    }

    /// The five points the model wants, from the ones Vision gives. In pixels, from the top left corner.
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

    /// The face, straightened to 112 × 112 and through the model.
    func numbers(_ image: CGImage, _ points: FacePoints) throws -> [Float]? {
        guard let t = FaceMath.align(points) else { return nil }
        let side = Double(FaceMath.side), h = Double(image.height)
        // The template counts pixels by their centre (+0.5) and from the top; Core Graphics, from the bottom.
        let move = CGAffineTransform(a: t.a, b: -t.b, c: t.b, d: t.a, tx: t.tx + 0.5 - t.b * h, ty: side - t.a * h - t.ty - 0.5)
        canvas.saveGState()
        canvas.setFillColor(red: 0, green: 0, blue: 0, alpha: 1); canvas.fill(CGRect(x: 0, y: 0, width: side, height: side))
        canvas.concatenate(move)
        canvas.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
        canvas.restoreGState()
        return try numbers()
    }
    private func numbers() throws -> [Float]? {
        let side = FaceMath.side, count = side * side
        guard let pixels = canvas.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
        let line = canvas.bytesPerRow, to = input.dataPointer.assumingMemoryBound(to: Float.self)
        for y in 0..<side { for x in 0..<side { for c in 0..<3 { to[c * count + y * side + x] = (Float(pixels[y * line + x * 4 + c]) - 127.5) / 127.5 } } }
        return try numbers(input)
    }
    /// 1 × 3 × 112 × 112, already prepared.
    func numbers(_ face: MLMultiArray) throws -> [Float]? {
        let answer = try model.prediction(from: MLDictionaryFeatureProvider(dictionary: ["face": face]))
        guard let out = answer.featureValue(for: "print")?.multiArrayValue, out.count == FaceMath.size else { throw Problem.model }
        return FaceMath.unit((0..<out.count).map { out[$0].floatValue })
    }
}
