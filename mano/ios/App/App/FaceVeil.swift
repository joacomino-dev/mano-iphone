import Foundation

/// How somebody's face is covered in the app. The photo in Photos is never touched: this is drawn on the
/// copy that is about to be shown, before anything outside this code gets it.
struct FaceVeil: Hashable, Codable {
    enum Look: Hashable { case pixels, band, emoji(String) }
    var look: Look

    /// Another one in each photo, always the same in the same photo.
    static let any = "*"
    static let emojis = ["😎", "🥸", "🐸", "🐵", "🦊", "🐼", "🐷", "🐙", "🌻", "🎃", "👽", "🤖"]

    init(_ look: Look) { self.look = look }
    /// As it is kept and as the web side says it: «pixels», «band», «emoji:😎», any emoji there is, or «emoji:*».
    /// Up to 1.4 (58) there was a heart too, and « head» for the hair: whoever had them is still covered.
    init?(_ text: String) {
        let parts = text.split(separator: " ").map(String.init)
        guard let first = parts.first, parts.count == 1 || parts.count == 2 && parts[1] == "head" else { return nil }
        switch first {
        case "heart": look = .emoji(FaceVeil.emojis[0])
        case "pixels": look = .pixels
        case "band": look = .band
        default:
            guard first.hasPrefix("emoji:") else { return nil }
            let emoji = String(first.dropFirst(6))
            guard emoji == FaceVeil.any || emoji.count == 1 && FaceVeil.emoji(in: emoji) == emoji else { return nil }
            look = .emoji(emoji)
        }
    }
    /// Of what is kept about somebody. Something from another version that means nothing here still covers.
    static func kept(_ text: String) -> FaceVeil { FaceVeil(text) ?? FaceVeil(.pixels) }
    var text: String {
        switch look { case .pixels: return "pixels"; case .band: return "band"; case .emoji(let e): return "emoji:" + e }
    }
    /// The first emoji of what was typed, whole: a flag, a family or a tone of skin are several characters
    /// inside. A digit or a letter is not one, even if Unicode lists it for its keycap.
    static func emoji(in text: String) -> String? {
        text.first { one in
            guard one.utf8.count <= 64, let first = one.unicodeScalars.first else { return false }
            let rest = one.unicodeScalars.dropFirst()
            return first.properties.isEmojiPresentation || first.properties.isEmoji && rest.contains { $0.value == 0xFE0F || $0.value == 0x20E3 || $0.properties.isEmojiModifier }
        }.map { String($0) }
    }
    init(from decoder: Decoder) throws {
        let text = try decoder.singleValueContainer().decode(String.self)
        guard let veil = FaceVeil(text) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "not a veil")) }
        self = veil
    }
    func encode(to encoder: Encoder) throws { var one = encoder.singleValueContainer(); try one.encode(text) }
}

/// One face to cover, in fractions of the upright photo (StoredFace).
struct FaceCover: Hashable, Codable {
    var box: [Double], points: [Double], veil: FaceVeil
    /// What has to look the same every time this face is drawn.
    var seed: UInt64

    /// As it is kept on disk (FaceStore.veiled).
    static func text(_ covers: [FaceCover]) -> String { (try? JSONEncoder().encode(covers)).flatMap { String(data: $0, encoding: .utf8) } ?? "" }
    static func read(_ text: String) -> [FaceCover]? { try? JSONDecoder().decode([FaceCover].self, from: Data(text.utf8)) }

    /// Tells one way of covering a photo from any other: part of the name of the copy that is kept.
    static func key(_ covers: [FaceCover]) -> String {
        guard !covers.isEmpty else { return "" }
        var hash: UInt64 = 0xcbf29ce484222325
        let each: [String] = covers.map { (c: FaceCover) -> String in
            let places: [Double] = c.box + c.points, spots: [String] = places.map { (v: Double) -> String in String(Int((v * 10_000).rounded())) }
            return "\(c.veil.text)|\(c.seed)|\(spots.joined(separator: ","))"
        }
        let text = "\(FacePaint.version)|\(each.sorted().joined(separator: ";"))"
        for byte in text.utf8 { hash = (hash ^ UInt64(byte)) &* 0x100000001b3 }
        return String(hash, radix: 16)
    }
}

