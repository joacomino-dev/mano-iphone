import Foundation

/// Everything «Personas» knows, in memory and on disk, and what it can answer: who appears where, whom
/// to propose, which face to ask about. No photos and no iOS here, so it is tested as it is
/// (tests/swift-faces). Not thread safe: one queue owns it (FacesPlugin).
final class FaceBook {
    struct Question { var face: Int64; var asset: String; var box: [Double]; var left: Int }
    struct Suggestion { var face: Int64; var faces: [Int64]; var photos: Int }
    struct Result { var person: StoredPerson; var cover: Int64?; var sure: [String]; var unsure: [String]; var questions: Int }
    struct Here { var face: Int64; var box: [Double]; var person: String?; var sure: Bool; var known: Bool }
    /// Width in pixels from which it is worth showing to somebody: one they can recognise too.
    static let readable = 40.0
    /// A face seen worse than this may be anybody's: if the person was there at that moment, it is asked of
    /// the moment, not of the face.
    static let blurred: Float = 9, moment = 90.0 * 60
    private struct Owner { var person: Int; var verdict: FaceVerdict }
    private struct Row { var id: Int64; var photo: Int; var box: [Double]; var pixels: Double; var quality: Double; var clear: Float }

    private let store: FaceStore
    private var table = FaceTable(), rows: [Row] = [], place: [Int64: Int] = [:]
    private var photos: [String] = [], photoOf: [String: Int] = [:], rowsOf: [Int: [Int]] = [:]
    private var groups = FaceGroups(), grouped = 0
    private var crowd = FaceCrowd([], of: FaceTable()), crowdFor = 0
    private var ignored: Set<Int64> = []
    private(set) var people: [StoredPerson] = []
    private var answers: [String: [Int64: Bool]] = [:]
    private var searches: [String: FaceSearch] = [:]
    /// Photos looked at, with the date of their last change then and when they were made.
    private(set) var seen: [String: (stamp: Double, small: Bool, taken: Double?)] = [:]
    private var stale = true

    init(support: URL) throws { store = try FaceStore(support: support); seen = try store.seen(); try reload() }

    /// From the disk again: after an edited photo, one that is gone or somebody forgotten.
    private func reload() throws {
        table = FaceTable(); rows = []; place = [:]; photos = []; photoOf = [:]; rowsOf = [:]; searches = [:]
        var kept: [Int] = [], whole = true
        for face in try store.faces() where face.print.count == FaceMath.size {
            add(face); if let g = face.group, whole { kept.append(g) } else { whole = false }
        }
        groups = FaceGroups(kept, table, photo: { self.rows[$0].photo }); grouped = kept.count
        crowd = FaceCrowd([], of: table); crowdFor = 0; stale = false
        people = try store.people(); answers = try store.answers(); ignored = try store.ignored()
    }
    private func add(_ face: StoredFace) {
        let photo = photoOf[face.asset] ?? photos.count
        if photo == photos.count { photos.append(face.asset); photoOf[face.asset] = photo }
        rowsOf[photo, default: []].append(rows.count); place[face.id] = rows.count
        rows.append(Row(id: face.id, photo: photo, box: face.box, pixels: face.pixels, quality: face.quality, clear: Float(face.clear))); table.append(face.print)
    }
    private func fresh() throws { if stale { try reload() } }

    // MARK: Looking

    /// What was found in one photo. Faces that are too small are kept without numbers.
    func save(_ asset: String, stamp: Double, small: Bool, taken: Double? = nil, found: [StoredFace]) throws {
        let again = seen[asset] != nil
        let saved = try store.save(asset, stamp: stamp, small: small, taken: taken, found: found)
        seen[asset] = (stamp, small, taken)
        if again || stale { stale = true; return }
        for face in saved where face.print.count == FaceMath.size { add(face) }
        searches = [:]
    }
    /// Photos no longer in the library.
    func drop(_ assets: [String]) throws {
        guard !assets.isEmpty else { return }
        try store.drop(assets); for a in assets { seen[a] = nil }; stale = true
    }
    /// Puts the new faces with the ones they look like. Called now and then while looking.
    func settle(cancelled: () -> Bool = { false }) throws {
        try fresh()
        guard groups.of.count < table.count || grouped < table.count else { return }
        let before = groups.of
        groups.update(table, photo: { self.rows[$0].photo }, cancelled: cancelled)
        var changed: [(Int64, Int)] = []
        for row in groups.of.indices where row >= before.count || before[row] != groups.of[row] { changed.append((rows[row].id, groups.of[row])) }
        try store.group(changed); grouped = groups.of.count
    }
    private func compare() throws {
        try settle()
        // One face for each group, the largest first; done again when the library has grown by a quarter.
        if crowd.count == 0 || table.count > crowdFor + crowdFor / 4 {
            let chosen = groups.members.filter { !$0.isEmpty }.sorted { ($0.count, $1[0]) > ($1.count, $0[0]) }.prefix(2500).map { $0[0] }
            crowd = FaceCrowd(Array(chosen), of: table); crowdFor = table.count; searches = [:]
        }
        crowd.measure(table)
    }

