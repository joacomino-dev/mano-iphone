import Foundation
// «Personas» without photos: people made of random numbers. macOS: swiftc FaceMath FaceStore FaceBook main.
func check(_ value: Bool, _ message: String) { if !value { fatalError(message) } }
struct Seeded: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s &+= 0x9e3779b97f4a7c15; var z = s; z = (z ^ (z >> 30)) &* 0xbf58476d1ce4e5b9; z = (z ^ (z >> 27)) &* 0x94d049bb133111eb; return z ^ (z >> 31) } }
var dice = Seeded(s: 42)
func normal() -> Float { let u = Double.random(in: 1e-9..<1, using: &dice), v = Double.random(in: 0..<1, using: &dice); return Float((-2 * log(u)).squareRoot() * cos(2 * .pi * v)) }
func noise() -> [Float] { FaceMath.unit((0..<FaceMath.size).map { _ in normal() })! }
let everyone = noise()   // Real faces share something: strangers are not at right angles.
func somebody(like other: [Float]? = nil) -> [Float] { let n = noise(); let base = other ?? everyone; let k: Float = other == nil ? 0.3 : 0.7; return FaceMath.unit(zip(n, base).map { $0 + k * $1 })! }
func photo(of person: [Float], _ blur: Float = 0.8) -> [Float] { let n = noise(); return FaceMath.unit(zip(person, n).map { $0 + blur * $1 })! }
func product(_ a: [Float], _ b: [Float]) -> Float { zip(a, b).reduce(0) { $0 + $1.0 * $1.1 } }

// Alignment: a turned, scaled and moved template comes back to its place.
let turn = 0.4, size = 3.2
let moved = FaceMath.template.map { SIMD2(size * (cos(turn) * $0.x - sin(turn) * $0.y) + 400, size * (sin(turn) * $0.x + cos(turn) * $0.y) - 30) }
let back = FaceMath.align(FacePoints(moved)!)!
for (p, t) in zip(moved, FaceMath.template) { let q = back.apply(p); check(abs(q.x - t.x) < 1e-9 && abs(q.y - t.y) < 1e-9, "aligned") }
check(abs(back.scale - 1 / size) < 1e-9, "scale")
check(FaceMath.align(FacePoints([SIMD2](repeating: SIMD2(5, 5), count: 5))!) == nil, "five equal points are not a face")
check(FacePoints([SIMD2(.nan, 0), .zero, .zero, .zero, .zero]) == nil, "nor is a number that is not one")

// One byte per number is enough.
let a = noise(), b = photo(of: a); var two = FaceTable(); two.append(FaceMath.pack(a)); two.append(FaceMath.pack(b))
check(abs(product(two.row(0), two.row(1)) - product(a, b)) < 0.002, "packed")
check(abs(two.products(with: b)[0] - product(a, b)) < 0.002, "products")

// A library: three people, two of them alike, and strangers.
let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
let ana = somebody(), eva = somebody(like: ana), leo = somebody()
var book = try FaceBook(support: root)
func face(_ asset: String, _ print: [Float], x: Double = 0.4, pixels: Double = 120, clear: Double = 12) -> StoredFace {
    StoredFace(asset: asset, box: [x, 0.3, 0.2, 0.25], points: [Double](repeating: 0.5, count: 10), pixels: pixels, quality: 0.5, clear: clear, print: FaceMath.pack(print)) }
var who: [String: String] = [:]
func shoot(_ name: String, _ person: [Float], _ count: Int) throws { for i in 0..<count { let id = "\(name)-\(i)"; who[id] = name; try book.save(id, stamp: 1, found: [face(id, photo(of: person))]) } }
try shoot("ana", ana, 30); try shoot("leo", leo, 20); try shoot("eva", eva, 12)
for i in 0..<300 { let id = "x-\(i)"; who[id] = "x"; try book.save(id, stamp: 1, found: [face(id, somebody())]) }
try book.save("none", stamp: 1, found: [])
let small = StoredFace(asset: "tiny", box: [0.1, 0.1, 0.01, 0.01], points: [], pixels: 12, quality: 0, print: [])
try book.save("tiny", stamp: 1, found: [small])
check(book.seen.count == 364 && book.faces == 362, "looked at \(book.seen.count), faces \(book.faces)")

let ideas = try book.suggestions()
check(ideas.count == 3, "three people proposed, not \(ideas.count)")
func name(_ face: Int64) -> String { who[book.spot(face)!.asset]! }
check(ideas.map { name($0.face) } == ["ana", "leo", "eva"], "the most photographed first")
for idea in ideas { check(Set(idea.faces.map(name)).count == 1 && idea.faces.count >= 5 && Set(idea.faces).count == idea.faces.count, "one person in each") }
check(Set(try book.around(ideas[1].face).map(name)) == ["leo"], "the others of a face touched in a photo")

