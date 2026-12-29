import Foundation
#if canImport(Accelerate)
import Accelerate
#endif

/// «Personas»: the arithmetic on its own, with no photos, no model and no iOS. The code that ships is
/// the code that is measured (scripts/face-bench/phone, docs/ai-handoff/PERSONAS_MEDIDAS.md).
///
/// Every face is 640 numbers of length one. The product of two faces says how alike they are.

/// Five points of a face, in pixels from the top left corner: the eye on the left of the picture, the
/// one on the right, the tip of the nose and the two corners of the mouth, left first.
struct FacePoints: Equatable {
    var points: [SIMD2<Double>]
    init?(_ points: [SIMD2<Double>]) {
        guard points.count == 5, points.allSatisfy({ $0.x.isFinite && $0.y.isFinite }) else { return nil }
        self.points = points
    }
    var eyes: Double { let d = points[1] - points[0]; return (d.x * d.x + d.y * d.y).squareRoot() }
}

/// Turn, scale and move, nothing else: a·x − b·y + tx, b·x + a·y + ty.
struct FaceTransform: Equatable {
    var a: Double, b: Double, tx: Double, ty: Double
    func apply(_ p: SIMD2<Double>) -> SIMD2<Double> { SIMD2(a * p.x - b * p.y + tx, b * p.x + a * p.y + ty) }
    var scale: Double { (a * a + b * b).squareRoot() }
}

enum FaceMath {
    /// What AuraFace says of a face, what SFace says, and the two together.
    static let largeSize = 512, smallSize = 128, size = 640
    /// How much the large one counts. From 0.35 to 0.65 the results are the same.
    static let largeShare: Float = 0.5
    static let side = 112
    /// Under this width, in pixels, there is not enough of a face to say whose it is (PERSONAS_MEDIDAS.md).
    static let smallest = 24.0
    /// Where the model expects those five points in its 112 × 112 picture.
    static let template: [SIMD2<Double>] = [SIMD2(38.2946, 51.6963), SIMD2(73.5318, 51.5014), SIMD2(56.0252, 71.7366), SIMD2(41.5493, 92.3655), SIMD2(70.7299, 92.2041)]

    /// The turn, scale and shift that best takes the points of a face to the template (least squares).
    static func align(_ face: FacePoints) -> FaceTransform? {
        let n = Double(template.count), p = face.points
        let from = p.reduce(SIMD2<Double>.zero, +) / n, to = template.reduce(SIMD2<Double>.zero, +) / n
        var dot = 0.0, cross = 0.0, spread = 0.0
        for i in template.indices {
            let u = p[i] - from, v = template[i] - to
            dot += u.x * v.x + u.y * v.y; cross += u.x * v.y - u.y * v.x; spread += u.x * u.x + u.y * u.y
        }
        guard spread > 1e-6 else { return nil }
        let a = dot / spread, b = cross / spread
        guard a.isFinite, b.isFinite, a * a + b * b > 1e-12 else { return nil }
        return FaceTransform(a: a, b: b, tx: to.x - a * from.x + b * from.y, ty: to.y - b * from.x - a * from.y)
    }

    /// Both opinions of a face in one: comparing two of these is comparing both at once.
    static func join(_ large: [Float], _ small: [Float]) -> [Float]? {
        guard large.count == largeSize, small.count == smallSize, let a = unit(large), let b = unit(small) else { return nil }
        let rest = (1 - largeShare * largeShare).squareRoot()
        return a.map { $0 * largeShare } + b.map { $0 * rest }
    }
    static func unit(_ values: [Float]) -> [Float]? {
        var sum: Float = 0
        for v in values { sum += v * v }
        guard sum.isFinite, sum > 1e-12 else { return nil }
        let k = 1 / sum.squareRoot()
        return values.map { $0 * k }
    }
    /// One byte per number: what is stored. Losing the rest moves a product by about 0.0001.
    static func pack(_ values: [Float]) -> [Int8] {
        let top = values.reduce(Float(0)) { max($0, abs($1)) }, k = top > 0 ? 127 / top : 0
        return values.map { Int8(max(-127, min(127, ($0 * k).rounded()))) }
    }
}

/// Every face known, one row each.
struct FaceTable {
    private(set) var count = 0
    private var rows: [Int8] = []
    private var scale: [Float] = []