/// Where a face is and how it is turned, in pixels from the top left corner: an oval that holds all of it.
struct FaceOval {
    /// How much taller than wide.
    static let tall = 1.3
    var middle: SIMD2<Double>
    /// Half its width; half its height is `tall` times that.
    var radius: Double
    /// Where the face's own right and down point.
    var across: SIMD2<Double>
    var down: SIMD2<Double> { SIMD2(-across.y, across.x) }
    /// Half the height of the bar that covers the eyes, and where it goes.
    var eyes: SIMD2<Double>, brow: Double

    init?(_ cover: FaceCover, width: Double, height: Double) {
        let b = cover.box
        guard b.count == 4, width > 0, height > 0, (b + cover.points).allSatisfy({ $0.isFinite }), b[2] > 0, b[3] > 0 else { return nil }
        let size = SIMD2(b[2] * width, b[3] * height), centre = SIMD2((b[0] + b[2] / 2) * width, (b[1] + b[3] / 2) * height)
        // What both finders call a face goes from the forehead to the chin, more or less.
        var unit = max(size.y / 2.8, size.x / 2.2), right = SIMD2(1.0, 0.0), look = SIMD2(centre.x, centre.y - unit * 0.3)
        if cover.points.count == 10 {
            let p: [SIMD2<Double>] = (0..<5).map { (i: Int) -> SIMD2<Double> in SIMD2<Double>(cover.points[2 * i] * width, cover.points[2 * i + 1] * height) }
            // Turned with the face. Straightening the five points at once is steadier than the line of the
            // eyes, which says nothing in a profile.
            if let five = FacePoints(p), let t = FaceMath.align(five), t.scale > 1e-6 {
                let turned = SIMD2<Double>(t.a, -t.b) / t.scale, mouth: SIMD2<Double> = (p[3] + p[4]) / 2, eye: SIMD2<Double> = (p[0] + p[1]) / 2
                let deep: Double = FaceOval.length(mouth - eye), far: Double = five.eyes / 0.865
                // Points that do not fit in what was seen as a face say nothing.
                let most: Double = max(size.x, size.y)
                if deep < most, far < most * 1.2, FaceOval.length(eye - centre) < most * 0.75 {
                    right = turned; look = eye
                    // Looking up or down shortens one, and from the side the other.
                    unit = min(max(deep, far), unit * 1.5)
                }
            }
        }
        across = right; eyes = look; brow = unit * 0.4
        let along = SIMD2(-right.y, right.x)
        // From the hair line to under the chin, seen from the eyes.
        let top = -1.35, bottom = 1.85
        let half = (bottom - top) / 2 * unit, own = look + along * ((top + bottom) / 2 * unit)
        // And at least what was seen as a face, whatever the points say.
        middle = own * 0.7 + centre * 0.3
        radius = half / FaceOval.tall
        let place = middle
        func reach(_ q: SIMD2<Double>) -> Double {
            let d: SIMD2<Double> = q - place, x: Double = d.x * right.x + d.y * right.y, y: Double = d.x * along.x + d.y * along.y
            return FaceOval.length(SIMD2<Double>(x, y / FaceOval.tall))
        }
        for i in 0..<32 {
            let a: Double = Double(i) / 16 * Double.pi, c: Double = cos(a), d: Double = sin(a)
            let box = SIMD2<Double>(c * size.x, d * size.y) * 0.53, face: SIMD2<Double> = right * (c / FaceOval.tall) + along * d
            radius = max(radius, reach(centre + box), reach(own + face * half))
        }
    }
    /// Seen from the face: to its right, down, in half widths.
    func place(_ p: SIMD2<Double>) -> SIMD2<Double> { let d = p - middle; return SIMD2(d.x * across.x + d.y * across.y, d.x * down.x + d.y * down.y) / radius }
    static func length(_ v: SIMD2<Double>) -> Double { (v.x * v.x + v.y * v.y).squareRoot() }
}

