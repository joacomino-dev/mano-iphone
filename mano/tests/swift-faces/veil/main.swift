import Foundation

/// Covering a face: nothing of what tells whose it is is left, and nothing beside it changes, whatever its size, its
/// turn and where it is.
///     swiftc -O ../../../ios/App/App/FaceMath.swift ../../../ios/App/App/FaceVeil.swift main.swift && ./main
func check(_ ok: Bool, _ what: @autoclosure () -> String, line: Int = #line) { if !ok { print("FAILED at line \(line): \(what())"); exit(1) } }

for text in ["pixels", "band", "emoji:😎", "emoji:*", "emoji:👩‍🚀", "emoji:🇪🇨", "emoji:🏴󠁧󠁢󠁥󠁮󠁧󠁿", "emoji:👩🏻‍❤️‍💋‍👨🏿", "emoji:❤️", "emoji:1️⃣", "emoji:👍🏽"] { check(FaceVeil(text)?.text == text, "round trip: \(text)") }
for text in ["", "blur", "pixels small", "emoji:", "emoji:ab", "emoji:a", "emoji:1", "emoji:#", "emoji:😎😎", "pixels head head"] { check(FaceVeil(text) == nil, "not a veil: \(text)") }
// What was chosen up to 1.4 (58) goes on covering, and so does something nobody understands.
check(FaceVeil("heart")?.text == "emoji:😎" && FaceVeil("heart head")?.text == "emoji:😎" && FaceVeil("pixels head")?.text == "pixels" && FaceVeil("emoji:🦊 head")?.text == "emoji:🦊", "from another version")
check(FaceVeil.kept("emoji:??").text == "pixels" && FaceVeil.kept("band").text == "band", "never uncovered for not being understood")
check(FaceVeil.emoji(in: "hola 👨‍👩‍👧‍👦!😎") == "👨‍👩‍👧‍👦" && FaceVeil.emoji(in: "12 #a ñ ©") == nil && FaceVeil.emoji(in: "©️") == "©️", "the first emoji of what is typed")
check(Set(FaceVeil.emojis).count == FaceVeil.emojis.count && FaceVeil.emojis.allSatisfy { FaceVeil("emoji:" + $0) != nil }, "the emojis are valid")
// A full disc hides a face by itself, and is as big as the face; one with a hole in the middle needs a plain face under it.
func disc(_ side: Int, _ hole: Double = 0) -> [UInt8] {
    (0..<side * side).flatMap { i -> [UInt8] in let x = (Double(i % side) + 0.5) / Double(side) * 2 - 1, y = (Double(i / side) + 0.5) / Double(side) * 2 - 1, r = x * x + y * y; return r <= 1 && r >= hole * hole ? [200, 180, 40, 255] : [0, 0, 0, 0] }
}
let round = FacePaint.Stamp(side: 128, pixels: disc(128)), holed = FacePaint.Stamp(side: 128, pixels: disc(128, 0.5))
check(round.whole && round.size == 1 && !holed.whole && holed.size < 1.2, "how big each one goes: \(round.size), \(holed.size)")
// Narrow at the top, as 💩: it grows and moves until it hides the same.
let pile = FacePaint.Stamp(side: 128, pixels: (0..<128 * 128).flatMap { i -> [UInt8] in let x = abs(Double(i % 128) - 63.5) / 64, y = Double(i / 128) / 128; return x < 0.06 + y * 0.94 ? [90, 60, 40, 255] : [0, 0, 0, 0] })
check(pile.whole && pile.size > 1 && pile.size < 1.4 && pile.shift.y < 0, "a pile: \(pile.size), \(pile.shift)")

let empty = FacePaint.Stamp(side: 8, pixels: [UInt8](repeating: 0, count: 256))
/// The same photo twice, but for what is in it; with an oval, only what is inside that is another.
func canvas(_ w: Int, _ h: Int, _ sign: Int, _ oval: FaceOval? = nil) -> [UInt8] {
    var out = [UInt8](repeating: 255, count: w * h * 4)
    for y in 0..<h { for x in 0..<w {
        var side = sign
        if let oval { let p = oval.place(SIMD2(Double(x) + 0.5, Double(y) + 0.5)); if p.x * p.x + p.y * p.y / (FaceOval.tall * FaceOval.tall) > 1 { side = 1 } }
        for c in 0..<3 { out[(y * w + x) * 4 + c] = UInt8(128 + side * 60 * ((x + y) % 2 == 0 ? 1 : -1)) }
    } }
    return out
}
func painted(_ cover: FaceCover, _ w: Int, _ h: Int, _ sign: Int, _ stamp: FacePaint.Stamp = empty, only oval: FaceOval? = nil) -> [UInt8] {
    var pixels = canvas(w, h, sign, oval)
    pixels.withUnsafeMutableBufferPointer { FacePaint.paint([cover], on: .init(pixels: $0.baseAddress!, width: w, height: h, line: w * 4), stamp: { _ in stamp }) }
    return pixels
}
/// The five points of a face with that middle, width and turn, in pixels.
func points(_ m: SIMD2<Double>, _ width: Double, _ turn: Double, _ side: Double = 1) -> [SIMD2<Double>] {
    let k = width / 80, centre = SIMD2(56.0, 71.0)
    return FaceMath.template.map { p in let d = (p - centre) * k, x = d.x * side; return m + SIMD2(x * cos(turn) - d.y * sin(turn), x * sin(turn) + d.y * cos(turn)) }
}
var tried = 0
for (w, h) in [(300, 400), (640, 360)] { for size in [0.06, 0.2, 0.55] { for turn in stride(from: 0.0, to: 2 * .pi, by: .pi / 3) { for (x, y) in [(0.5, 0.5), (0.04, 0.3), (0.9, 0.97)] { for style in ["pixels", "emoji:😎", "emoji:🎃", "emoji:🤡", "emoji:💩"] {
    let W = Double(w), H = Double(h), wide = size * Double(min(w, h)), m = SIMD2(x * W, y * H), side = turn == 0 ? 0.35 : 1, five = points(m, wide, turn, side)
    let cover = FaceCover(box: [(m.x - wide / 2) / W, (m.y - wide * 0.65) / H, wide / W, wide * 1.3 / H], points: five.flatMap { [$0.x / W, $0.y / H] }, veil: FaceVeil(style)!, seed: UInt64(tried))
    guard let oval = FaceOval(cover, width: W, height: H) else { check(false, "an oval"); continue }
    check(five.allSatisfy { FaceOval.core(oval.place($0)) < 0.9 }, "the eyes, the nose and the mouth are well inside: \(five.map { FaceOval.core(oval.place($0)) })")
    let own = ["emoji:🎃": holed, "emoji:🤡": round, "emoji:💩": pile][style] ?? empty, a = painted(cover, w, h, 1, own, only: oval), b = painted(cover, w, h, -1, own, only: oval); tried += 1
    // What is put there takes the average of the face, which is not the same to the last digit.
    let most = 24
    for row in 0..<h { for column in 0..<w {
        let p = oval.place(SIMD2(Double(column) + 0.5, Double(row) + 0.5)), at = (row * w + column) * 4, pixel = 1.5 / oval.radius
        // One that hides a face by itself may leave a bit of forehead or chin; what goes under the rest, none of it.
        let covered = style != "pixels" && !own.whole ? FaceOval.face(p) < 0.99 - pixel : FaceOval.core(p) < (own.whole ? 0.84 : 0.99) - pixel
        if covered { check(abs(Int(a[at]) - Int(b[at])) <= most, "\(style): the photo shows at \(column),\(row) of \(w)×\(h), size \(size), turn \(turn)") }
        // And beside it the photo is the photo: no halo, no fading.
        let q = (p - own.shift) / own.size, out = style == "pixels" ? FaceOval.face(p) > 1.4 + pixel * 3 : max(abs(q.x), abs(q.y)) > 1 + pixel * 2 && (own.whole || FaceOval.face(p) > 1 + pixel * 2)
        let disc = style == "emoji:🤡" && FaceOval.length(q) > 1 + pixel * 2 + 0.02
        if out || disc { check(a[at] == UInt8(128 + 60 * ((row + column) % 2 == 0 ? 1 : -1)), "\(style): something beside it changes at \(column),\(row), size \(size), turn \(turn)") }
    } }
} } } } }
check(tried == 540, "all tried: \(tried)")

// The bar is over both eyes, however the head leans.
for turn in stride(from: 0.0, to: 2 * .pi, by: .pi / 5) {
    let m = SIMD2(150.0, 200.0), five = points(m, 120, turn), cover = FaceCover(box: [0.3, 0.3, 0.4, 0.4], points: five.flatMap { [$0.x / 300, $0.y / 400] }, veil: FaceVeil(.band), seed: 1)
    let a = painted(cover, 300, 400, 1)
    for eye in five[0...1] { for (dx, dy) in [(0, 0), (-6, 0), (6, 0), (0, 6), (0, -6)] { let at = ((Int(eye.y) + dy) * 300 + Int(eye.x) + dx) * 4; check(a[at] == 17 && a[at + 1] == 13, "the bar covers the eyes at \(turn)") } }
}
// Without points, or with impossible ones, it goes by the box; with an impossible box, nothing is shown.
let box = [0.4, 0.4, 0.2, 0.2], bad = FaceCover(box: box, points: [Double](repeating: 0.99, count: 10), veil: FaceVeil(.emoji("😎")), seed: 1), none = FaceCover(box: box, points: [], veil: FaceVeil(.emoji("😎")), seed: 1)
for cover in [bad, none] { let oval = FaceOval(cover, width: 300, height: 400)!; for (x, y) in [(0.4, 0.5), (0.6, 0.5), (0.5, 0.4), (0.5, 0.6)] { let p = oval.place(SIMD2(x * 300, y * 400)); check(p.x * p.x + p.y * p.y / (FaceOval.tall * FaceOval.tall) <= 1, "the box is inside") } }
for box in [[0.4, 0.4, 0, 0.2], [Double.nan, 0, 0.1, 0.1], [0.1, 0.1]] { let cover = FaceCover(box: box, points: [], veil: FaceVeil(.emoji("😎")), seed: 1); check(painted(cover, 60, 80, 1) == painted(cover, 60, 80, -1), "all of it is covered") }

check(FaceCover.read(FaceCover.text([bad, none])) == [bad, none] && FaceCover.read("[]") == [] && FaceCover.read("") == nil && FaceCover.read("[{}]") == nil, "kept and read")
// The same face, the same drawing; any change, another copy.
let one = FaceCover(box: box, points: [], veil: FaceVeil(.pixels), seed: 7); var other = one; other.seed = 8
check(painted(one, 90, 120, 1) == painted(one, 90, 120, 1) && painted(one, 90, 120, 1) != painted(other, 90, 120, 1), "always the same")
var barred = one; barred.veil = FaceVeil(.band)
check(Set([[one], [other], [barred], [one, other]].map(FaceCover.key)).count == 4 && FaceCover.key([one, other]) == FaceCover.key([other, one]) && FaceCover.key([]).isEmpty, "the name of the copy")
print("VEIL_OK: \(tried) faces covered, nothing of them left")
