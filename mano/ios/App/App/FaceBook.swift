import Foundation

/// Everything «Personas» knows, in memory and on disk, and what it can answer: who appears where, whom
/// to propose, which face to ask about, which ones to cover. No photos and no iOS here, so it is tested as it is
/// (tests/swift-faces). Not thread safe: one queue owns it (FaceGuard).
final class FaceBook {
    struct Question { var face: Int64; var asset: String; var box: [Double]; var left: Int }
    struct Suggestion { var face: Int64; var faces: [Int64]; var photos: Int }
    struct Result { var person: StoredPerson; var cover: Int64?; var sure: [String]; var unsure: [String]; var questions: Int }
    /// `covered`: somebody asked for this face not to be seen.
    struct Here { var face: Int64; var box: [Double]; var person: String?; var sure: Bool; var known: Bool; var covered: Bool }
    /// Width in pixels from which it is worth showing to somebody: one they can recognise too.
    static let readable = 40.0
    /// A face seen worse than this may be anybody's: if the person was there at that moment, it is asked of
    /// the moment, not of the face.
    static let blurred: Float = 9, moment = 90.0 * 60
    private struct Owner { var person: Int; var verdict: FaceVerdict }
    private struct Row { var id: Int64; var photo: Int; var box: [Double]; var points: [Double]; var pixels: Double; var quality: Double; var clear: Float }

    private let store: FaceStore
    private var table = FaceTable(), rows: [Row] = [], place: [Int64: Int] = [:]
    private var photos: [String] = [], photoOf: [String: Int] = [:], rowsOf: [Int: [Int]] = [:]
    private var groups = FaceGroups(), grouped = 0
    private var crowd = FaceCrowd([], of: FaceTable()), crowdFor = 0
    private var ignored: Set<Int64> = []
    private(set) var people: [StoredPerson] = []
    private var answers: [String: [Int64: Bool]] = [:]
    private var searches: [String: FaceSearch] = [:]
    /// Faces without numbers, too small or only pointed at: photo -> them, and where each one is.
    private var bare: [String: [StoredFace]] = [:], bareIn: [Int64: String] = [:]
    /// Who is in each moment, for certain, by date; as of the last time everything was gone over.
    private var moments: [(at: Double, person: Int)]?
    private(set) var seen: [String: SeenPhoto] = [:]
    private var stale = true

    convenience init(support: URL) throws { try self.init(store: FaceStore(support: support)) }
    init(store: FaceStore) throws { self.store = store; seen = try store.seen(); try reload() }

    /// From the disk again: after an edited photo, one that is gone or somebody forgotten.
    private func reload() throws {
        table = FaceTable(); rows = []; place = [:]; photos = []; photoOf = [:]; rowsOf = [:]; searches = [:]; moments = nil; bare = [:]; bareIn = [:]
        var kept: [Int] = [], whole = true
        for face in try store.faces() {
            guard add(face) else { continue }
            if let g = face.group, whole { kept.append(g) } else { whole = false }
        }
        groups = FaceGroups(kept, table, photo: { self.rows[$0].photo }); grouped = kept.count
        crowd = FaceCrowd([], of: table); crowdFor = 0; stale = false
        people = try store.people(); answers = try store.answers(); ignored = try store.ignored()
    }
    /// Whether it has numbers.
    @discardableResult private func add(_ face: StoredFace) -> Bool {
        guard face.print.count == FaceMath.size else { bare[face.asset, default: []].append(face); bareIn[face.id] = face.asset; return false }
        let photo = photoOf[face.asset] ?? photos.count
        if photo == photos.count { photos.append(face.asset); photoOf[face.asset] = photo }
        rowsOf[photo, default: []].append(rows.count); place[face.id] = rows.count
        rows.append(Row(id: face.id, photo: photo, box: face.box, points: face.points, pixels: face.pixels, quality: face.quality, clear: Float(face.clear))); table.append(face.print)
        return true
    }
    private func fresh() throws { if stale { try reload() } }

    // MARK: Looking

    /// What was found in one photo. Faces that are too small are kept without numbers.
    func save(_ asset: String, stamp: Double, small: Int = 0, taken: Double? = nil, found: [StoredFace]) throws {
        let again = seen[asset] != nil
        let saved = try store.save(asset, stamp: stamp, small: small, taken: taken, found: found)
        seen[asset] = SeenPhoto(stamp: stamp, small: small, taken: taken)
        if stale { return }
        if again {
            // A place in the table cannot be emptied: with numbers there, it is read again when it is needed.
            guard (photoOf[asset].flatMap { rowsOf[$0] } ?? []).isEmpty else { stale = true; return }
            for face in bare[asset] ?? [] { bareIn[face.id] = nil }; bare[asset] = nil
        }
        for face in saved { add(face) }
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
        // With more faces it may teach itself something else.
        searches = [:]
    }
    private func compare() throws {
        if crowd.count == 0 { try settle() }
        // One face for each group, the largest first; done again when the library has grown by a quarter.
        if crowd.count == 0 || table.count > crowdFor + crowdFor / 4 {
            let chosen = groups.members.filter { !$0.isEmpty }.sorted { ($0.count, $1[0]) > ($1.count, $0[0]) }.prefix(2500).map { $0[0] }
            crowd = FaceCrowd(Array(chosen), of: table); crowdFor = table.count; searches = [:]
        }
        crowd.measure(table)
    }