let id = try book.learn(name: "Ana", contact: nil, yes: ideas[0].faces, no: [])
var ana1 = try book.results()[0]
check(ana1.person.name == "Ana" && ana1.cover != nil, "learnt")
check(ana1.sure.filter { who[$0] == "ana" }.count >= 28, "found: \(ana1.sure.count)")
check(!ana1.sure.contains { who[$0] == "x" || who[$0] == "leo" }, "no stranger is called sure")
check(try book.suggestions().allSatisfy { name($0.face) != "ana" }, "who is known is not proposed again")

// The questions, answered with the truth.
var asked = 0
while asked < 20, let q = try book.question(id) { check(who[q.asset] != nil && q.box.count == 4, "a question about a face"); asked += 1; try book.answer(id, [q.face], yes: who[q.asset] == "ana") }
ana1 = try book.results()[0]
check(ana1.sure.allSatisfy { who[$0] == "ana" }, "after answering, only her")
let evaId = try book.learn(name: "Eva", contact: "contact-1", yes: ideas[2].faces, no: [])
let both = try book.results()
check(Set(both[0].sure).isDisjoint(with: both[1].sure), "sisters are not the same person")
check(both[1].sure.filter { who[$0] == "eva" }.count >= 10, "and the second is found too: \(both[1].sure.count)")

// Two faces in one photo, each with its own.
try book.save("both", stamp: 1, found: [face("both", photo(of: ana), x: 0.1), face("both", photo(of: leo), x: 0.6)])
let here = try book.here("both")
check(here.count == 2 && here[0].person == id && here[1].person == nil && here[1].known, "who is in this photo")
check(try book.here("tiny").first?.known == false, "too small to say")

// The same moment: a face nobody could tell, while she was certainly there, is a doubt, and is not asked about.
let party = 1_700_000_000.0
try book.save("party", stamp: 1, taken: party, found: [face("party", photo(of: ana))])
for (name, minutes, clear) in [("behind", 20.0, 6.0), ("later", 300, 6), ("stranger", 20, 12)] { try book.save(name, stamp: 1, taken: party + minutes * 60, found: [face(name, noise(), clear: clear)]) }
try book.save("beside", stamp: 1, taken: party + 60, found: [face("beside", photo(of: ana), x: 0.1), face("beside", noise(), x: 0.6, clear: 6)])
let left0 = try book.question(id)?.left ?? 0, moment = try book.results()[0]
check(moment.sure.contains("party") && moment.unsure.contains("behind") && !moment.sure.contains("behind"), "from behind, at the same party")
check(!moment.unsure.contains("later") && !moment.unsure.contains("stranger") && !moment.unsure.contains("beside"), "not hours later, nor somebody seen clearly, nor beside her")
check(moment.questions == left0, "nor is it a question"); let behind = try book.here("behind")[0]
check(behind.person == id && !behind.sure && behind.known, "a doubt in its photo"); try book.answer(id, [behind.face], yes: false)
check(try !book.results()[0].unsure.contains("behind"), "a no is a no")

// Closed and opened again: the same.
let before = try book.results().map { Set($0.sure) }; book = try FaceBook(support: root)
check(try book.results().map { Set($0.sure) } == before && book.people.map(\.name) == ["Ana", "Eva"] && book.people[1].contact == "contact-1", "kept on disk")