    mutating func append(_ packed: [Int8]) {
        precondition(packed.count == FaceMath.size)
        var sum: Float = 0
        for v in packed { sum += Float(v) * Float(v) }
        rows.append(contentsOf: packed); scale.append(sum > 0 ? 1 / sum.squareRoot() : 0); count += 1
    }
    /// A row of another table, as it is.
    mutating func append(_ other: FaceTable, _ row: Int) { rows.append(contentsOf: other.rows[row * FaceMath.size..<(row + 1) * FaceMath.size]); scale.append(other.scale[row]); count += 1 }
    func row(_ index: Int) -> [Float] {
        let k = scale[index], start = index * FaceMath.size
        return (0..<FaceMath.size).map { Float(rows[start + $0]) * k }
    }
    /// The centre of some rows, of length one.
    func center(_ indices: [Int]) -> [Float] {
        var sum = [Float](repeating: 0, count: FaceMath.size)
        for i in indices { let r = row(i); for j in 0..<FaceMath.size { sum[j] += r[j] } }
        return FaceMath.unit(sum) ?? sum
    }
    /// Every row (or only `only`) against every query, a block of rows at a time: `body` gets the place
    /// of the first row of the block, how many there are and their products, one line per row.
    func products(with queries: [Float], only: Range<Int>? = nil, _ body: (Int, Int, UnsafePointer<Float>) -> Void) {
        let n = FaceMath.size, m = queries.count / n, range = only ?? 0..<count, step = 256
        guard m > 0, !range.isEmpty else { return }
        var block = [Float](repeating: 0, count: step * n), out = [Float](repeating: 0, count: step * m)
        // Accelerate wants the queries standing.
        var standing = [Float](repeating: 0, count: queries.count)
        for q in 0..<m { for j in 0..<n { standing[j * m + q] = queries[q * n + j] } }
        var first = range.lowerBound
        while first < range.upperBound {
            let height = min(step, range.upperBound - first)
            rows.withUnsafeBufferPointer { source in
                block.withUnsafeMutableBufferPointer { target in
                    for r in 0..<height {
                        let k = scale[first + r], from = source.baseAddress! + (first + r) * n, to = target.baseAddress! + r * n
                        for j in 0..<n { to[j] = Float(from[j]) * k }
                    }
                }
            }
            multiply(block, height, queries, standing, m, &out)
            out.withUnsafeBufferPointer { body(first, height, $0.baseAddress!) }
            first += height
        }
    }
    private func multiply(_ block: [Float], _ height: Int, _ queries: [Float], _ standing: [Float], _ m: Int, _ out: inout [Float]) {
        let n = FaceMath.size
        #if canImport(Accelerate)
        vDSP_mmul(block, 1, standing, 1, &out, 1, vDSP_Length(height), vDSP_Length(m), vDSP_Length(n))
        #else
        block.withUnsafeBufferPointer { a in queries.withUnsafeBufferPointer { b in out.withUnsafeMutableBufferPointer { c in
            for r in 0..<height { for q in 0..<m {
                let x = UnsafeRawPointer(a.baseAddress! + r * n), y = UnsafeRawPointer(b.baseAddress! + q * n)
                var sum = SIMD16<Float>.zero, at = 0
                while at < n * 4 {
                    sum += x.loadUnaligned(fromByteOffset: at, as: SIMD16<Float>.self) * y.loadUnaligned(fromByteOffset: at, as: SIMD16<Float>.self); at += 64
                }
                c[r * m + q] = sum.sum()
            } }
        } } }
        #endif
    }
    /// One query against every row.
    func products(with query: [Float]) -> [Float] {
        var all = [Float](repeating: 0, count: count)
        products(with: query) { first, height, p in for r in 0..<height { all[first + r] = p[r] } }
        return all
    }
}

/// Faces of the same person put together, with nobody saying who they are: two groups are one when the
/// average likeness between their faces reaches `limit` (average linkage; the sums of the rows give it
/// exactly). Two faces of one photo are never the same person. At 0.44, 3 groups of 80 had somebody else
/// inside: whoever names a group sees its faces first.
struct FaceGroups {
    static let limit: Float = 0.44
    private(set) var of: [Int] = []            // Row -> group.
    private(set) var members: [[Int]] = []     // Group -> rows; empty once joined to another.
    private var sums: [Float] = []
    private var photos: [Set<Int>] = []

