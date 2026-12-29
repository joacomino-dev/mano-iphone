import Foundation

/// Covering a face: nothing of the photo is left inside its oval, whatever its size, its turn and where it is.
///     swiftc -O ../../../ios/App/App/FaceMath.swift ../../../ios/App/App/FaceVeil.swift main.swift && ./main
func check(_ ok: Bool, _ what: @autoclosure () -> String, line: Int = #line) { if !ok { print("FAILED at line \(line): \(what())"); exit(1) } }

for text in ["heart", "pixels head", "band", "emoji:😎", "emoji:* head", "emoji:👩‍🚀"] { check(FaceVeil(text)?.text == text, "round trip: \(text)") }
for text in ["", "blur", "heart small", "emoji:", "emoji:ab", "emoji:😎😎", "heart head head"] { check(FaceVeil(text) == nil, "not a veil: \(text)") }
check(Set(FaceVeil.emojis).count == FaceVeil.emojis.count && FaceVeil.emojis.allSatisfy { FaceVeil("emoji:" + $0) != nil }, "the emojis are valid")
// The heart, with its white border, holds the whole oval.
for i in 0..<720 { let a = Double(i) / 360 * .pi; check(FacePaint.heartCovers(SIMD2(cos(a), sin(a) * FaceOval.tall)) < FacePaint.heartBorder - 0.005, "the oval is inside the heart at \(i / 2)°") }

let empty = FacePaint.Stamp(side: 8, pixels: [UInt8](repeating: 0, count: 256))
/// The same photo twice, but for what is in it.
func canvas(_ w: Int, _ h: Int, _ sign: Int) -> [UInt8] {
    var out = [UInt8](repeating: 255, count: w * h * 4)
    for y in 0..<h { for x in 0..<w { for c in 0..<3 { out[(y * w + x) * 4 + c] = UInt8(128 + sign * 60 * ((x + y) % 2 == 0 ? 1 : -1)) } } }
    return out
}
func painted(_ cover: FaceCover, _ w: Int, _ h: Int, _ sign: Int) -> [UInt8] {
    var pixels = canvas(w, h, sign)
    pixels.withUnsafeMutableBufferPointer { FacePaint.paint([cover], on: .init(pixels: $0.baseAddress!, width: w, height: h, line: w * 4), stamp: { _ in empty }) }
    return pixels
}
/// The five points of a face with that middle, width and turn, in pixels.
func points(_ m: SIMD2<Double>, _ width: Double, _ turn: Double, _ side: Double = 1) -> [SIMD2<Double>] {
    let k = width / 80, centre = SIMD2(56.0, 71.0)
    return FaceMath.template.map { p in let d = (p - centre) * k, x = d.x * side; return m + SIMD2(x * cos(turn) - d.y * sin(turn), x * sin(turn) + d.y * cos(turn)) }
}
var tried = 0
for (w, h) in [(300, 400), (640, 360)] { for size in [0.06, 0.2, 0.55] { for turn in stride(from: 0.0, to: 2 * .pi, by: .pi / 3) { for (x, y) in [(0.5, 0.5), (0.04, 0.3), (0.9, 0.97)] { for style in ["heart", "pixels", "emoji:😎", "pixels head"] {
    let W = Double(w), H = Double(h), wide = size * Double(min(w, h)), m = SIMD2(x * W, y * H), side = turn == 0 ? 0.35 : 1, five = points(m, wide, turn, side)
    let cover = FaceCover(box: [(m.x - wide / 2) / W, (m.y - wide * 0.65) / H, wide / W, wide * 1.3 / H], points: five.flatMap { [$0.x / W, $0.y / H] }, veil: FaceVeil(style)!, seed: UInt64(tried))
    guard let oval = FaceOval(cover, width: W, height: H) else { check(false, "an oval"); continue }
    check(five.allSatisfy { let p = oval.place($0); return p.x * p.x + p.y * p.y / (FaceOval.tall * FaceOval.tall) < 0.75 }, "the eyes, the nose and the mouth are well inside")
    let a = painted(cover, w, h, 1), b = painted(cover, w, h, -1); tried += 1
    // The squares may take the average, which is not the same to the last digit.
    let most = style.hasPrefix("pixels") ? 24 : 0
    for row in 0..<h { for column in 0..<w {
        let p = oval.place(SIMD2(Double(column) + 0.5, Double(row) + 0.5)), at = (row * w + column) * 4
        if p.x * p.x + p.y * p.y / (FaceOval.tall * FaceOval.tall) < 0.97 { check(abs(Int(a[at]) - Int(b[at])) <= most, "\(style): the photo shows at \(column),\(row) of \(w)×\(h), size \(size), turn \(turn)") }
        else if abs(p.x) > 3 || abs(p.y) > 3 { check(a[at] == UInt8(128 + 60 * ((row + column) % 2 == 0 ? 1 : -1)), "\(style): nothing far away changes") }
    } }
} } } } }
check(tried == 432, "all tried: \(tried)")

// The bar is over both eyes, however the head leans.
for turn in stride(from: 0.0, to: 2 * .pi, by: .pi / 5) {
    let m = SIMD2(150.0, 200.0), five = points(m, 120, turn), cover = FaceCover(box: [0.3, 0.3, 0.4, 0.4], points: five.flatMap { [$0.x / 300, $0.y / 400] }, veil: FaceVeil(.band), seed: 1)
    let a = painted(cover, 300, 400, 1)
    for eye in five[0...1] { for (dx, dy) in [(0, 0), (-6, 0), (6, 0), (0, 6), (0, -6)] { let at = ((Int(eye.y) + dy) * 300 + Int(eye.x) + dx) * 4; check(a[at] == 17 && a[at + 1] == 13, "the bar covers the eyes at \(turn)") } }
}
// Without points, or with impossible ones, it goes by the box; with an impossible box, nothing is shown.
let box = [0.4, 0.4, 0.2, 0.2], bad = FaceCover(box: box, points: [Double](repeating: 0.99, count: 10), veil: FaceVeil(.heart), seed: 1), none = FaceCover(box: box, points: [], veil: FaceVeil(.heart), seed: 1)
for cover in [bad, none] { let oval = FaceOval(cover, width: 300, height: 400)!; for (x, y) in [(0.4, 0.5), (0.6, 0.5), (0.5, 0.4), (0.5, 0.6)] { let p = oval.place(SIMD2(x * 300, y * 400)); check(p.x * p.x + p.y * p.y / (FaceOval.tall * FaceOval.tall) <= 1, "the box is inside") } }
for box in [[0.4, 0.4, 0, 0.2], [Double.nan, 0, 0.1, 0.1], [0.1, 0.1]] { let cover = FaceCover(box: box, points: [], veil: FaceVeil(.heart), seed: 1); check(painted(cover, 60, 80, 1) == painted(cover, 60, 80, -1), "all of it is covered") }

check(FaceCover.read(FaceCover.text([bad, none])) == [bad, none] && FaceCover.read("[]") == [] && FaceCover.read("") == nil && FaceCover.read("[{}]") == nil, "kept and read")
// The same face, the same drawing; any change, another copy.
let one = FaceCover(box: box, points: [], veil: FaceVeil(.pixels), seed: 7); var other = one; other.seed = 8
check(painted(one, 90, 120, 1) == painted(one, 90, 120, 1) && painted(one, 90, 120, 1) != painted(other, 90, 120, 1), "always the same")
var hair = one; hair.veil.head = true
check(Set([[one], [other], [hair], [one, other]].map(FaceCover.key)).count == 4 && FaceCover.key([one, other]) == FaceCover.key([other, one]) && FaceCover.key([]).isEmpty, "the name of the copy")
print("VEIL_OK: \(tried) faces covered, nothing of them left")