    // MARK: People

    private func search(_ person: String) throws -> FaceSearch {
        try compare()
        if var done = searches[person] {
            if done.scores.count < table.count { done.grow(table, crowd, rows.map { $0.clear }); searches[person] = done }
            return done
        }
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
        var owner = [Owner?](repeating: nil, count: rows.count), there: [(at: Double, person: Int)] = []
        for (photo, all) in rowsOf {
            let theirs = alone(all, found); for (row, o) in theirs { owner[row] = o }
            if let at = seen[photos[photo]]?.taken { there += Set(theirs.values.filter { $0.verdict == .sure }.map { $0.person }).map { (at, $0) } }
        }
        there.sort { ($0.at, $0.person) < ($1.at, $1.person) }; moments = there
        for (photo, all) in rowsOf where all.contains(where: { owner[$0] == nil && rows[$0].clear < FaceBook.blurred }) {
            var theirs: [Int: Owner] = [:]; for row in all { if let o = owner[row] { theirs[row] = o } }
            for (row, o) in beside(all, theirs, seen[photos[photo]]?.taken, there) { owner[row] = o }
        }
        return owner
    }
    /// The faces of one photo by what they look like.
    private func alone(_ all: [Int], _ found: [FaceSearch]) -> [Int: Owner] {
        var out: [Int: Owner] = [:]
        for row in all {
            var best: (Int, Float)?
            for (p, s) in found.enumerated() where s.verdict(row) != .no && s.scores[row] > (best?.1 ?? -.infinity) { best = (p, s.scores[row]) }
            if let best { out[row] = Owner(person: best.0, verdict: found[best.0].verdict(row)) }
        }
        // Nobody is twice in the same photo: beside the certain one, a doubtful one is somebody else.
        let sure = Set(out.values.filter { $0.verdict == .sure }.map { $0.person })
        return out.filter { $0.value.verdict == .sure || !sure.contains($0.value.person) }
    }
    /// Those nobody could tell, by who was there at that moment.
    private func beside(_ all: [Int], _ theirs: [Int: Owner], _ taken: Double?, _ there: [(at: Double, person: Int)]) -> [Int: Owner] {
        guard let taken else { return [:] }
        var here = Set(theirs.values.map { $0.person }), out: [Int: Owner] = [:]
        for row in all where theirs[row] == nil && rows[row].clear < FaceBook.blurred {
            // Not who was already said not to be, nor who is elsewhere in this photo.
            if let p = nearest(taken, there, { !here.contains($0) && answers[people[$0].id]?[rows[row].id] != false }) { out[row] = Owner(person: p, verdict: .unsure); here.insert(p) }
        }
        return out
    }
    /// The person who was there closest to that time, of those that may be.
    private func nearest(_ at: Double, _ there: [(at: Double, person: Int)], _ may: (Int) -> Bool) -> Int? {
        var low = 0, high = there.count; while low < high { let m = (low + high) / 2; if there[m].at < at - FaceBook.moment { low = m + 1 } else { high = m } }
        var best: (Double, Int)?
        while low < there.count, there[low].at <= at + FaceBook.moment {
            let (when, p) = there[low], far = abs(when - at); low += 1
            if far < best?.0 ?? .infinity, may(p) { best = (far, p) }
        }
        return best?.1
    }

    // MARK: Covering

