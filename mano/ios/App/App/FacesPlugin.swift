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
    let pluginMethods: [CAPPluginMethod] = ["status", "enable", "plan", "scan", "stop", "people", "suggestions", "around", "here", "learn", "question", "answer", "rename", "forget", "ignore", "crop", "contact", "erase"]
        .compactMap { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private static let consent = "coco-faces-consent"
    private static var support: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0] }
    /// The side of the picture that is looked at. Larger finds smaller faces and takes longer.
    private static let side: CGFloat = 1536
    /// `memory` owns the book; `sight` looks at photos, one at a time, and never holds up an answer.
    private let memory = DispatchQueue(label: "work.joaquin.mano.faces", qos: .userInitiated)
    private let sight = DispatchQueue(label: "work.joaquin.mano.faces-look", qos: .utility)
    private let pictures = DispatchQueue(label: "work.joaquin.mano.faces-crops", qos: .userInitiated, attributes: .concurrent)
    private var book: FaceBook?, eye: FaceEye?
    private var waiting: [String] = []          // On `memory`: photos still to look at, the next one last.
    private let lock = NSLock()
    private var stopped = false, tight = false, away = false
    private let crops: NSCache<NSString, NSString> = { let c = NSCache<NSString, NSString>(); c.countLimit = 240; return c }()
    private var watches: [NSObjectProtocol] = []
    private var picking: CAPPluginCall?

    override func load() {
        let center = NotificationCenter.default
        watches = [
            center.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self else { return }
                self.set { self.tight = true }; self.crops.removeAllObjects()
                self.sight.async { self.eye = nil }
            },
            center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set { self?.away = true } },
            center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.set { self?.away = false } },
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

    private var agreed: Bool { UserDefaults.standard.bool(forKey: Self.consent) }
    /// Work on the book: opened the first time, and only after the person agreed.
    private func with(_ call: CAPPluginCall, _ work: @escaping (FaceBook) throws -> [String: Any]) {
        guard agreed else { call.reject("Personas está desactivado.", "OFF"); return }
        memory.async {
            do {
                if self.book == nil { self.book = try FaceBook(support: Self.support) }
                call.resolve(try work(self.book!))
            } catch { call.reject("Personas no pudo abrir sus datos.", "STORE", error) }
        }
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
        UserDefaults.standard.set(true, forKey: Self.consent)
        Task {
            do {
                _ = try await FaceModel.fetch { [weak self] done in self?.notifyListeners("faceModel", data: ["progress": done]) }
                call.resolve(["state": self.state()])
            } catch { call.reject("No se pudo descargar lo que Personas necesita.", "MODEL", error) }
        }
    }
    @objc func erase(_ call: CAPPluginCall) {
        set { stopped = true }
        sight.async { self.eye = nil; self.memory.async {
            self.book = nil; self.waiting = []; self.crops.removeAllObjects()
            do { try FaceStore.erase(support: Self.support) } catch { call.reject("No se pudieron borrar los datos de Personas.", "STORE", error); return }
            UserDefaults.standard.removeObject(forKey: Self.consent)
            Task { await FaceModel.remove(); call.resolve() }
        } }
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
            if !all.isEmpty { try book.drop(book.seen.keys.filter { !all.contains($0) }) }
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
                guard let next = self.memory.sync(execute: { self.waiting.popLast() }) else { break }
                done += 1
                do { found += try autoreleasepool { try self.look(next) } } catch {
                    // The model, not the photo: going on would only fail thousands of times.
                    if self.eye == nil { reason = "model"; break }
                }
            }
            self.memory.async {
                do { try self.book?.settle(cancelled: { false }) } catch { reason = reason ?? "store" }
                var result: [String: Any] = ["left": self.waiting.count, "done": done, "found": found]
                if let reason { result["stopped"] = reason }
                call.resolve(result)
            }
        }
    }
    /// On `sight`. How many faces there were.
    private func look(_ id: String) throws -> Int {
        guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else { return 0 }
        let stamp = item.modificationDate?.timeIntervalSince1970 ?? 0
        guard let (image, small) = picture(item, Self.side) else {
            try keep(item, stamp, true, []); return 0     // Only in iCloud, without even a reduced copy.
        }
        if eye == nil { guard let url = FaceModel.url() else { throw CocoaError(.fileNoSuchFile) }; eye = try FaceEye(models: url) }
        let faces = try eye!.look(image, asset: id)
        try keep(item, stamp, small, faces)
        return faces.count
    }
    private func keep(_ item: PHAsset, _ stamp: Double, _ small: Bool, _ faces: [StoredFace]) throws {
        try memory.sync {
            // Erased or stopped for good meanwhile: nothing is written after that.
            guard agreed else { return }
            if book == nil { book = try FaceBook(support: Self.support) }
            try book!.save(item.localIdentifier, stamp: stamp, small: small, taken: item.creationDate?.timeIntervalSince1970, found: faces)
        }
    }
    /// Upright, from what is on the iPhone (never iCloud); `small`: only a reduced copy was there.
    private func picture(_ item: PHAsset, _ side: CGFloat) -> (CGImage, Bool)? {
        for mode in [PHImageRequestOptionsDeliveryMode.highQualityFormat, .fastFormat] {
            let options = PHImageRequestOptions(); options.isSynchronous = true; options.isNetworkAccessAllowed = false
            options.deliveryMode = mode; options.resizeMode = .fast
            var image: UIImage?
            PHImageManager.default().requestImage(for: item, targetSize: CGSize(width: side, height: side), contentMode: .aspectFit, options: options) { value, _ in image = value }
            guard let image, let pixels = image.cgImage else { continue }
            let full = max(item.pixelWidth, item.pixelHeight), got = max(pixels.width, pixels.height), small = Double(got) < 0.7 * min(Double(side), Double(full))
            if image.imageOrientation == .up { return (pixels, small) }
            let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
            let size = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
            if let upright = UIGraphicsImageRenderer(size: size, format: format).image(actions: { _ in image.draw(in: CGRect(origin: .zero, size: size)) }).cgImage { return (upright, small) }
        }
        return nil
    }

    // MARK: People

    @objc func people(_ call: CAPPluginCall) {
        with(call) { book in
            ["faces": book.faces, "looked": book.seen.count, "cloud": book.seen.values.filter { $0.small }.count, "people": try book.results().map { r -> [String: Any] in
                var one: [String: Any] = ["id": r.person.id, "name": r.person.name, "sure": r.sure, "unsure": r.unsure, "questions": r.questions]
                if let contact = r.person.contact { one["contact"] = contact }
                if let cover = r.cover { one["cover"] = cover }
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
        sight.async {
            let known = self.memory.sync { () -> Bool in
                if self.book == nil { self.book = try? FaceBook(support: Self.support) }
                return self.book?.seen[id] != nil
            }
            if !known { do { _ = try autoreleasepool { try self.look(id) } } catch { call.reject("No se pudo mirar esta foto.", "LOOK", error); return } }
            self.with(call) { book in
                ["faces": try book.here(id).map { h -> [String: Any] in
                    var one: [String: Any] = ["face": h.face, "box": h.box, "sure": h.sure, "known": h.known]
                    if let person = h.person { one["person"] = person }
                    return one
                }]
            }
        }
    }
    private static func clean(_ name: String?) -> String { String((name ?? "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(60)) }
    @objc func learn(_ call: CAPPluginCall) {
        let yes = ids(call, "yes"), no = ids(call, "no"), name = Self.clean(call.getString("name")), contact = call.getString("contact")
        with(call) { book in ["id": try book.learn(name: name, contact: contact, yes: yes, no: no)] }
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
        with(call) { book in try book.answer(person, faces, yes: yes); return [:] }
    }
    @objc func rename(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? "", name = Self.clean(call.getString("name")), contact = call.getString("contact")
        with(call) { book in try book.rename(person, name: name, contact: contact); return [:] }
    }
    @objc func forget(_ call: CAPPluginCall) {
        let person = call.getString("person") ?? ""
        with(call) { book in try book.forget(person); return [:] }
    }
    @objc func ignore(_ call: CAPPluginCall) {
        guard let face = face(call) else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        with(call) { book in try book.ignore(face); return [:] }
    }

    /// A square around a face, cut out when it is asked for and never written to disk. `room`: 1 is only
    /// the face, 2 has as much again around it.
    @objc func crop(_ call: CAPPluginCall) {
        guard agreed, let face = face(call) else { call.reject("Falta la cara.", "INVALID_REQUEST"); return }
        let size = CGFloat(min(1200, max(60, call.getInt("size") ?? 180))), room = CGFloat(min(6, max(1, call.getDouble("room") ?? 1.7)))
        let key = "\(face)-\(Int(size))-\(room)" as NSString
        if let ready = crops.object(forKey: key) { call.resolve(["src": ready as String]); return }
        memory.async {
            guard let spot = self.book?.spot(face) else { call.reject("Esa cara ya no está.", "GONE"); return }
            self.pictures.async { autoreleasepool {
                guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [spot.asset], options: nil).firstObject else { call.reject("Esa foto ya no está.", "GONE"); return }
                let across = max(spot.box[2] * Double(item.pixelWidth), spot.box[3] * Double(item.pixelHeight)) / Double(max(1, max(item.pixelWidth, item.pixelHeight)))
                let side = min(2400, max(400, size / max(0.02, CGFloat(across) * room)))
                guard let (image, _) = self.picture(item, side) else { call.reject("Esta foto está en iCloud.", "IN_CLOUD"); return }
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