/// Draws the covers on the pixels themselves. No Core Graphics: what is tested is what ships.
enum FacePaint {
    /// Changes with the drawing, so copies made before are not used again.
    static let version = 2
    /// Eight bits per colour, red first, four bytes per pixel; the fourth is ignored.
    struct Canvas {
        var pixels: UnsafeMutablePointer<UInt8>, width: Int, height: Int, line: Int
    }
    /// A square drawing with its transparency, already multiplied by it. `size`: half its side, in half widths
    /// of a face, to cover it with what is drawn and not with its holes.
    struct Stamp {
        var side: Int, pixels: [UInt8]
        let size: Double
        init(side: Int, pixels: [UInt8]) { self.side = side; self.pixels = pixels; size = Stamp.fit(side, pixels) }
        /// The smallest that leaves nothing of the oval out; one that never will (a banana) stops growing where
        /// it covers the most without hiding the rest of the photo.
        private static func fit(_ side: Int, _ pixels: [UInt8]) -> Double {
            let least = FaceOval.tall * 1.08, most = FaceOval.tall * 1.5
            var best = (size: least, much: -1.0)
            for step in 0...12 {
                let size = least + (most - least) * Double(step) / 12
                var inside = 0, solid = 0
                for y in -20...20 { for x in -20...20 {
                    let p = SIMD2(Double(x), Double(y)) / 20; guard p.x * p.x + p.y * p.y <= 1 else { continue }
                    let u = Int((p.x / size + 1) / 2 * Double(side)), v = Int((p.y * FaceOval.tall / size + 1) / 2 * Double(side))
                    inside += 1; if u >= 0, v >= 0, u < side, v < side, pixels[(v * side + u) * 4 + 3] > 200 { solid += 1 }
                } }
                let much = Double(solid) / Double(max(1, inside))
                if much > 0.97 { return size }
                if much > best.much + 0.012 * (size - best.size) / 0.0455 { best = (size, much) }
            }
            return best.size
        }
    }
    typealias Ink = SIMD3<Double>
    static let black = Ink(17, 13, 11), sand = Ink(236, 226, 208)

    static func paint(_ covers: [FaceCover], on canvas: Canvas, stamp: (String) -> Stamp?) {
        for cover in covers {
            guard let oval = FaceOval(cover, width: Double(canvas.width), height: Double(canvas.height)) else { blank(canvas); return }
            switch cover.veil.look {
            case .pixels: mosaic(oval, cover.seed, canvas)
            case .band: band(oval, canvas)
            case .emoji(let one):
                let emoji = one == FaceVeil.any ? FaceVeil.emojis[Int(mix(cover.seed) % UInt64(FaceVeil.emojis.count))] : one
                if let stamp = stamp(emoji) { sticker(oval, stamp, canvas) } else { mosaic(oval, cover.seed, canvas) }
            }
        }
    }
    /// Nothing of the photo: where the face is makes no sense.
    static func blank(_ canvas: Canvas) { fill(canvas, 0, 0, canvas.width, canvas.height) { _ in (sand, 1) } }

    // MARK: Bar

    private static func band(_ oval: FaceOval, _ canvas: Canvas) {
        // As wide as the face, wherever its middle is with respect to the eyes.
        let off = oval.place(oval.eyes), long = oval.radius * (1.02 + abs(off.x) * 0.5), middle = oval.eyes - oval.across * (off.x * oval.radius * 0.5) - oval.down * (oval.brow * 0.12)
        around(canvas, middle, long + oval.brow) { point in
            let d = point - middle, x = abs(d.x * oval.across.x + d.y * oval.across.y) - long, y = abs(d.x * oval.down.x + d.y * oval.down.y) - oval.brow
            return (black, max(0, min(1, 0.5 - max(x, y))))
        }
    }

    // MARK: Squares