    // MARK: People

    private func search(_ person: String) throws -> FaceSearch {
        if let done = searches[person], done.scores.count == table.count { return done }
        try compare()
        var yes: [Int] = [], no: [Int] = []
        for (face, answer) in answers[person] ?? [:] { if let row = place[face] { if answer { yes.append(row) } else { no.append(row) } } }
        // A yes for somebody else is a no here: this is what separates brothers and sisters.
        for (other, list) in answers where other != person { for (face, answer) in list where answer { if let row = place[face], !yes.contains(row) { no.append(row) } } }
        var search = FaceSearch(yes: yes.sorted(), no: Array(Set(no)).sorted())
        search.run(table, crowd, rows.map { $0.clear }); searches[person] = search
        return search
    }
    /// Whose each face is: the person it resembles most, when more than one could be; and for the faces
    /// nobody could tell (from behind, blurred, covered), whoever was there at that moment, as a doubt.
    private func owners() throws -> [Owner?] {
        let found = try people.map { try search($0.id) }
        var owner: [Owner?] = rows.indices.map { row in
            var best: (Int, Float)?
            for (p, s) in found.enumerated() where s.verdict(row) != .no && s.scores[row] > (best?.1 ?? -.infinity) { best = (p, s.scores[row]) }
            return best.map { Owner(person: $0.0, verdict: found[$0.0].verdict(row)) }
        }
        var there: [(at: Double, person: Int)] = []     // Who is in each moment, for certain.
        for (photo, all) in rowsOf {
            let sure = Set(all.compactMap { owner[$0]?.verdict == .sure ? owner[$0]!.person : nil })
            guard !sure.isEmpty else { continue }
            if let at = seen[photos[photo]]?.taken { there += sure.map { (at, $0) } }
            // Nobody is twice in the same photo: beside the certain one, a doubtful one is somebody else.
            for row in all { if let o = owner[row], o.verdict == .unsure, sure.contains(o.person) { owner[row] = nil } }
        }
        there.sort { ($0.at, $0.person) < ($1.at, $1.person) }
        for row in rows.indices where owner[row] == nil && rows[row].clear < FaceBook.blurred {
            guard let at = seen[photos[rows[row].photo]]?.taken else { continue }
            let here = Set((rowsOf[rows[row].photo] ?? []).compactMap { owner[$0]?.person })
            var low = 0, high = there.count; while low < high { let m = (low + high) / 2; if there[m].at < at - FaceBook.moment { low = m + 1 } else { high = m } }
            var best: (Double, Int)?
            while low < there.count, there[low].at <= at + FaceBook.moment {
                let (when, p) = there[low], far = abs(when - at); low += 1
                // Not who was already said not to be, nor who is elsewhere in this photo.
                if far < best?.0 ?? .infinity, !here.contains(p), answers[people[p].id]?[rows[row].id] != false { best = (far, p) }
            }
            if let best { owner[row] = Owner(person: best.1, verdict: .unsure) }
        }
        return owner
    }
    /// Not worth a question: it cannot be told by eye, or that person already appears in the photo.
    private func quiet(_ person: Int, _ owner: [Owner?]) -> (Int) -> Bool {
        { row in
            guard self.rows[row].pixels >= FaceBook.readable, self.seen[self.photos[self.rows[row].photo]] != nil else { return true }
            if let o = owner[row], o.person != person { return true }
            return (self.rowsOf[self.rows[row].photo] ?? []).contains { $0 != row && owner[$0].map { $0.person == person && $0.verdict == .sure } == true }
        }
    }
    func results() throws -> [Result] {
        try fresh(); let owner = try owners()
        return try people.enumerated().map { index, person in
            var sure = Set<Int>(), unsure = Set<Int>()
            for row in rows.indices { if let o = owner[row], o.person == index { if o.verdict == .sure { sure.insert(rows[row].photo) } else { unsure.insert(rows[row].photo) } } }
            unsure.subtract(sure)
            let here = { (p: Int) in self.seen[self.photos[p]] != nil }
            return Result(person: person, cover: try cover(person), sure: sure.filter(here).map { photos[$0] }, unsure: unsure.filter(here).map { photos[$0] }, questions: try doubts(index, owner))
        }
    }
    private func doubts(_ index: Int, _ owner: [Owner?]) throws -> Int {
        let s = try search(people[index].id), skip = quiet(index, owner), answered = Set(s.yes + s.no)
        return rows.indices.filter { s.verdict($0) == .unsure && !answered.contains($0) && !skip($0) }.count
    }
    private func cover(_ person: StoredPerson) throws -> Int64? {
        let shown = { (id: Int64) in self.place[id].map { self.seen[self.photos[self.rows[$0].photo]] != nil } ?? false }
        if let c = person.cover, shown(c) { return c }
        return (answers[person.id] ?? [:]).filter { $0.value && shown($0.key) }.keys.max { rank(place[$0]!) < rank(place[$1]!) }
    }
    private func rank(_ row: Int) -> Double { rows[row].quality + min(1, rows[row].pixels / 200) }

