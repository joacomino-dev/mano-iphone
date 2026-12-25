import Foundation
// The code of the app (FaceMath.swift) over public photos already turned into numbers by `export.py`.
//   swiftc -O ../../../ios/App/App/FaceMath.swift main.swift -o phone && ./phone faces.bin people strangers examples 0,10,20 [sure unsure]
// Without the last two it finds the limits with one half of the people and tries them on the other half.
let a = CommandLine.arguments, data = try Data(contentsOf: URL(fileURLWithPath: a[1]))
let nPeople = Int(a[2])!, nStrangers = Int(a[3])!, K = Int(a[4])!, asks = a[5].split(separator: ",").map { Int($0)! }
struct Seeded: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s &+= 0x9e3779b97f4a7c15; var z = s; z = (z ^ (z >> 30)) &* 0xbf58476d1ce4e5b9; z = (z ^ (z >> 27)) &* 0x94d049bb133111eb; return z ^ (z >> 31) } }
let N = data.withUnsafeBytes { Int($0.load(as: Int32.self)) }
let who = data.withUnsafeBytes { b in (0..<N).map { Int(b.loadUnaligned(fromByteOffset: 4 + 4 * $0, as: Int32.self)) } }
let kind = data.withUnsafeBytes { b in (0..<N).map { Int(b.load(fromByteOffset: 4 + 4 * N + $0, as: UInt8.self)) } }
func packed(_ i: Int) -> [Int8] { let o = 4 + 5 * N + 2048 * i; return data.withUnsafeBytes { b in FaceMath.pack((0..<512).map { b.loadUnaligned(fromByteOffset: o + 4 * $0, as: Float.self) }) } }