    /// Big squares over the whole oval. Their tones are made up: of the photo there is only one colour, the
    /// average of the face, so there is nothing to undo.
    private static func mosaic(_ oval: FaceOval, _ seed: UInt64, _ canvas: Canvas) {
        let base = average(oval, canvas), cell = max(2, oval.radius / 3.1), reach = oval.radius * FaceOval.tall + cell * 1.5
        let count = Int((reach / cell).rounded(.up))
        for row in -count...count { for column in -count...count {
            let from = oval.middle + SIMD2(Double(column) - 0.5, Double(row) - 0.5) * cell
            // Whatever square touches the oval.
            let near = SIMD2(max(from.x, min(oval.middle.x, from.x + cell)), max(from.y, min(oval.middle.y, from.y + cell)))
            var touches = false
            for i in 0...4 where !touches { for j in 0...4 {
                let p = oval.place(from + SIMD2(Double(i), Double(j)) * (cell / 4))
                if p.x * p.x + (p.y / FaceOval.tall) * (p.y / FaceOval.tall) <= 1.02 { touches = true; break }
            } }
            let n = oval.place(near); if n.x * n.x + (n.y / FaceOval.tall) * (n.y / FaceOval.tall) <= 1.02 { touches = true }
            guard touches else { continue }
            let dice = mix(seed &+ UInt64(bitPattern: Int64(row * 97 + column))), tone = Double(dice % 1000) / 1000 - 0.5
            let ink = base * (1 + tone * 0.34 - Double(row) / Double(count) * 0.08)
            fill(canvas, Int(from.x.rounded()), Int(from.y.rounded()), Int((from.x + cell).rounded()), Int((from.y + cell).rounded())) { _ in (ink, 1) }
        } }
    }
    private static func average(_ oval: FaceOval, _ canvas: Canvas) -> Ink {
        var sum = Ink.zero, count = 0.0
        for y in -8...8 { for x in -8...8 where x * x + y * y <= 64 {
            let p = oval.middle + (oval.across * Double(x) + oval.down * (Double(y) * FaceOval.tall)) * (oval.radius * 0.07)
            let column = Int(p.x), row = Int(p.y)
            guard column >= 0, row >= 0, column < canvas.width, row < canvas.height else { continue }
            let at = canvas.pixels + row * canvas.line + column * 4
            sum += Ink(Double(at[0]), Double(at[1]), Double(at[2])); count += 1
        } }
        return count > 0 ? sum / count : sand
    }

    // MARK: Emoji

    /// Only the emoji. Under it the face is gone: in its place, and wherever the emoji has a hole, the tones
    /// around it run into the one colour that is taken from it, its average.
    private static func sticker(_ oval: FaceOval, _ stamp: Stamp, _ canvas: Canvas) {
        let half = oval.radius * stamp.size, side = Double(stamp.side), base = average(oval, canvas), ring = around(oval, canvas) ?? [base]
        around(canvas, oval.middle, max(half * 1.5, oval.radius * FaceOval.tall * 1.3 + 2)) { point in
            let q: SIMD2<Double> = oval.place(point) / SIMD2(1, FaceOval.tall), p: SIMD2<Double> = oval.place(point) * oval.radius
            let r: Double = FaceOval.length(q), out: Double = (r - 1.02) * oval.radius - 1
            // Whole inside the oval; outside, it fades into the photo.
            let under = out <= 0 ? 1 : max(0, 1 - out / max(1, oval.radius * 0.14))
            var below = base
            if under > 0 {
                let turn: Double = (atan2(q.y, q.x) / (2 * Double.pi) + 1) * Double(ring.count), i = Int(turn), f: Double = turn - Double(i)
                let near: Double = min(1, max(0, (r - 0.35) / 0.65)), soft: Double = near * near * (3 - 2 * near)
                let one: Ink = ring[i % ring.count] * (1 - f), next: Ink = ring[(i + 1) % ring.count] * f, rim: Ink = one + next
                below = base + (rim - base) * soft
            }
            let u = (p.x / half + 1) / 2 * side - 0.5, v = (p.y / half + 1) / 2 * side - 0.5
            guard u > -1, v > -1, u < side, v < side else { return (below, under) }
            let ink = blend(stamp, u, v), a: Double = min(1, ink.w / 255), rest: Double = under * (1 - a), all: Double = a + rest
            guard all > 0 else { return (below, 0) }
            let mixed: Ink = Ink(ink.x, ink.y, ink.z) + below * rest
            return (mixed / all, all)
        }
    }
    /// The colours just outside the oval, all the way round, each the average of a patch; where the photo ends
    /// or another face begins is not known here, so those next to it fill in.
    private static func around(_ oval: FaceOval, _ canvas: Canvas) -> [Ink]? {
        let count = 20
        var some: [Ink?] = (0..<count).map { (i: Int) -> Ink? in
            var sum = Ink.zero, seen = 0.0
            for a in -3...3 { for b in 0...6 {
                let turn: Double = (Double(i) + Double(a) / 6) / Double(count) * 2 * Double.pi, far: Double = oval.radius * (1.04 + Double(b) * 0.02) + 1.5
                let x: Double = cos(turn) * far, y: Double = sin(turn) * far * FaceOval.tall, p: SIMD2<Double> = oval.middle + oval.across * x + oval.down * y
                guard p.x >= 0, p.y >= 0, p.x < Double(canvas.width), p.y < Double(canvas.height) else { continue }
                let at = canvas.pixels + Int(p.y) * canvas.line + Int(p.x) * 4
                sum += Ink(Double(at[0]), Double(at[1]), Double(at[2])); seen += 1
            } }
            return seen >= 12 ? sum / seen : nil
        }
        guard some.contains(where: { $0 != nil }) else { return nil }
        for _ in 0..<count where some.contains(where: { $0 == nil }) {
            let last = some
            for i in 0..<count where last[i] == nil { some[i] = last[(i + 1) % count] ?? last[(i + count - 1) % count] }
        }
        let all: [Ink] = some.compactMap { $0 }
        return (0..<count).map { (i: Int) -> Ink in
            let before: Ink = all[(i + count - 1) % count], after: Ink = all[(i + 1) % count], sum: Ink = before + after + all[i] * 2
            return sum / 4
        }
    }
    /// Between the four pixels around a point.
    private static func blend(_ stamp: Stamp, _ u: Double, _ v: Double) -> SIMD4<Double> {
        let i = Int(u.rounded(.down)), j = Int(v.rounded(.down)), fx: Double = u - Double(i), fy: Double = v - Double(j)
        func pixel(_ x: Int, _ y: Int) -> SIMD4<Double> {
            guard x >= 0, y >= 0, x < stamp.side, y < stamp.side else { return .zero }
            let at = (y * stamp.side + x) * 4
            return SIMD4<Double>(Double(stamp.pixels[at]), Double(stamp.pixels[at + 1]), Double(stamp.pixels[at + 2]), Double(stamp.pixels[at + 3]))
        }
        let above: SIMD4<Double> = pixel(i, j) * (1 - fx) + pixel(i + 1, j) * fx
        let under: SIMD4<Double> = pixel(i, j + 1) * (1 - fx) + pixel(i + 1, j + 1) * fx
        return above * (1 - fy) + under * fy
    }

