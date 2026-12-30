import AVFoundation
import Foundation
import Photos
import Security
import UIKit
import WidgetKit

/// Keeps what «Personas» knows and stands at the door: with somebody covered, no picture leaves the native
/// side before it is known who is in it, and it leaves already painted (FacePaint). A photo nobody has looked
/// at is looked at then; if it cannot be, it is not shown. Nothing of this touches Photos.
final class FaceGuard {
    static let shared = FaceGuard()
    enum Problem: Error { case off, model }
    /// The side of the picture that is looked at. Larger finds smaller faces and takes longer.
    static let side: CGFloat = 1536
    private static let consent = "coco-faces-consent", mark = "coco-faces-veil"
    private static var support: URL { FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0] }

    /// Owns the book. Never waits for the eye.
    let memory = DispatchQueue(label: "work.joaquin.mano.faces", qos: .userInitiated)
    private var store: FaceStore?, open: FaceBook?      // On `memory`.
    /// One picture at a time, whoever asks for it.
    private let looking = NSLock()
    private var eye: FaceEye?                           // With `looking`.

    private let lock = NSLock()                         // For all of what follows.
    private var on: Bool, loaded = false
    private var seen: [String: SeenPhoto] = [:], covers: [String: [FaceCover]] = [:]
    private var turn = 0, bared: String?
    private var line: [Waiting] = []
    private struct Waiting { var item: PHAsset, image: CGImage, cancelled: () -> Bool, then: (Shown?) -> Void }
    private let now = DispatchQueue(label: "work.joaquin.mano.faces-now", qos: .userInitiated)
    private let painting = DispatchQueue(label: "work.joaquin.mano.faces-paint", qos: .userInitiated, attributes: .concurrent)
    /// The photos that were known and are now covered in another way; nothing: any of them.
    var changed: (([String]?) -> Void)?

    private init() { on = UserDefaults.standard.bool(forKey: Self.consent) && UserDefaults.standard.bool(forKey: Self.mark) }
    private func locked<T>(_ work: () -> T) -> T { lock.lock(); defer { lock.unlock() }; return work() }

    /// Somebody is covered.
    var active: Bool { locked { on } }
    /// The photo that whoever is looking has asked to see as it is, for as long as it is on screen (FacesPlugin.glimpse).
    var uncovered: String? { get { locked { bared } } set { locked { bared = newValue } } }
    /// Another number every time a photo that could be on screen is covered in another way.
    var version: Int { locked { turn } }
    var agreed: Bool { UserDefaults.standard.bool(forKey: Self.consent) }
    func agree() { UserDefaults.standard.set(true, forKey: Self.consent) }

    // MARK: The book

    /// On `memory`.
    func book() throws -> FaceBook {
        // Erased meanwhile: opening it would make an empty one.
        guard agreed else { throw Problem.off }
        if let open { return open }; let book = try FaceBook(store: base()); open = book; return book
    }
    private func base() throws -> FaceStore { if let store { return store }; let new = try FaceStore(support: Self.support); store = new; return new }

    /// As it was left the last time: enough to cover a photo before all the numbers are read.
    func wake() { if active { memory.async { self.load() } } }
    private func load() {
        guard !locked({ loaded }), let store = try? base(), let known = try? store.seen(), let texts = try? store.veiled() else { return }
        var left: [String: [FaceCover]] = [:], bad: [String] = []
        for (asset, text) in texts { if let some = FaceCover.read(text) { left[asset] = some } else { bad.append(asset) } }
        locked { seen = known; for asset in bad { seen[asset] = nil }; covers = left; loaded = true }
    }
    /// After anything that changes who is who, or how they are covered. On `memory`.
    func refresh() throws {
        let book = try book(), veils = book.veils
        guard veils || active else { return }
        let new = try book.covered(), before = locked { (covers, seen, on, loaded) }
        var texts: [String: String] = [:], other: [String] = []
        // Those of the disk too, in case what was left had not been read.
        let old = before.3 ? before.0 : try base().veiled().compactMapValues { FaceCover.read($0) }
        for asset in Set(old.keys).union(new.keys) where old[asset] != new[asset] {
            texts[asset] = new[asset].map(FaceCover.text) ?? ""
            if before.1[asset] != nil || !before.2 { other.append(asset) }
        }
        try book.keep(texts)
        locked { covers = new; seen = book.seen; loaded = true; on = veils; if !other.isEmpty { turn += 1 } }
        if veils != before.2 { remember(veils) }
        if !other.isEmpty { tell(other.count > 3000 ? nil : other) }
    }
    private func tell(_ assets: [String]?) { DispatchQueue.main.async { self.changed?(assets) } }
    /// Everything «Personas» knew is gone from the iPhone.
    func erase() throws {
        looking.lock(); eye = nil; looking.unlock()
        try memory.sync {
            open = nil; store = nil; try FaceStore.erase(support: Self.support)
            UserDefaults.standard.removeObject(forKey: Self.consent)
            let were = locked { let was = on; on = false; seen = [:]; covers = [:]; loaded = false; turn += 1; return was }
            if were { remember(false); tell(nil) }
        }
    }

    // MARK: Looking

    /// After a memory warning; it is read again when it is needed.
    func rest() { DispatchQueue.global(qos: .utility).async { self.looking.lock(); self.eye = nil; self.looking.unlock() } }
    /// The models could not be read: going on would only fail thousands of times.
    var blind: Bool { looking.lock(); defer { looking.unlock() }; return eye == nil }
    private func faces(_ image: CGImage, _ asset: String) throws -> [StoredFace] {
        looking.lock(); defer { looking.unlock() }
        if eye == nil { guard let url = FaceModel.url() else { throw Problem.model }; eye = try FaceEye(models: url) }
        return try eye!.look(image, asset: asset)
    }
    static func stamp(_ item: PHAsset) -> Double { item.modificationDate?.timeIntervalSince1970 ?? 0 }
    /// Looks at one photo and writes down who is there; how many there were. `image`: what Photos has just
    /// handed over, in case it is better than what is on the iPhone.
    @discardableResult func look(_ item: PHAsset, with image: CGImage? = nil) throws -> Int {
        var best = Self.picture(item, Self.side)
        if let image, best.map({ $0.small > 0 && $0.small < max(image.width, image.height) }) ?? true { best = (image, Self.small(image, item, Self.side)) }
        // Only in iCloud, without even a reduced copy: nobody is shown it either.
        guard let best else { try keep(item, 1, []); return 0 }
        let found = try faces(best.image, item.localIdentifier)
        try keep(item, best.small, found); return found.count
    }
    private func keep(_ item: PHAsset, _ small: Int, _ found: [StoredFace]) throws {
        try memory.sync {
            // Erased or stopped for good meanwhile: nothing is written after that.
            guard agreed else { return }
            let id = item.localIdentifier, book = try book()
            try book.save(id, stamp: Self.stamp(item), small: small, taken: item.creationDate?.timeIntervalSince1970, found: found)
            guard active else { return }
            let mine = try book.covers(id), before = locked { covers[id] ?? [] }
            if mine != before { try book.keep([id: mine.isEmpty ? "" : FaceCover.text(mine)]) }
            locked { seen[id] = book.seen[id]; covers[id] = mine.isEmpty ? nil : mine }
        }
    }
    /// Nothing if it is as good as it gets for looking; otherwise, how long its side is.
    private static func small(_ image: CGImage, _ item: PHAsset, _ side: CGFloat) -> Int {
        let full = max(item.pixelWidth, item.pixelHeight), got = max(image.width, image.height)
        return Double(got) < 0.7 * min(Double(side), Double(full)) ? got : 0
    }
    /// Upright, from what is on the iPhone (never iCloud).
    static func picture(_ item: PHAsset, _ side: CGFloat) -> (image: CGImage, small: Int)? {
        for mode in [PHImageRequestOptionsDeliveryMode.highQualityFormat, .fastFormat] {
            let options = PHImageRequestOptions(); options.isSynchronous = true; options.isNetworkAccessAllowed = false
            options.deliveryMode = mode; options.resizeMode = .fast
            var image: UIImage?
            PHImageManager.default().requestImage(for: item, targetSize: CGSize(width: side, height: side), contentMode: .aspectFit, options: options) { value, _ in image = value }
            if let image, let up = upright(image) { return (up, small(up, item, side)) }
        }
        return nil
    }
    static func upright(_ image: UIImage) -> CGImage? {
        if image.imageOrientation == .up, let pixels = image.cgImage { return pixels }
        let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
        let size = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
        guard size.width >= 1, size.height >= 1 else { return nil }
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }.cgImage
    }

    // MARK: Pictures

    /// What can be shown: `image` is the same one if nobody has to be covered. `key`: part of the name of the
    /// copy that is kept, empty if it is the photo as it is.
    struct Shown { var image: CGImage; var key: String }

    /// The faces to cover, if it is known who is there at that size (0: the reduced copy of the iPhone).
    func known(_ item: PHAsset, side: Int = 0) -> [FaceCover]? {
        if !locked({ loaded }) { memory.sync { load() } }
        let id = item.localIdentifier, stamp = Self.stamp(item)
        return locked {
            guard let last = seen[id], last.stamp == stamp, last.small == 0 || Double(side) <= Double(last.small) * 1.25, last.small != 1 else { return nil }
            return covers[id] ?? []
        }
    }
    /// The faces covered in a photo, once somebody has looked at it: what is about to be shown is looked at first.
    func covers(_ item: PHAsset, then: @escaping ([FaceCover]?) -> Void) {
        now.async { autoreleasepool {
            if self.known(item) == nil { _ = try? self.look(item) }
            then(self.locked { self.covers[item.localIdentifier] })
        } }
    }
    /// The last word before a picture is shown. Nothing: it could not be looked at. The latest one asked for
    /// goes first: it is what is on screen.
    func show(_ image: CGImage, of item: PHAsset, cancelled: @escaping () -> Bool = { false }, then: @escaping (Shown?) -> Void) {
        guard active else { then(Shown(image: image, key: "")); return }
        if let some = known(item, side: max(image.width, image.height)) { painting.async { then(Self.painted(image, some)) }; return }
        locked { line.append(Waiting(item: item, image: image, cancelled: cancelled, then: then)) }
        now.async { autoreleasepool {
            guard let next = self.locked({ self.line.popLast() }), !next.cancelled() else { return }
            var some = self.known(next.item, side: max(next.image.width, next.image.height))
            if some == nil, (try? self.look(next.item, with: next.image)) != nil { some = self.locked { self.covers[next.item.localIdentifier] ?? [] } }
            self.painting.async { next.then(some.flatMap { Self.painted(next.image, $0) }) }
        } }
    }
    /// Nothing if there is no memory to draw it: better not to show it.
    static func painted(_ image: CGImage, _ covers: [FaceCover]) -> Shown? {
        guard !covers.isEmpty else { return Shown(image: image, key: "") }
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8, bytesPerRow: image.width * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue),
              let pixels = context.data else { return nil }
        context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
        FacePaint.paint(covers, on: .init(pixels: pixels.assumingMemoryBound(to: UInt8.self), width: image.width, height: image.height, line: context.bytesPerRow), stamp: stamp)
        return context.makeImage().map { Shown(image: $0, key: FaceCover.key(covers)) }
    }
    private final class Drawn { let stamp: FacePaint.Stamp; init(_ stamp: FacePaint.Stamp) { self.stamp = stamp } }
    private static let drawn: NSCache<NSString, Drawn> = { let c = NSCache<NSString, Drawn>(); c.countLimit = 24; return c }()
    /// An emoji as the iPhone draws it, without the margin of its letter. Its biggest drawing is of 160 pixels: it is
    /// taken as it is and made bigger afterwards, or its edge comes out jagged.
    private static func stamp(_ emoji: String) -> FacePaint.Stamp? {
        if let ready = drawn.object(forKey: emoji as NSString) { return ready.stamp }
        let side = 512, format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = false; format.preferredRange = .standard
        let text = NSAttributedString(string: emoji, attributes: [.font: UIFont.systemFont(ofSize: 160)]), size = text.size()
        guard size.width > 1, size.height > 1, let letter = UIGraphicsImageRenderer(size: size, format: format).image(actions: { _ in text.draw(at: .zero) }).cgImage,
              let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        func pixels(_ image: CGImage, _ w: Int, _ h: Int, _ at: CGRect) -> [UInt8]? {
            var out = [UInt8](repeating: 0, count: w * h * 4)
            let done = out.withUnsafeMutableBytes { bytes -> Bool in
                guard let context = CGContext(data: bytes.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                context.interpolationQuality = .high; context.draw(image, in: at); return true
            }
            return done ? out : nil
        }
        let w = letter.width, h = letter.height
        guard let all = pixels(letter, w, h, CGRect(x: 0, y: 0, width: w, height: h)) else { return nil }
        var left = w, right = -1, top = h, bottom = -1
        for y in 0..<h { for x in 0..<w where all[(y * w + x) * 4 + 3] > 24 { left = min(left, x); right = max(right, x); top = min(top, y); bottom = max(bottom, y) } }
        guard right > left, bottom > top, let own = letter.cropping(to: CGRect(x: left, y: top, width: right - left + 1, height: bottom - top + 1)) else { return nil }
        let k = CGFloat(side) / CGFloat(max(own.width, own.height)), wide = CGFloat(own.width) * k, high = CGFloat(own.height) * k
        guard let square = pixels(own, side, side, CGRect(x: (CGFloat(side) - wide) / 2, y: (CGFloat(side) - high) / 2, width: wide, height: high)) else { return nil }
        let stamp = FacePaint.Stamp(side: side, pixels: square); drawn.setObject(Drawn(stamp), forKey: emoji as NSString); return stamp
    }

    // MARK: Videos

    /// Whether somebody who is covered comes out in a video, as far as it is known without watching it.
    func said(_ item: PHAsset) -> Bool? {
        guard active else { return false }
        if let some = known(item), !some.isEmpty { return true }
        return (try? memory.sync { try book().hides(item.localIdentifier, stamp: Self.stamp(item)) }) ?? nil
    }
    /// The same, watching it if needed: a frame each second, up to forty spread over it, far apart first.
    /// What cannot be watched counts as a yes. It takes a few seconds the first time.
    func hides(_ item: PHAsset, _ video: AVAsset) -> Bool {
        if let said = said(item) { return said }
        let id = item.localIdentifier, frames = AVAssetImageGenerator(asset: video)
        frames.appliesPreferredTrackTransform = true; frames.maximumSize = CGSize(width: 1280, height: 1280)
        let length = max(item.duration, CMTimeGetSeconds(video.duration)); guard length.isFinite else { return true }
        let count = min(40, max(4, Int(length) + 1)), gap = CMTime(seconds: length / Double(count) / 2, preferredTimescale: 600)
        frames.requestedTimeToleranceBefore = gap; frames.requestedTimeToleranceAfter = gap
        var order: [Int] = []; var step = 1; while step < count { step *= 2 }
        while step >= 1 { for i in stride(from: 0, to: count, by: step) where !order.contains(i) { order.append(i) }; step /= 2 }
        var found: [StoredFace] = [], read = 0
        for i in order {
            guard active else { return false }
            let hidden = autoreleasepool { () -> Bool in
                guard let frame = try? frames.copyCGImage(at: CMTime(seconds: (Double(i) + 0.5) / Double(count) * length, preferredTimescale: 600), actualTime: nil) else { return false }
                guard let some = try? faces(frame, id) else { return true }
                read += 1; found += some
                return some.isEmpty ? false : (try? memory.sync { try book().hides(id, in: some) }) ?? true
            }
            if hidden { return true }
        }
        guard read * 2 >= count else { return true }
        return (try? memory.sync { try book().watched(id, stamp: Self.stamp(item), found); return try book().hides(id, stamp: Self.stamp(item)) }) ?? true
    }

    // MARK: The widget

    /// The widget shows photos by itself and lives outside the app. What both can read is the keychain, and
    /// all it says there is that somebody is covered: then it shows Coqui (CocoWidget.swift).
    private func remember(_ veils: Bool) {
        UserDefaults.standard.set(veils, forKey: Self.mark)
        let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "work.joaquin.cocowash.veil", kSecAttrAccount as String: "veil"]
        SecItemDelete(item as CFDictionary)
        if veils { SecItemAdd(item.merging([kSecValueData as String: Data([1]), kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { a, _ in a } as CFDictionary, nil) }
        WidgetCenter.shared.reloadAllTimelines()
    }
}