struct Library { var table = FaceTable(), person: [Int] = [], kind: [Int] = [], crowd = FaceCrowd([], of: FaceTable()), groups = FaceGroups() }
var byPerson: [Int: [Int]] = [:]; for i in 0..<N { byPerson[who[i], default: []].append(i) }
var g = Seeded(s: 7)
let known = byPerson.filter { $0.value.filter { kind[$0] == 0 }.count >= 10 }.keys.sorted().shuffled(using: &g)
let others = byPerson.keys.filter { !Set(known).contains($0) }.sorted().shuffled(using: &g)
func library(_ people: [Int], _ strangers: [Int]) -> Library {
    var l = Library(), r = Seeded(s: 3), rows: [Int] = []
    for p in people { rows += byPerson[p]!.shuffled(using: &r).prefix(60) }
    for p in strangers { rows += byPerson[p]! }
    for i in rows.shuffled(using: &r) { l.table.append(packed(i)); l.person.append(who[i]); l.kind.append(kind[i]) }
    let t = Date(); l.groups.update(l.table, photo: { $0 }); let t2 = Date()
    let live = l.groups.members.filter { !$0.isEmpty }
    l.crowd = FaceCrowd(Array(live.sorted { $0.count > $1.count }.prefix(2500)).map { $0[0] }, of: l.table); l.crowd.measure(l.table)
    var mixed = 0, parts: [Int: Int] = [:], main: [Int: Int] = [:], total: [Int: Int] = [:]
    for m in live { var c: [Int: Int] = [:]; for x in m { c[l.person[x], default: 0] += 1 }; if m.count >= 3, c.count > 1, c.values.max()! < m.count - m.count / 20 { mixed += 1 }
        for (p, n) in c { if n >= 3 { parts[p, default: 0] += 1 }; main[p] = max(main[p] ?? 0, n); total[p, default: 0] += n } }
    let ps = people.filter { total[$0] ?? 0 > 0 }, big = live.filter { $0.count >= 5 }
    var foreign = 0, dirty = 0; for m in big { var c: [Int: Int] = [:]; for x in m { c[l.person[x], default: 0] += 1 }; let f = m.count - c.values.max()!; foreign += f; if f > 0 { dirty += 1 } }
    print("groups of 5+: \(big.count), with somebody else inside: \(dirty) (\(foreign) faces of \(big.reduce(0) { $0 + $1.count }))")
    print(String(format: "library: %d faces, %d groups (%.1f s), crowd %.1f s | groups of 3+ mixed: %d | groups per person %.2f, main one holds %.1f %%", l.table.count, live.count, t2.timeIntervalSince(t), Date().timeIntervalSince(t2), mixed, ps.map { Double(parts[$0] ?? 0) }.reduce(0, +) / Double(ps.count), 100 * ps.map { Double(main[$0]!) / Double(total[$0]!) }.reduce(0, +) / Double(ps.count)))
    print(String(format: "crowd figures: mean %.3f deviation %.4f", l.crowd.mean.reduce(0, +) / Float(l.table.count), l.crowd.deviation.reduce(0, +) / Float(l.table.count)))
    return l
}
struct Life { var z: [[Float]] = [], person = 0, first: Set<Int> = [], asked: [Int] = [], tail: [Set<Int>] = [] }
func life(_ l: Library, _ person: Int, _ seed: Int, _ asks: [Int]) -> Life {
    var r = Seeded(s: UInt64(1000 * seed + person)); let own = l.person.indices.filter { l.person[$0] == person && l.kind[$0] == 0 }.shuffled(using: &r)
    var s = FaceSearch(yes: Array(own.prefix(K)), no: []), out = Life(); out.person = person; out.first = Set(s.yes); var n = 0
    s.run(l.table, l.crowd)
    for goal in asks {
        while n < goal, let q = s.question(l.table) { if l.person[q] == person { s.yes.append(q) } else { s.no.append(q) }; n += 1; s.run(l.table, l.crowd) }
        out.z.append(s.scores); out.asked.append(n)
    }
    return out
}
func lives(_ l: Library, _ people: [Int], _ asks: [Int]) -> [Life] {
    var out = [Life?](repeating: nil, count: people.count); let lock = NSLock()
    DispatchQueue.concurrentPerform(iterations: people.count) { i in let x = life(l, people[i], 0, asks); lock.lock(); out[i] = x; lock.unlock() }
    return out.map { $0! }
}
// The copies of an example say nothing.
func fair(_ l: Library, _ x: Life) -> [Bool] { var ok = [Bool](repeating: true, count: l.table.count); let f = Array(x.first); l.table.products(with: f.flatMap { l.table.row($0) }) { a, h, p in for r in 0..<h { for q in 0..<f.count where p[r * f.count + q] > 0.93 { ok[a + r] = false } } }; return ok }
let half = min(nPeople, known.count / 2), tune = Array(known.prefix(half)), test = Array(known.dropFirst(half).prefix(nPeople))
if a.count > 7 { FaceSearch.sure = Float(a[6])!; FaceSearch.unsure = Float(a[7])! } else {
    let l = library(tune, Array(others.prefix(nStrangers))); FaceSearch.sure = 1e6; FaceSearch.unsure = 1e6
    var z: [Float] = []; for x in lives(l, tune, [0]) { for i in l.person.indices where l.person[i] != x.person { z.append(x.z[0][i]) } }
    z.sort(by: >); print("limits: 1/10000 = \(z[z.count / 10000]), 1/1000 = \(z[z.count / 1000]), 3/1000 = \(z[z.count * 3 / 1000]), 1/100 = \(z[z.count / 100])")
    FaceSearch.sure = z[z.count / 10000]; FaceSearch.unsure = z[z.count / 100]
}
let l = library(test, Array(others.suffix(nStrangers))), xs = lives(l, test, asks)
print("\(test.count) people, \(K) examples, sure \(FaceSearch.sure), unsure \(FaceSearch.unsure) | missed %: front profile age ALL | strangers covered /1000 | of them called sure /1000 | doubts | questions")
for (i, _) in asks.enumerated() {
    var miss = [0, 0, 0], all = [0, 0, 0], fa = 0, faSure = 0, nn = 0, doubt = 0
    for x in xs { let ok = fair(l, x); for j in l.person.indices { let z = x.z[i][j]
        if l.person[j] == x.person { if ok[j] { all[l.kind[j]] += 1; if z < FaceSearch.unsure { miss[l.kind[j]] += 1 } } } else { nn += 1; if z >= FaceSearch.unsure { fa += 1 }; if z >= FaceSearch.sure { faSure += 1 } }
        if z >= FaceSearch.unsure && z < FaceSearch.sure { doubt += 1 } } }
    let pc = (0..<3).map { all[$0] > 0 ? 100 * Double(miss[$0]) / Double(all[$0]) : 0 }
    print(String(format: "%3d asked: %5.2f %5.2f %5.2f %5.2f | %6.2f | %6.3f | %5.1f | %.1f", asks[i], pc[0], pc[1], pc[2], 100 * Double(miss.reduce(0, +)) / Double(all.reduce(0, +)), 1000 * Double(fa) / Double(nn), 1000 * Double(faSure) / Double(nn), Double(doubt) / Double(xs.count), Double(xs.map { $0.asked[i] }.reduce(0, +)) / Double(xs.count)))
}