    // MARK: Pixels

    static func mix(_ seed: UInt64) -> UInt64 {
        var z = seed &+ 0x9e3779b97f4a7c15
        z = (z ^ (z >> 30)) &* 0xbf58476d1ce4e5b9; z = (z ^ (z >> 27)) &* 0x94d049bb133111eb
        return z ^ (z >> 31)
    }
    private static func around(_ canvas: Canvas, _ middle: SIMD2<Double>, _ reach: Double, _ ink: (SIMD2<Double>) -> (Ink, Double)) {
        // A face can be partly out of the photo, and the numbers have to fit in an Int.
        guard middle.x.isFinite, middle.y.isFinite, reach.isFinite, abs(middle.x) < 1e6, abs(middle.y) < 1e6, reach < 1e6 else { blank(canvas); return }
        fill(canvas, Int(middle.x - reach) - 1, Int(middle.y - reach) - 1, Int(middle.x + reach) + 2, Int(middle.y + reach) + 2, ink)
    }
    /// From one corner up to the other, that one left out.
    private static func fill(_ canvas: Canvas, _ left: Int, _ top: Int, _ right: Int, _ bottom: Int, _ ink: (SIMD2<Double>) -> (Ink, Double)) {
        let x0 = max(0, left), y0 = max(0, top), x1 = min(canvas.width, right), y1 = min(canvas.height, bottom)
        guard x0 < x1, y0 < y1 else { return }
        for y in y0..<y1 {
            var at = canvas.pixels + y * canvas.line + x0 * 4
            for x in x0..<x1 {
                let (color, much) = ink(SIMD2(Double(x) + 0.5, Double(y) + 0.5))
                if much > 0 {
                    let old = Ink(Double(at[0]), Double(at[1]), Double(at[2])), new = old + (color - old) * much
                    at[0] = UInt8(max(0, min(255, new.x.rounded()))); at[1] = UInt8(max(0, min(255, new.y.rounded()))); at[2] = UInt8(max(0, min(255, new.z.rounded())))
                }
                at += 4
            }
        }
    }
}