    /// Somebody asked for their face not to be seen.
    var veils: Bool { people.contains { $0.veil != nil } }
    /// The faces of one photo that have to be covered. In doubt, it is covered.
    func covers(_ asset: String) throws -> [FaceCover] {
        guard veils else { return [] }
        try fresh(); if moments == nil { _ = try owners() }
        return covers(asset, try people.map { try search($0.id) }, moments ?? [])
    }
    /// Those of every photo where there is any.
    func covered() throws -> [String: [FaceCover]] {
        guard veils else { return [:] }
        try fresh(); _ = try owners()
        let found = try people.map { try search($0.id) }, there = moments ?? []; var out: [String: [FaceCover]] = [:]
        for asset in Set(photos).union(bare.keys) where seen[asset] != nil { let some = covers(asset, found, there); if !some.isEmpty { out[asset] = some } }
        return out
    }
    private func covers(_ asset: String, _ found: [FaceSearch], _ there: [(at: Double, person: Int)]) -> [FaceCover] {
        let all = photoOf[asset].flatMap { rowsOf[$0] } ?? [], taken = seen[asset]?.taken
        var theirs = alone(all, found); theirs.merge(beside(all, theirs, taken, there)) { a, _ in a }
        var out: [FaceCover] = []
        // As they come back from the disk, so that the same face always has the same name (FaceCover.key).
        func cover(_ person: Int, _ box: [Double], _ points: [Double], _ face: Int64) {
            if let veil = people[person].veil.flatMap({ FaceVeil($0) }) { out.append(FaceCover(box: box.map { Double(Float($0)) }, points: points.map { Double(Float($0)) }, veil: veil, seed: UInt64(bitPattern: face))) }
        }
        for (row, o) in theirs.sorted(by: { $0.key < $1.key }) { cover(o.person, rows[row].box, rows[row].points, rows[row].id) }
        var here = Set(theirs.values.map { $0.person })
        for face in bare[asset] ?? [] {
            if let p = people.indices.first(where: { answers[people[$0].id]?[face.id] == true }) { cover(p, face.box, face.points, face.id); here.insert(p); continue }
            // Too small to say whose it is. Large ones without numbers were of somebody forgotten.
            guard let taken, face.pixels < FaceMath.smallest else { continue }
            if let p = nearest(taken, there, { people[$0].veil != nil && !here.contains($0) && answers[people[$0].id]?[face.id] != false }) { cover(p, face.box, face.points, face.id) }
        }
        return out
    }
    func veil(_ id: String, _ veil: FaceVeil?) throws {
        guard var person = people.first(where: { $0.id == id }) else { return }
        person.veil = veil?.text; try store.save(person); people = try store.people()
    }
    /// The way it was left the last time is kept on disk, only what changed.
    func keep(_ changes: [String: String]) throws { try store.veil(changes) }
    /// A place of a photo where that person is and nobody saw a face.
    func point(_ person: String, _ asset: String, _ box: [Double], pixels: Double) throws {
        guard people.contains(where: { $0.id == person }), box.count == 4 else { return }
        try fresh(); let face = try store.point(asset, box, pixels: pixels); add(face)
        try store.answer(person, [face.id], yes: true); try refresh()
    }

    // MARK: Videos

    func watched(_ asset: String, stamp: Double, _ faces: [StoredFace]) throws {
        try store.clip(asset, stamp: stamp, faces.filter { $0.print.count == FaceMath.size }.map { ($0.clear, $0.print) })
    }
    /// Whether somebody who is covered comes out in a video that was watched; nothing if it was not.
    func hides(_ asset: String, stamp: Double) throws -> Bool? {
        guard veils else { return false }
        guard let faces = try store.clip(asset, stamp: stamp) else { return nil }
        return try hides(asset, faces)
    }
    /// The same for a few frames, while it is being watched.
    func hides(_ asset: String, in found: [StoredFace]) throws -> Bool { try hides(asset, found.filter { $0.print.count == FaceMath.size }.map { ($0.clear, $0.print) }) }
    private func hides(_ asset: String, _ faces: [(clear: Double, print: [Int8])]) throws -> Bool {
        guard veils, !faces.isEmpty else { return false }
        try fresh(); if moments == nil { _ = try owners() }
        var frames = FaceTable(); for face in faces { frames.append(face.print) }
        let taken = seen[asset]?.taken
        for (p, person) in people.enumerated() where person.veil != nil {
            let near = taken.flatMap { at in nearest(at, moments ?? [], { $0 == p }) } != nil
            // Among so many frames, a blurred one alone resembles anybody; if they were there, it is enough.
            for (score, face) in zip(try search(person.id).judge(frames, table, crowd), faces) where score >= (near ? FaceSearch.limit(Float(face.clear)) : FaceSearch.clear.limit) { return true }
        }
        return false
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
    func answer(_ person: String, _ faces: [Int64], yes: Bool?) throws { try fresh(); try store.answer(person, faces.filter { place[$0] != nil || bareIn[$0] != nil }, yes: yes); try refresh() }
    private func refresh() throws { people = try store.people(); answers = try store.answers(); searches = [:]; moments = nil }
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
        try fresh(); let owner = try owners(), hidden = Set(try covers(asset).map { $0.seed })
        return try store.faces(of: asset).map { face in
            let covered = hidden.contains(UInt64(bitPattern: face.id))
            guard let row = place[face.id] else {
                let named = people.first { answers[$0.id]?[face.id] == true }
                return Here(face: face.id, box: face.box, person: named?.id, sure: named != nil, known: false, covered: covered)
            }
            return Here(face: face.id, box: face.box, person: owner[row].map { people[$0.person].id }, sure: owner[row]?.verdict == .sure, known: true, covered: covered)
        }
    }
    func spot(_ face: Int64) -> (asset: String, box: [Double], points: [Double])? { place[face].map { (photos[rows[$0].photo], rows[$0].box, rows[$0].points) } }
    var faces: Int { rows.count }
}