    init() {}
    /// As they were left the last time: `kept`, the group of each row from the first on.
    init(_ kept: [Int], _ table: FaceTable, photo: (Int) -> Int) {
        let n = FaceMath.size; var place: [Int: Int] = [:]
        for (row, old) in kept.enumerated() {
            let g = place[old] ?? members.count
            if g == members.count { place[old] = g; members.append([]); photos.append([]); sums.append(contentsOf: [Float](repeating: 0, count: n)) }
            let face = table.row(row); of.append(g); members[g].append(row); photos[g].insert(photo(row))
            for j in 0..<n { sums[g * n + j] += face[j] }
        }
    }
    /// Adds the rows of the table that have no group yet, one by one, then joins what grew alike.
    mutating func update(_ table: FaceTable, photo: (Int) -> Int, cancelled: () -> Bool = { false }) {
        let n = FaceMath.size
        for row in of.count..<table.count {
            if cancelled() { return }
            let face = table.row(row), where_ = photo(row)
            var best = -1, most = FaceGroups.limit
            let likeness = products(face)
            for g in members.indices where !members[g].isEmpty {
                let average = likeness[g] / Float(members[g].count)
                if average >= most, !photos[g].contains(where_) { most = average; best = g }
            }
            if best < 0 { best = members.count; members.append([]); photos.append([]); sums.append(contentsOf: [Float](repeating: 0, count: n)) }
            members[best].append(row); photos[best].insert(where_); of.append(best)
            for j in 0..<n { sums[best * n + j] += face[j] }
        }
        join(cancelled)
    }
    /// `face` against the sum of every group.
    private func products(_ face: [Float]) -> [Float] {
        let n = FaceMath.size, g = members.count
        var out = [Float](repeating: 0, count: g)
        guard g > 0 else { return out }
        #if canImport(Accelerate)
        vDSP_mmul(sums, 1, face, 1, &out, 1, vDSP_Length(g), 1, vDSP_Length(n))
        #else
        sums.withUnsafeBytes { a in face.withUnsafeBytes { b in
            for i in 0..<g {
                var sum = SIMD16<Float>.zero, at = 0
                while at < n * 4 { sum += a.loadUnaligned(fromByteOffset: i * n * 4 + at, as: SIMD16<Float>.self) * b.loadUnaligned(fromByteOffset: at, as: SIMD16<Float>.self); at += 64 }
                out[i] = sum.sum()
            }
        } }
        #endif
        return out
    }
    private mutating func join(_ cancelled: () -> Bool) {
        let n = FaceMath.size
        // Each group looks for its closest one; those that choose each other, or anything over the limit,
        // are joined from the most alike down, and the ones that changed look again.
        var restless = members.indices.filter { !members[$0].isEmpty }
        while !restless.isEmpty {
            if cancelled() { return }
            var pairs: [(Float, Int, Int)] = []
            for g in restless where !members[g].isEmpty {
                let likeness = products(Array(sums[g * n..<(g + 1) * n]))
                var best = -1, most = FaceGroups.limit
                for h in members.indices where h != g && !members[h].isEmpty {
                    let average = likeness[h] / Float(members[g].count * members[h].count)
                    if average >= most, !apart(g, h) { most = average; best = h }
                }
                if best >= 0 { pairs.append((most, g, best)) }
            }
            pairs.sort { $0.0 > $1.0 }
            var touched = Set<Int>(), next = Set<Int>()
            for (_, g, h) in pairs {
                if touched.contains(g) || touched.contains(h) { next.insert(touched.contains(g) ? h : g); continue }
                let (to, from) = members[g].count >= members[h].count ? (g, h) : (h, g)
                for row in members[from] { of[row] = to }
                members[to] += members[from]; photos[to].formUnion(photos[from]); members[from] = []; photos[from] = []
                for j in 0..<n { sums[to * n + j] += sums[from * n + j]; sums[from * n + j] = 0 }
                touched.formUnion([g, h]); next.insert(to)
            }
            restless = next.filter { !members[$0].isEmpty }.sorted()
        }
    }
    /// They appear together too often to be the same person (one photo may be a mirror or a collage).
    private func apart(_ g: Int, _ h: Int) -> Bool {
        let (small, large) = photos[g].count <= photos[h].count ? (photos[g], photos[h]) : (photos[h], photos[g])
        var shared = 0
        for p in small where large.contains(p) { shared += 1 }
        return shared >= 1 && Double(shared) > Double(small.count) * 0.1
    }
}

/// How much a face looks like everybody else: some faces (small, blurred, very common) resemble many
/// people, and a fixed limit would take them all. The library itself gives the comparison: one face of
/// each group, so somebody who appears a thousand times counts once.
struct FaceCrowd {
    private let queries: [Float]
    let count: Int
    private let top: Int
    private(set) var mean: [Float] = [], deviation: [Float] = []
    /// What a large library measures. A small one leans on it.
    static let usual: (mean: Float, deviation: Float) = (0.24, 0.045)

