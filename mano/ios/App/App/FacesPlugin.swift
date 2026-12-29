import Capacitor
import ContactsUI
import Foundation
import Photos
import UIKit

/// «Personas» for the web side (src/faces.ts). Everything happens on the iPhone: no picture, no face and
/// no number leaves it, and the ads module knows nothing of this one. It does nothing until the person
/// says yes (`enable`), and `erase` leaves no trace.
@objc(CocoFacesPlugin)
final class CocoFacesPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    let identifier = "CocoFacesPlugin"
    let jsName = "CocoFaces"
    let pluginMethods: [CAPPluginMethod] = ["status", "enable", "plan", "scan", "stop", "people", "suggestions", "around", "here", "learn", "question", "answer", "rename", "forget", "ignore", "crop", "veil", "point", "hidden", "glimpse", "contact", "erase"]
        .compactMap { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    /// It has the book and the eye, and is the one that decides what picture can be shown.
    private let desk = FaceGuard.shared
    private let sight = DispatchQueue(label: "work.joaquin.mano.faces-look", qos: .utility)
    private let pictures = DispatchQueue(label: "work.joaquin.mano.faces-crops", qos: .userInitiated, attributes: .concurrent)
    private var waiting: [String] = [], settled = Date.distantPast      // On `memory`: photos still to look at, the next one last.
    private let lock = NSLock()
    private var stopped = false, tight = false, away = false
    private let crops: NSCache<NSString, NSString> = { let c = NSCache<NSString, NSString>(); c.countLimit = 240; return c }()
    private var watches: [NSObjectProtocol] = []
    private var picking: CAPPluginCall?
    /// A face is being shown while a finger is down: what is on screen is not to be seen anywhere else.
    private var glimpsing = false, curtain: UIView?

    override func load() {
        desk.wake()
        desk.changed = { [weak self] assets in
            guard let self else { return }
            self.crops.removeAllObjects(); self.notifyListeners("veiled", data: assets.map { ["ids": $0] } ?? [:])
        }
        let center = NotificationCenter.default
        watches = [
            center.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self else { return }
                self.set { self.tight = true }; self.crops.removeAllObjects()
                self.desk.rest()
            },
            center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set { self?.away = true } },
            center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set { self?.away = false } },
            // The iPhone keeps a picture of the screen for the app switcher.
            center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self, self.glimpsing, self.curtain == nil, let view = self.bridge?.viewController?.view else { return }
                let curtain = UIView(frame: view.bounds); curtain.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                curtain.backgroundColor = UIColor(red: 0.953, green: 0.925, blue: 0.882, alpha: 1); view.addSubview(curtain); self.curtain = curtain
                self.glimpsing = false; self.notifyListeners("glimpseOver", data: [:])
            },
            center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in self?.curtain?.removeFromSuperview(); self?.curtain = nil },
        ]
    }
    private func set(_ change: () -> Void) { lock.lock(); change(); lock.unlock() }
    /// Why it is not a good moment to go on looking.
    private func pause(_ eager: Bool) -> String? {
        lock.lock(); defer { lock.unlock() }
        if stopped { return "stopped" }
        if away { return "background" }
        if tight { return "memory" }
        if ProcessInfo.processInfo.thermalState.rawValue >= ProcessInfo.ThermalState.serious.rawValue { return "heat" }
        // It goes on by itself, so it does not spend what somebody asked the iPhone to save.
        return !eager && ProcessInfo.processInfo.isLowPowerModeEnabled ? "power" : nil
    }

    private var agreed: Bool { desk.agreed }
    /// Work on the book: opened the first time, and only after the person agreed.
    private func with(_ call: CAPPluginCall, _ work: @escaping (FaceBook) throws -> [String: Any]) {
        guard agreed else { call.reject("Personas está desactivado.", "OFF"); return }
        desk.memory.async {
            do { call.resolve(try work(self.desk.book())) } catch { call.reject("Personas no pudo abrir sus datos.", "STORE", error) }
        }
    }
    /// The same, for what changes who is who: whoever is covered is covered everywhere before it answers.
    private func change(_ call: CAPPluginCall, _ work: @escaping (FaceBook) throws -> [String: Any]) {
        with(call) { book in let result = try work(book); try self.desk.refresh(); return result }
    }
    private func ids(_ call: CAPPluginCall, _ key: String) -> [Int64] { (call.getArray(key) ?? []).compactMap { ($0 as? NSNumber)?.int64Value } }
    private func face(_ call: CAPPluginCall) -> Int64? { (call.options["face"] as? NSNumber)?.int64Value }

    // MARK: On and off

    @objc func status(_ call: CAPPluginCall) { call.resolve(["state": state(), "download": FaceModel.state == .missing]) }
    private func state() -> String {
        switch FaceModel.state {
        case .unavailable: return "unavailable"
        case .missing: return agreed ? "missing" : "off"
        case .ready: return agreed ? "ready" : "off"
        }
    }
    @objc func enable(_ call: CAPPluginCall) {
        // The yes is remembered first: without a connection now, the web side asks for the models again later.
        desk.agree()
        Task {
            do {
                _ = try await FaceModel.fetch { [weak self] done in self?.notifyListeners("faceModel", data: ["progress": done]) }
                call.resolve(["state": self.state()])
            } catch { call.reject("No se pudo descargar lo que Personas necesita.", "MODEL", error) }
        }
    }
    @objc func erase(_ call: CAPPluginCall) {
        set { stopped = true }
        sight.async {
            self.crops.removeAllObjects(); self.desk.memory.sync { self.waiting = [] }
            do { try self.desk.erase() } catch { call.reject("No se pudieron borrar los datos de Personas.", "STORE", error); return }
            Task { await FaceModel.remove(); call.resolve() }
        }
    }

    // MARK: Looking at the library

    /// What is left to look at: new photos and those edited since. `first`, the ones where Vision already
    /// saw people; then the newest. Photos that are gone are forgotten here.
    @objc func plan(_ call: CAPPluginCall) {
        let first = Set(call.getArray("first", String.self) ?? [])
        with(call) { book in
            let options = PHFetchOptions(); options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
            var all = Set<String>(), later: [String] = [], soon: [String] = []
            PHAsset.fetchAssets(with: options).enumerateObjects { item, _, _ in
                guard item.mediaType == .image || item.mediaType == .video else { return }
                let id = item.localIdentifier; all.insert(id)
                if let known = book.seen[id], known.stamp == item.modificationDate?.timeIntervalSince1970 ?? 0 { return }
                if first.contains(id) { soon.append(id) } else { later.append(id) }
            }
            // An empty answer is a permission that is missing, not an empty library.
            if !all.isEmpty {
                let gone = book.seen.keys.filter { !all.contains($0) }
                if !gone.isEmpty { try book.drop(gone); try self.desk.refresh() }
            }
            self.waiting = later + soon
            return ["total": all.count, "left": self.waiting.count]
        }
    }
    @objc func stop(_ call: CAPPluginCall) { set { stopped = true }; call.resolve() }
    /// The next few photos. Short on purpose: the web side asks again, or not.
    @objc func scan(_ call: CAPPluginCall) {
        guard agreed else { call.reject("Personas está desactivado.", "OFF"); return }
        let count = min(60, max(1, call.getInt("count") ?? 12)), eager = call.getBool("eager") ?? false
        set { stopped = false; tight = false }
        sight.async {
            var done = 0, found = 0, reason: String?
            while done < count {
                reason = self.pause(eager); if reason != nil { break }
                // What is on screen goes first.
                if CocoMediaPressure.busy { Thread.sleep(forTimeInterval: 0.05); continue }
                guard let next = self.desk.memory.sync(execute: { self.waiting.popLast() }) else { break }
                done += 1
                do {
                    found += try autoreleasepool {
                        guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [next], options: nil).firstObject else { return 0 }
                        return try self.desk.look(item)
                    }
                } catch {
                    // The model, not the photo: going on would only fail thousands of times.
                    if self.desk.blind { reason = "model"; break }
                }
            }
            self.desk.memory.async {
                do {
                    try self.desk.book().settle(cancelled: { false })
                    // Who was where may say something of photos already looked at. It goes over everything: now and then.
                    if self.desk.active, self.waiting.isEmpty || Date().timeIntervalSince(self.settled) > 20 { try self.desk.refresh(); self.settled = Date() }
                } catch { reason = reason ?? "store" }
                var result: [String: Any] = ["left": self.waiting.count, "done": done, "found": found]
                if let reason { result["stopped"] = reason }
                call.resolve(result)
            }
        }
    }

    // MARK: People

    @objc func people(_ call: CAPPluginCall) {
        with(call) { book in
            ["faces": book.faces, "looked": book.seen.count, "cloud": book.seen.values.filter { $0.small > 0 }.count, "people": try book.results().map { r -> [String: Any] in
                var one: [String: Any] = ["id": r.person.id, "name": r.person.name, "sure": r.sure, "unsure": r.unsure, "questions": r.questions]
                if let contact = r.person.contact { one["contact"] = contact }
                if let cover = r.cover { one["cover"] = cover }
                if let veil = r.person.veil { one["veil"] = veil }
                return one
            }]
        }
    }
    @objc func suggestions(_ call: CAPPluginCall) {
        with(call) { book in ["suggestions": try book.suggestions().map { ["face": $0.face, "faces": $0.faces, "photos": $0.photos] as [String: Any] }] }
    }
    @objc func around(_ call: CAPPluginCall) {
        guard let face = face(call) else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        with(call) { book in ["faces": try book.around(face)] }
    }
    /// The faces of one photo; looked at now if it had not been.
    @objc func here(_ call: CAPPluginCall) {
        guard agreed, let id = call.getString("id") else { call.reject("Personas está desactivado.", "OFF"); return }
        pictures.async {
            guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else { call.reject("Esa foto ya no está.", "GONE"); return }
            let known = self.desk.memory.sync { (try? self.desk.book())?.seen[id]?.stamp == FaceGuard.stamp(item) }
            if !known { do { _ = try autoreleasepool { try self.desk.look(item) } } catch { call.reject("No se pudo mirar esta foto.", "LOOK", error); return } }
            self.with(call) { book in
                ["faces": try book.here(id).map { h -> [String: Any] in
                    var one: [String: Any] = ["face": h.face, "box": h.box, "sure": h.sure, "known": h.known, "covered": h.covered]
                    if let person = h.person { one["person"] = person }
                    return one
                }]
            }
        }
    }
    private static func clean(_ name: String?) -> String { String((name ?? "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(60)) }
    @objc func learn(_ call: CAPPluginCall) {
        let yes = ids(call, "yes"), no = ids(call, "no"), name = Self.clean(call.getString("name")), contact = call.getString("contact")
        change(call) { book in ["id": try book.learn(name: name, contact: contact, yes: yes, no: no)] }
    }
    @objc func question(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? ""
        with(call) { book in
            guard let q = try book.question(person) else { return [:] }
            return ["question": ["face": q.face, "id": q.asset, "box": q.box, "left": q.left] as [String: Any]]
        }
    }
    /// Without `yes`, the answer is taken back.
    @objc func answer(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? "", faces = ids(call, "faces"), yes = call.getBool("yes")
        change(call) { book in try book.answer(person, faces, yes: yes); return [:] }
    }
    @objc func rename(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? "", name = Self.clean(call.getString("name")), contact = call.getString("contact")
        with(call) { book in try book.rename(person, name: name, contact: contact); return [:] }
    }
    @objc func forget(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? ""
        change(call) { book in try book.forget(person); return [:] }
    }
    @objc func ignore(_ call: CAPPluginCall) {
        guard let face = face(call) else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        with(call) { book in try book.ignore(face); return [:] }
    }

    // MARK: Covering

    /// How somebody is covered in the whole app («heart», «pixels», «band», «emoji:😎», and « head»); without
    /// `veil`, not any more.
    @objc func veil(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? "", text = call.getString("veil"), veil = text.flatMap { FaceVeil($0) }
        guard text == nil || veil != nil else { call.reject("No se conoce esa forma de tapar.", "INVALID_REQUEST"); return }
        change(call) { book in try book.veil(person, veil); return [:] }
    }
    /// A face that nobody saw, pointed at in a photo: left, top, width and height in fractions of it.
    @objc func point(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? "", id = call.getString("id") ?? "", box = (call.getArray("box") ?? []).compactMap { ($0 as? NSNumber)?.doubleValue }
        guard box.count == 4, box.allSatisfy({ $0.isFinite && $0 >= -0.5 && $0 <= 1.5 }), box[2] > 0.005, box[3] > 0.005,
              let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        change(call) { book in try book.point(person, id, box, pixels: box[2] * Double(item.pixelWidth)); return [:] }
    }
    /// Of these, the photos and the videos where somebody covered comes out: asked before sharing them.
    @objc func hidden(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        guard desk.active, !ids.isEmpty else { call.resolve(["photos": [], "videos": []]); return }
        pictures.async {
            var photos: [String] = [], videos: [String] = []
            PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil).enumerateObjects { item, _, _ in
                // Not known yet counts as a yes: it asks once too often rather than once too few.
                if item.mediaType == .video { if self.desk.said(item) != false { videos.append(item.localIdentifier) } }
                else if self.desk.known(item)?.isEmpty != true { photos.append(item.localIdentifier) }
            }
            call.resolve(["photos": photos, "videos": videos])
        }
    }
    /// The photo without covers, while a finger is down on it; without `id`, that is over. Never on disk.
    @objc func glimpse(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { DispatchQueue.main.async { self.glimpsing = false; call.resolve([:]) }; return }
        let side = CGFloat(min(2400, max(400, call.getInt("size") ?? 1400)))
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active else { call.resolve([:]); return }
            self.glimpsing = true
            self.pictures.async { autoreleasepool {
                guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject, let (image, _) = FaceGuard.picture(item, side),
                      let data = UIImage(cgImage: image).jpegData(compressionQuality: 0.85) else { call.reject("No se pudo abrir esta foto.", "GONE"); return }
                call.resolve(["src": "data:image/jpeg;base64," + data.base64EncodedString()])
            } }
        }
    }

    /// A square around a face, cut out when it is asked for and never written to disk. `room`: 1 is only
    /// the face, 2 has as much again around it. Whoever is covered comes covered, unless it is `bare`: to be
    /// told who it is. `veil`: how this one would look covered that way.
    @objc func crop(_ call: CAPPluginCall) {
        guard agreed, let face = face(call) else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        let size = CGFloat(min(1200, max(60, call.getInt("size") ?? 180))), room = CGFloat(min(6, max(1, call.getDouble("room") ?? 1.7)))
        let bare = call.getBool("bare") ?? false, sample = call.getString("veil").flatMap { FaceVeil($0) }
        let key = "\(face)-\(Int(size))-\(room)-\(bare)-\(sample?.text ?? "")-\(desk.version)" as NSString
        if let ready = crops.object(forKey: key) { call.resolve(["src": ready as String]); return }
        desk.memory.async {
            guard let book = try? self.desk.book(), let spot = book.spot(face) else { call.reject("Esa cara ya no está.", "GONE"); return }
            var covers: [FaceCover] = []
            if let sample { covers = [FaceCover(box: spot.box, points: spot.points, veil: sample, seed: UInt64(bitPattern: face))] }
            else if !bare { do { covers = try book.covers(spot.asset) } catch { call.reject("No se pudo recortar.", "CROP"); return } }
            self.pictures.async { autoreleasepool {
                guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [spot.asset], options: nil).firstObject else { call.reject("Esa foto ya no está.", "GONE"); return }
                let across = max(spot.box[2] * Double(item.pixelWidth), spot.box[3] * Double(item.pixelHeight)) / Double(max(1, max(item.pixelWidth, item.pixelHeight)))
                let side = min(2400, max(400, size / max(0.02, CGFloat(across) * room)))
                guard let (whole, _) = FaceGuard.picture(item, side) else { call.reject("Esta foto está en iCloud.", "IN_CLOUD"); return }
                guard let image = FaceGuard.painted(whole, covers)?.image else { call.reject("No se pudo recortar.", "CROP"); return }
                let w = CGFloat(image.width), h = CGFloat(image.height)
                let cut = min(min(w, h), max(spot.box[2] * w, spot.box[3] * h) * room)
                let x = min(max(0, (spot.box[0] + spot.box[2] / 2) * w - cut / 2), w - cut), y = min(max(0, (spot.box[1] + spot.box[3] / 2) * h - cut / 2), h - cut)
                guard let part = image.cropping(to: CGRect(x: x, y: y, width: cut, height: cut).integral), cut > 0 else { call.reject("No se pudo recortar.", "CROP"); return }
                let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
                let out = min(size, max(size / 2, cut)), target = CGRect(x: 0, y: 0, width: out, height: out)
                let data = UIGraphicsImageRenderer(size: target.size, format: format).jpegData(withCompressionQuality: 0.82) { _ in UIImage(cgImage: part).draw(in: target) }
                let src = "data:image/jpeg;base64," + data.base64EncodedString()
                if size <= 240 { self.crops.setObject(src as NSString, forKey: key); call.resolve(["src": src]); return }
                call.resolve(["src": src, "at": [(spot.box[0] * Double(w) - Double(x)) / Double(cut), (spot.box[1] * Double(h) - Double(y)) / Double(cut), spot.box[2] * Double(w) / Double(cut), spot.box[3] * Double(h) / Double(cut)]])
            } }
        }
    }

    // MARK: Contacts

    /// Apple's own picker: it runs outside the app, which only gets the one that is chosen and asks for no
    /// permission. What is kept is the name and which contact it is.
    @objc func contact(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.picking == nil, let controller = self.bridge?.viewController, controller.presentedViewController == nil else { call.resolve([:]); return }
            self.picking = call
            let picker = CNContactPickerViewController(); picker.delegate = self
            picker.displayedPropertyKeys = [CNContactGivenNameKey, CNContactFamilyNameKey, CNContactNicknameKey]
            controller.present(picker, animated: true)
        }
    }
    func contactPickerDidCancel(_ picker: CNContactPickerViewController) { picking?.resolve([:]); picking = nil }
    func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
        // Asking for a part that did not come closes the app.
        func part(_ key: String, _ value: () -> String) -> String { contact.isKeyAvailable(key) ? value() : "" }
        let name = [part(CNContactNicknameKey) { contact.nickname }, part(CNContactGivenNameKey) { contact.givenName }, part(CNContactFamilyNameKey) { contact.familyName }].first { !$0.isEmpty } ?? ""
        picking?.resolve(["contact": contact.identifier, "name": Self.clean(name)]); picking = nil
    }
}