// Covered: the certain ones, the doubts, and whoever was too small to tell at the same party; nobody else.
func covered(_ asset: String) throws -> [FaceCover] { try book.covers(asset) }
check(try book.covered().isEmpty && !book.veils, "nobody is covered until it is asked for")
let heart = FaceVeil(.heart); try book.veil(id, heart); check(book.veils && book.people[0].veil == "heart" && book.people[1].veil == nil, "one style for each person")
func matches() throws -> Bool { let all = try book.covered(); return try book.seen.keys.allSatisfy { try covered($0) == all[$0] ?? [] } }
var hidden = try book.covered(); let known = try book.results()[0]
check(Set(known.sure + known.unsure).isSubset(of: hidden.keys) && !known.sure.isEmpty, "everywhere she is, doubts included")
check(Set(hidden.keys).isSubset(of: known.sure + known.unsure) && hidden["both"]?.count == 1 && hidden["both"]?.first?.box[0] == Double(Float(0.1)), "and only her: \(hidden.count)"); check(try matches(), "one by one, the same")
func dot(_ asset: String, _ pixels: Double = 14) -> StoredFace { StoredFace(asset: asset, box: [0.7, 0.1, 0.01, 0.01], points: [], pixels: pixels, quality: 0, print: []) }
try book.save("dot", stamp: 1, taken: party + 600, found: [dot("dot")]); try book.save("far-dot", stamp: 1, taken: party + 86_400, found: [dot("far-dot")])
try book.save("with-dot", stamp: 1, taken: party + 700, found: [face("with-dot", photo(of: ana), x: 0.1), dot("with-dot")])
check(try covered("dot").count == 1 && covered("far-dot").isEmpty && covered("with-dot").map { $0.box[0] } == [Double(Float(0.1))], "a tiny face while she was there, unless she is already in the photo")
// Just looked at: it is known at once, without going over everything again.
try book.save("new", stamp: 1, found: [face("new", photo(of: ana))]); check(try covered("new").count == 1 && matches(), "a photo that has just arrived")
let tiny = try book.here("dot")[0]; check(tiny.covered && !tiny.known, "it says so"); try book.answer(id, [tiny.face], yes: false); check(try covered("dot").isEmpty, "«it is not her» also for a tiny one")
try book.point(id, "none", [0.2, 0.2, 0.1, 0.1], pixels: 80); check(try covered("none").count == 1 && book.here("none").first?.person == id, "a face somebody pointed at")
try book.save("none", stamp: 3, found: []); check(try covered("none").count == 1, "and it stays when the photo is looked at again")
// Videos: by their frames.
check(try book.hides("clip", stamp: 1) == nil, "not watched yet")
try book.watched("clip", stamp: 1, [face("clip", somebody()), face("clip", photo(of: ana))]); try book.watched("other", stamp: 1, [face("other", somebody()), face("other", photo(of: leo))]); try book.watched("empty", stamp: 1, [])
check(try book.hides("clip", stamp: 1) == true && book.hides("other", stamp: 1) == false && book.hides("empty", stamp: 1) == false && book.hides("clip", stamp: 2) == nil, "who comes out in a video")
check(try book.hides("any", in: [face("any", photo(of: ana))]) && !book.hides("any", in: [face("any", photo(of: leo))]) && !book.hides("any", in: []), "while it is being watched")
// What it was, for the next time it opens; and closed and opened, the same.
try book.keep(["dot": "x", "new": "y"]); try book.keep(["dot": ""]); hidden = try book.covered(); book = try FaceBook(support: root)
check(try book.covered() == hidden && matches(), "kept on disk"); check(try FaceStore(support: root).veiled() == ["new": "y"], "the summary too")
try book.veil(evaId, FaceVeil(.pixels, head: true)); check(Set(try book.covered().values.joined().map { $0.veil.text }) == ["heart", "pixels head"], "each with their own")
try book.veil(id, nil); try book.veil(evaId, nil); check(try book.covered().isEmpty, "and uncovered"); try book.veil(id, heart)

// Edited: the same face keeps its answers. Gone: it is not counted.
let example = book.people[0].cover!, where_ = book.spot(example)!.asset
try book.save(where_, stamp: 2, found: [face(where_, photo(of: ana), x: 0.41)])
check(book.seen[where_]?.stamp == 2, "looked at again"); check(try book.results()[0].sure.contains(where_) && book.spot(example)?.asset == where_, "same face, same answer")
let gone = try book.results()[0].sure.filter { $0 != where_ }.sorted()[0]; try book.drop([gone])
check(try !book.results()[0].sure.contains(gone) && book.seen[gone] == nil, "a deleted photo is not counted")
try book.rename(id, name: "Anita", contact: nil); check(book.people[0].name == "Anita", "renamed")

// An idea turned down does not come back.
let last = try book.suggestions()[0]; try book.ignore(last.face); check(try !book.suggestions().contains { $0.face == last.face }, "ignored")

// Forgotten: neither the name nor the numbers are left in the file.
try book.forget(id)
let left = try book.results(); check(left.count == 1 && left[0].person.id == evaId, "only Eva remains")
check(try book.suggestions(atLeast: 3).allSatisfy { name($0.face) != "ana" }, "and she is not proposed again")
check(try book.covered().isEmpty && book.hides("clip", stamp: 1) == false && FaceStore(support: root).clip("clip", stamp: 1) == nil, "nor is anybody covered, nor are there numbers of videos")
let raw = try Data(contentsOf: FaceStore.folder(support: root).appendingPathComponent("faces.db"))
check(raw.range(of: Data("Anita".utf8)) == nil && raw.range(of: Data("Eva".utf8)) != nil, "her name is gone from the disk")
try FaceStore.erase(support: root); check(!FileManager.default.fileExists(atPath: FaceStore.folder(support: root).path), "all erased")
try? FileManager.default.removeItem(at: root)
print("FACES_OK: alignment, groups, questions, answers, covers, storage and forgetting (\(asked) questions)")