    init(_ rows: [Int], of table: FaceTable) {
        count = rows.count; queries = rows.flatMap { table.row($0) }; top = max(1, rows.count / 25)
    }
    /// The closest twenty-fifth part of the crowd to one face or centre: mean and deviation.
    private func closest(_ likeness: UnsafeBufferPointer<Float>) -> (Float, Float) {
        // The smallest of the chosen ones is always at the root, so most of the crowd is one comparison.
        var heap: [Float] = []; heap.reserveCapacity(top)
        for v in likeness where v < 0.93 {      // Over that it is itself, or its double: not «everybody else».
            if heap.count < top {
                heap.append(v); var i = heap.count - 1
                while i > 0, heap[i] < heap[(i - 1) / 2] { heap.swapAt(i, (i - 1) / 2); i = (i - 1) / 2 }
            } else if v > heap[0] {
                heap[0] = v; var i = 0
                while true {
                    var low = i; let l = 2 * i + 1
                    if l < top, heap[l] < heap[low] { low = l }
                    if l + 1 < top, heap[l + 1] < heap[low] { low = l + 1 }
                    if low == i { break }
                    heap.swapAt(i, low); i = low
                }
            }
        }
        let n = Float(heap.count), extra: Float = 12
        guard n > 0 else { return FaceCrowd.usual }
        var m: Float = 0, v: Float = 0
        for x in heap { m += x }; m /= n
        for x in heap { v += (x - m) * (x - m) }
        let k = n / (n + extra)
        return (k * m + (1 - k) * FaceCrowd.usual.mean, max(0.01, k * (v / n).squareRoot() + (1 - k) * FaceCrowd.usual.deviation))
    }
    /// The figures of every row of the table (only the new ones after the first time).
    mutating func measure(_ table: FaceTable) {
        guard mean.count < table.count else { return }
        guard count > 0 else {
            while mean.count < table.count { mean.append(FaceCrowd.usual.mean); deviation.append(FaceCrowd.usual.deviation) }
            return
        }
        var m = mean, d = deviation; let width = count
        table.products(with: queries, only: mean.count..<table.count) { _, height, p in
            for r in 0..<height { let (a, b) = self.closest(UnsafeBufferPointer(start: p + r * width, count: width)); m.append(a); d.append(b) }
        }
        mean = m; deviation = d
    }
    /// The same crowd, for faces that are not in the table.
    func apart(_ others: FaceTable) -> FaceCrowd { var c = self; c.mean = []; c.deviation = []; c.measure(others); return c }
    func figures(_ center: [Float]) -> (Float, Float) {
        guard count > 0 else { return FaceCrowd.usual }
        var one = FaceTable(); one.append(FaceMath.pack(center))
        var out = FaceCrowd.usual
        one.products(with: queries) { _, _, p in out = self.closest(UnsafeBufferPointer(start: p, count: self.count)) }
        return out
    }
}

enum FaceVerdict: Int { case no = 0, unsure = 1, sure = 2 }

/// One person learnt from examples: rows known to be them and rows known not to be.
struct FaceSearch {
    /// Over `sure`, three strangers in ten thousand, and fewer than one after ten answers. Under `limit`, not
    /// them; in between, it asks.
    static var sure: Float = 3.2
    /// A face that is seen clearly and does not look like them is not them. One that is not (from the side,
    /// in the dark, covered) says little: for that one the limit goes down, up to letting in one stranger
    /// in ten. With that, nearly everything that escaped becomes a doubt.
    static var clear: (limit: Float, from: Float) = (0.5, 10.5), blurred: (limit: Float, from: Float) = (-1.6, 7.5)
    static func limit(_ clearness: Float) -> Float {
        let t = max(0, min(1, (clearness - blurred.from) / (clear.from - blurred.from)))
        return blurred.limit + t * (clear.limit - blurred.limit)
    }
    var yes: [Int], no: [Int]
    private(set) var scores: [Float] = [], limits: [Float] = []
    /// What it was told and what it taught itself with, the last time it went over everything.
    private var examples: [Int] = []

    init(yes: [Int], no: [Int]) { self.yes = yes; self.no = no }