    @discardableResult func learn(name: String, contact: String?, yes: [Int64], no: [Int64]) throws -> String {
        try fresh()
        let yes = yes.filter { place[$0] != nil }
        guard !yes.isEmpty else { throw FaceStore.Problem(code: -1) }
        let person = StoredPerson(id: UUID().uuidString, name: name, contact: contact, cover: yes.max { rank(place[$0]!) < rank(place[$1]!) }, made: Date().timeIntervalSince1970)
        try store.save(person); try store.answer(person.id, yes, yes: true); try store.answer(person.id, no.filter { place[$0] != nil && !yes.contains($0) }, yes: false)
        try refresh(); return person.id
    }
    func rename(_ id: String, name: String, contact: String?) throws {
        guard var person = people.first(where: { $0.id == id }) else { return }
        person.name = name; person.contact = contact; try store.save(person); people = try store.people()
    }
    func answer(_ person: String, _ faces: [Int64], yes: Bool?) throws { try store.answer(person, faces.filter { place[$0] != nil }, yes: yes); try refresh() }
    private func refresh() throws { people = try store.people(); answers = try store.answers(); searches = [:] }
    /// The person, the answers and the numbers of their faces.
    func forget(_ id: String) throws {
        try fresh(); let owner = try owners()
        guard let index = people.firstIndex(where: { $0.id == id }) else { return }
        let theirs = rows.indices.filter { owner[$0]?.person == index && owner[$0]?.verdict == .sure }.map { rows[$0].id }
        try store.forget(id, faces: theirs); try reload()
    }
    func question(_ id: String) throws -> Question? {
        try fresh(); let owner = try owners()
        guard let index = people.firstIndex(where: { $0.id == id }) else { return nil }
        guard let row = try search(id).question(table, skip: quiet(index, owner)) else { return nil }
        return Question(face: rows[row].id, asset: photos[rows[row].photo], box: rows[row].box, left: try doubts(index, owner))
    }

    // MARK: Who could it be

    /// Groups big enough to be somebody, that are nobody yet.
    func suggestions(limit: Int = 12, atLeast: Int = 4) throws -> [Suggestion] {
        try fresh(); try settle(); let owner = try owners(); var out: [Suggestion] = []
        for members in groups.members where members.count >= atLeast {
            let count = Set(members.map { rows[$0].photo }).count
            guard count >= atLeast, !members.contains(where: { ignored.contains(rows[$0].id) }) else { continue }
            guard members.filter({ owner[$0] != nil }).count * 3 < members.count else { continue }
            let faces = samples(members)
            if let first = faces.first { out.append(Suggestion(face: first, faces: faces, photos: count)) }
        }
        return Array(out.sorted { ($0.photos, $1.face) > ($1.photos, $0.face) }.prefix(limit))
    }
    /// The faces of the group one belongs to, that one first: from a face touched in a photo.
    func around(_ face: Int64) throws -> [Int64] {
        try fresh(); try settle()
        guard let row = place[face], row < groups.of.count else { return [] }
        return [face] + samples(groups.members[groups.of[row]].filter { $0 != row }, 8)
    }
    /// Good ones and different from each other: the best, then each time the least like those chosen.
    private func samples(_ members: [Int], _ count: Int = 9) -> [Int64] {
        let shown = members.filter { rows[$0].pixels >= FaceBook.readable && seen[photos[rows[$0].photo]] != nil }.sorted { rank($0) > rank($1) }
        var pool = Array(shown.prefix(max(count, min(120, shown.count * 2 / 3 + 1)))), chosen: [Int] = []
        guard !pool.isEmpty else { return [] }
        chosen.append(pool.removeFirst())
        var nearest = [Float](repeating: -1, count: pool.count)
        while chosen.count < count, !pool.isEmpty {
            let last = table.row(chosen.last!)
            for (i, row) in pool.enumerated() { let r = table.row(row); var s: Float = 0; for j in r.indices { s += r[j] * last[j] }; nearest[i] = max(nearest[i], s) }
            let i = nearest.indices.min { nearest[$0] < nearest[$1] }!
            if nearest[i] < 0.93 { chosen.append(pool[i]) }   // A copy of one already there adds nothing.
            pool.remove(at: i); nearest.remove(at: i)
        }
        return chosen.map { rows[$0].id }
    }
    func ignore(_ face: Int64) throws { try store.ignore(face); ignored.insert(face) }

    /// The faces of one photo, and whose they are.
    func here(_ asset: String) throws -> [Here] {
        try fresh(); let owner = try owners()
        return try store.faces(of: asset).map { face in
            guard let row = place[face.id] else { return Here(face: face.id, box: face.box, person: nil, sure: false, known: false) }
            return Here(face: face.id, box: face.box, person: owner[row].map { people[$0.person].id }, sure: owner[row]?.verdict == .sure, known: true)
        }
    }
    func spot(_ face: Int64) -> (asset: String, box: [Double])? { place[face].map { (photos[rows[$0].photo], rows[$0].box) } }
    var faces: Int { rows.count }
}
