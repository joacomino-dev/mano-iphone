import Foundation
import SQLite3

/// One face found in a photo. `box` and `points` go from 0 to 1 over the upright photo, from its top
/// left corner: x, y, width, height; then the two eyes, the nose and the corners of the mouth.
struct StoredFace {
    var id: Int64 = 0
    var asset: String
    var box: [Double]
    var points: [Double]
    /// Its width in pixels when it was looked at, and how good Vision thinks it is (0 to 1).
    var pixels: Double
    var quality: Double
    /// How clearly it is seen by those who tell faces apart (FaceEye.numbers): from about 6, hardly, to 14.
    var clear: Double = 0
    /// Empty once its person was forgotten: the photo keeps where the face is, not whose.
    var print: [Int8]
    /// Of the faces that look alike (FaceGroups), as it was left the last time.
    var group: Int?
}
struct StoredPerson { var id: String; var name: String; var contact: String?; var cover: Int64?; var made: Double }

/// «Personas» on disk: one database in Application Support, encrypted by iOS while the iPhone is locked
/// and left out of the backup. There are no photos in it nor cut-out faces, only places and numbers, and
/// what is erased is overwritten. Nothing here talks to the network, and the ads code never sees it.
/// Not thread safe: one queue owns it (FaceLibrary).
final class FaceStore {
    /// Not «CocoPeople»: LegacyPeopleCleanup deletes that one on every launch.
    static let folderName = "CocoFaces"
    static func folder(support: URL) -> URL { support.appendingPathComponent(folderName, isDirectory: true) }
    struct Problem: Error { let code: Int32 }
    private var db: OpaquePointer?
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    init(support: URL) throws {
        #if canImport(Darwin)
        var folder = FaceStore.folder(support: support)
        #else
        let folder = FaceStore.folder(support: support)
        #endif
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        #if os(iOS)
        let guarded = SQLITE_OPEN_FILEPROTECTION_COMPLETEUNLESSOPEN
        #else
        let guarded: Int32 = 0
        #endif
        let flags = guarded | SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX
        #if os(iOS)
        try FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUnlessOpen], ofItemAtPath: folder.path)
        #endif
        #if canImport(Darwin)
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        #endif
        let code = sqlite3_open_v2(folder.appendingPathComponent("faces.db").path, &db, flags, nil)
        guard code == SQLITE_OK else { sqlite3_close(db); db = nil; throw Problem(code: code) }
        sqlite3_busy_timeout(db, 2000)
        // The first trial builds kept other numbers, which cannot be compared with these.
        var version: Int32 = 0; try run("PRAGMA user_version") { version = sqlite3_column_int($0, 0) }
        if version == 1 { for table in ["ignored", "answer", "person", "face", "seen"] { try run("DROP TABLE IF EXISTS \(table)") } }
        try run("PRAGMA secure_delete=ON"); try run("PRAGMA journal_mode=TRUNCATE"); try run("PRAGMA foreign_keys=ON")
        try run("CREATE TABLE IF NOT EXISTS seen(asset TEXT PRIMARY KEY, stamp REAL NOT NULL, small INTEGER NOT NULL, taken REAL) WITHOUT ROWID")
        try run("CREATE TABLE IF NOT EXISTS face(id INTEGER PRIMARY KEY AUTOINCREMENT, asset TEXT NOT NULL, box BLOB NOT NULL, points BLOB NOT NULL, pixels REAL NOT NULL, quality REAL NOT NULL, clear REAL NOT NULL, print BLOB, kin INTEGER)")
        try run("CREATE INDEX IF NOT EXISTS face_asset ON face(asset)")
        try run("CREATE TABLE IF NOT EXISTS person(id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT, cover INTEGER, made REAL NOT NULL) WITHOUT ROWID")
        try run("CREATE TABLE IF NOT EXISTS answer(person TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, face INTEGER NOT NULL REFERENCES face(id) ON DELETE CASCADE, yes INTEGER NOT NULL, PRIMARY KEY(person, face)) WITHOUT ROWID")
        // Suggestions the person said no to: any face of the group.
        try run("CREATE TABLE IF NOT EXISTS ignored(face INTEGER PRIMARY KEY REFERENCES face(id) ON DELETE CASCADE)")
        try run("PRAGMA user_version=2")
    }
    deinit { sqlite3_close(db) }

    /// Everything: the folder goes, not only what is in the tables.
    static func erase(support: URL) throws {
        let target = folder(support: support)
        if FileManager.default.fileExists(atPath: target.path) { try FileManager.default.removeItem(at: target) }
    }

    // MARK: Plain SQL

    private enum Value { case text(String), real(Double), int(Int64), blob([UInt8]), none }
    private func run(_ sql: String, _ values: [Value] = [], row: ((OpaquePointer) -> Void)? = nil) throws {
        var statement: OpaquePointer?
        var code = sqlite3_prepare_v2(db, sql, -1, &statement, nil)
        guard code == SQLITE_OK, let statement else { throw Problem(code: code) }
        defer { sqlite3_finalize(statement) }
        for (i, value) in values.enumerated() {
            let at = Int32(i + 1)
            switch value {
            case .text(let v): code = sqlite3_bind_text(statement, at, v, -1, FaceStore.transient)
            case .real(let v): code = sqlite3_bind_double(statement, at, v)
            case .int(let v): code = sqlite3_bind_int64(statement, at, v)
            case .blob(let v): code = sqlite3_bind_blob(statement, at, v, Int32(v.count), FaceStore.transient)
            case .none: code = sqlite3_bind_null(statement, at)
            }
            guard code == SQLITE_OK else { throw Problem(code: code) }
        }
        while true {
            code = sqlite3_step(statement)
            if code == SQLITE_ROW { row?(statement); continue }
            guard code == SQLITE_DONE else { throw Problem(code: code) }
            return
        }
    }
    private func together(_ work: () throws -> Void) throws {
        try run("BEGIN IMMEDIATE")
        do { try work(); try run("COMMIT") } catch { try? run("ROLLBACK"); throw error }
    }
    private static func text(_ s: OpaquePointer, _ at: Int32) -> String? { sqlite3_column_text(s, at).map { String(cString: $0) } }
    private static func bytes(_ s: OpaquePointer, _ at: Int32) -> [UInt8] {
        let count = Int(sqlite3_column_bytes(s, at))
        guard count > 0, let start = sqlite3_column_blob(s, at) else { return [] }
        return [UInt8](UnsafeRawBufferPointer(start: start, count: count))
    }
    private static func floats(_ values: [Double]) -> [UInt8] { values.map { Float($0) }.withUnsafeBytes { [UInt8]($0) } }
    private static func doubles(_ bytes: [UInt8]) -> [Double] {
        bytes.withUnsafeBytes { raw in (0..<raw.count / 4).map { Double(raw.loadUnaligned(fromByteOffset: $0 * 4, as: Float.self)) } }
    }

    // MARK: Photos looked at

    /// Photo -> when it was last changed, as of when it was looked at; `small`: only a reduced copy was
    /// on the iPhone; `taken`: when the photo was made, if it says so.
    func seen() throws -> [String: (stamp: Double, small: Bool, taken: Double?)] {
        var out: [String: (stamp: Double, small: Bool, taken: Double?)] = [:]
        try run("SELECT asset, stamp, small, taken FROM seen") { s in
            if let asset = FaceStore.text(s, 0) { out[asset] = (sqlite3_column_double(s, 1), sqlite3_column_int(s, 2) != 0, sqlite3_column_type(s, 3) == SQLITE_NULL ? nil : sqlite3_column_double(s, 3)) }
        }
        return out
    }
    /// What was found in one photo. Looked at again (it was edited), a face in the same place is the same
    /// face: it keeps its number and what was answered about it. Returns the faces with their numbers.
    @discardableResult func save(_ asset: String, stamp: Double, small: Bool, taken: Double?, found: [StoredFace]) throws -> [StoredFace] {
        var saved: [StoredFace] = []
        try together {
            var old = try faces(of: asset)
            for face in found {
                var face = face
                let match = old.indices.max { FaceStore.overlap(old[$0].box, face.box) < FaceStore.overlap(old[$1].box, face.box) }
                let values: [Value] = [.blob(FaceStore.floats(face.box)), .blob(FaceStore.floats(face.points)), .real(face.pixels), .real(face.quality), .real(face.clear),
                                       face.print.isEmpty ? .none : .blob(face.print.map { UInt8(bitPattern: $0) })]
                if let match, FaceStore.overlap(old[match].box, face.box) > 0.5 {
                    face.id = old.remove(at: match).id
                    try run("UPDATE face SET box=?, points=?, pixels=?, quality=?, clear=?, print=? WHERE id=?", values + [.int(face.id)])
                } else {
                    try run("INSERT INTO face(box, points, pixels, quality, clear, print, asset) VALUES(?,?,?,?,?,?,?)", values + [.text(asset)])
                    face.id = sqlite3_last_insert_rowid(db)
                }
                saved.append(face)
            }
            for gone in old { try run("DELETE FROM face WHERE id=?", [.int(gone.id)]) }
            try run("INSERT OR REPLACE INTO seen(asset, stamp, small, taken) VALUES(?,?,?,?)", [.text(asset), .real(stamp), .int(small ? 1 : 0), taken.map { .real($0) } ?? .none])
        }
        return saved
    }
    /// Photos that are no longer there. The faces somebody was learnt from stay: without them, emptying the
    /// roll would make the app forget the person.
    func drop(_ assets: [String]) throws {
        guard !assets.isEmpty else { return }
        try together {
            for asset in assets {
                try run("DELETE FROM face WHERE asset=? AND id NOT IN (SELECT face FROM answer)", [.text(asset)])
                try run("DELETE FROM seen WHERE asset=?", [.text(asset)])
            }
        }
    }
    static func overlap(_ a: [Double], _ b: [Double]) -> Double {
        guard a.count == 4, b.count == 4 else { return 0 }
        let w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]), h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
        guard w > 0, h > 0 else { return 0 }
        return w * h / max(1e-9, a[2] * a[3] + b[2] * b[3] - w * h)
    }

    // MARK: Faces

    private static let columns = "id, asset, box, points, pixels, quality, clear, print, kin"
    private static func face(_ s: OpaquePointer) -> StoredFace {
        StoredFace(id: sqlite3_column_int64(s, 0), asset: text(s, 1) ?? "", box: doubles(bytes(s, 2)), points: doubles(bytes(s, 3)),
                   pixels: sqlite3_column_double(s, 4), quality: sqlite3_column_double(s, 5), clear: sqlite3_column_double(s, 6), print: bytes(s, 7).map { Int8(bitPattern: $0) },
                   group: sqlite3_column_type(s, 8) == SQLITE_NULL ? nil : Int(sqlite3_column_int64(s, 8)))
    }
    func faces() throws -> [StoredFace] {
        var out: [StoredFace] = []
        try run("SELECT \(FaceStore.columns) FROM face ORDER BY id") { out.append(FaceStore.face($0)) }
        return out
    }
    func faces(of asset: String) throws -> [StoredFace] {
        var out: [StoredFace] = []
        try run("SELECT \(FaceStore.columns) FROM face WHERE asset=? ORDER BY id", [.text(asset)]) { out.append(FaceStore.face($0)) }
        return out
    }

    func group(_ faces: [(Int64, Int)]) throws {
        guard !faces.isEmpty else { return }
        try together { for (face, group) in faces { try run("UPDATE face SET kin=? WHERE id=?", [.int(Int64(group)), .int(face)]) } }
    }

    // MARK: People

    func people() throws -> [StoredPerson] {
        var out: [StoredPerson] = []
        try run("SELECT id, name, contact, cover, made FROM person ORDER BY made") { s in
            out.append(StoredPerson(id: FaceStore.text(s, 0) ?? "", name: FaceStore.text(s, 1) ?? "", contact: FaceStore.text(s, 2),
                                    cover: sqlite3_column_type(s, 3) == SQLITE_NULL ? nil : sqlite3_column_int64(s, 3), made: sqlite3_column_double(s, 4)))
        }
        return out
    }
    func save(_ person: StoredPerson) throws {
        // Not «INSERT OR REPLACE»: replacing the row would take its answers away.
        try run("INSERT INTO person(id, name, contact, cover, made) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, contact=excluded.contact, cover=excluded.cover",
                [.text(person.id), .text(person.name), person.contact.map { .text($0) } ?? .none, person.cover.map { .int($0) } ?? .none, .real(person.made)])
    }
    /// Person -> face -> yes or no.
    func answers() throws -> [String: [Int64: Bool]] {
        var out: [String: [Int64: Bool]] = [:]
        try run("SELECT person, face, yes FROM answer") { s in out[FaceStore.text(s, 0) ?? "", default: [:]][sqlite3_column_int64(s, 1)] = sqlite3_column_int(s, 2) != 0 }
        return out
    }
    /// `yes` nil: the answer is taken back.
    func answer(_ person: String, _ faces: [Int64], yes: Bool?) throws {
        try together {
            for face in faces {
                if let yes { try run("INSERT OR REPLACE INTO answer(person, face, yes) VALUES(?,?,?)", [.text(person), .int(face), .int(yes ? 1 : 0)]) }
                else { try run("DELETE FROM answer WHERE person=? AND face=?", [.text(person), .int(face)]) }
            }
        }
    }
    /// The person, what was answered and the numbers of their faces, overwritten on disk.
    func forget(_ person: String, faces: [Int64]) throws {
        try together {
            for face in faces { try run("UPDATE face SET print=NULL, kin=NULL WHERE id=?", [.int(face)]) }
            try run("DELETE FROM person WHERE id=?", [.text(person)])
        }
    }
    func ignored() throws -> Set<Int64> {
        var out: Set<Int64> = []
        try run("SELECT face FROM ignored") { out.insert(sqlite3_column_int64($0, 0)) }
        return out
    }
    func ignore(_ face: Int64) throws { try run("INSERT OR IGNORE INTO ignored(face) VALUES(?)", [.int(face)]) }
}