    /// `clearness` of each row: how clearly each face is seen (FaceEye.numbers).
    mutating func run(_ table: FaceTable, _ crowd: FaceCrowd, _ clearness: [Float]) {
        limits = clearness.map(FaceSearch.limit)
        guard !yes.isEmpty, crowd.mean.count >= table.count else { scores = [Float](repeating: -99, count: table.count); return }
        let answered = Set(yes + no)
        var found = pass(table, crowd, yes); examples = yes
        // What it is certain of teaches it the rest: other ages, other angles.
        let own = found.indices.filter { found[$0] >= FaceSearch.sure + 1 && !answered.contains($0) }.sorted { found[$0] > found[$1] }.prefix(40)
        if !own.isEmpty { examples = yes + own; found = pass(table, crowd, examples) }
        for i in yes { found[i] = 99 }
        for i in no { found[i] = -99 }
        scores = found
    }
    /// The rows added since: with what it already knows, without going over the rest again.
    mutating func grow(_ table: FaceTable, _ crowd: FaceCrowd, _ clearness: [Float]) {
        let from = scores.count
        guard from < table.count else { return }
        var fresh = FaceTable(); for row in from..<table.count { fresh.append(table, row) }
        scores += judge(fresh, table, crowd); limits += clearness[from..<table.count].map(FaceSearch.limit)
    }
    /// How much faces that are not in the table look like them.
    func judge(_ others: FaceTable, _ table: FaceTable, _ crowd: FaceCrowd) -> [Float] {
        guard !examples.isEmpty, others.count > 0 else { return [Float](repeating: -99, count: others.count) }
        return pass(others, crowd.apart(others), examples, from: table)
    }
    /// Every face of `table` against the examples, that are rows of `source`.
    private func pass(_ table: FaceTable, _ crowd: FaceCrowd, _ examples: [Int], from source: FaceTable? = nil) -> [Float] {
        let source = source ?? table, k = examples.count, few = min(3, k), center = source.center(examples), (m, d) = crowd.figures(center)
        var z = [Float](repeating: 0, count: table.count), closest = z
        table.products(with: examples.flatMap { source.row($0) } + center) { first, height, p in
            for r in 0..<height {
                let line = p + r * (k + 1); var top = SIMD3<Float>(repeating: -2)
                for q in 0..<k {
                    let v = line[q]
                    if v > top[0] { top = SIMD3(v, top[0], top[1]) } else if v > top[1] { top = SIMD3(top[0], v, top[1]) } else if v > top[2] { top[2] = v }
                }
                var sum: Float = 0
                for q in 0..<few { sum += top[q] }
                let s = 0.5 * sum / Float(few) + 0.5 * line[k], i = first + r
                closest[i] = top[0]
                z[i] = 0.5 * ((s - crowd.mean[i]) / crowd.deviation[i] + (s - m) / d)
            }
        }
        guard !no.isEmpty else { return z }
        // A face closer to a «No» than to every «Yes» is held back: this is what tells siblings apart.
        let typical = crowd.deviation.reduce(0, +) / Float(max(1, crowd.deviation.count)), width = no.count
        table.products(with: no.flatMap { source.row($0) }) { first, height, p in
            for r in 0..<height {
                var near: Float = -2
                for q in 0..<width { near = max(near, p[r * width + q]) }
                z[first + r] -= 1.5 * max(0, near - closest[first + r] + 0.05) / typical
            }
        }
        return z
    }
    func verdict(_ row: Int) -> FaceVerdict { scores[row] >= FaceSearch.sure ? .sure : scores[row] >= limits[row] ? .unsure : .no }

    /// The face whose answer teaches the most: with few examples, the most alike that is not a copy of
    /// one; then the one it doubts the most. `skip`: rows that are not worth a question.
    func question(_ table: FaceTable, skip: (Int) -> Bool = { _ in false }) -> Int? {
        let answered = Set(yes + no)
        let free = scores.indices.filter { !answered.contains($0) && !skip($0) }
        if yes.count < 5 {
            var copies = [Bool](repeating: false, count: table.count)
            table.products(with: yes.flatMap { table.row($0) }) { first, height, p in
                for r in 0..<height { for q in 0..<yes.count where p[r * yes.count + q] > 0.93 { copies[first + r] = true } }
            }
            if let best = free.filter({ scores[$0] >= limits[$0] && !copies[$0] }).max(by: { scores[$0] < scores[$1] }) { return best }
        }
        let middle = (FaceSearch.sure + FaceSearch.clear.limit) / 2
        return free.filter { scores[$0] >= limits[$0] && scores[$0] < FaceSearch.sure + 0.7 }.min { abs(scores[$0] - middle) < abs(scores[$1] - middle) }
    }
}
