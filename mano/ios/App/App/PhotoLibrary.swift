import Foundation
import UIKit
import Capacitor
import Photos
import PhotosUI
import Vision
import AVFoundation
import AVKit
import WebKit
import CryptoKit
import ImageIO
import CoreLocation
import UniformTypeIdentifiers

/// Test markers and JS error text for the simulator CI (scripts/test-ios-simulator.sh).
/// Written only in Debug or on the simulator: a build on a device logs nothing.
func devLog(_ format: String, _ args: CVarArg...) {
    #if DEBUG || targetEnvironment(simulator)
    withVaList(args) { NSLogv(format, $0) }
    #endif
}

/// Shared, non-blocking signal that visible media is being prepared.
enum CocoMediaPressure {
    private static let lock = NSLock()
    private static var count = 0
    static func change(_ delta: Int) { lock.lock(); count = max(0, count + delta); lock.unlock() }
    static var busy: Bool { lock.lock(); defer { lock.unlock() }; return count > 0 }
}

@objc(ManoBridgeController)
class ManoBridgeController: CAPBridgeViewController {
    private let mediaStream = PreparedVideoStreamHandler()
    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        // Capacitor's file handler answers a <video> "bytes=0-" request by reading the
        // whole file into memory on the main thread. Prepared videos stream instead.
        configuration.mediaTypesRequiringUserActionForPlayback = []
        // WKPreferences disables editing as well as selection on current iOS.
        // Keep real fields editable. App CSS disables selection/callouts on
        // cards and text, with an explicit exception for editable fields.
        configuration.preferences.isTextInteractionEnabled = true
        configuration.setURLSchemeHandler(mediaStream, forURLScheme: PreparedVideoStreamHandler.scheme)
        // The app's language as iOS resolved it (Settings › CocoWash › Language, or
        // the device languages matched against the bundle's lproj folders), read by
        // the web side before it renders (i18n.ts). English when nothing matches.
        let locale: [String: Any] = ["languages": Bundle.main.preferredLocalizations, "preferred": Locale.preferredLanguages]
        if let data = try? JSONSerialization.data(withJSONObject: locale), let json = String(data: data, encoding: .utf8) {
            configuration.userContentController.addUserScript(WKUserScript(source: "window.CocoLocale=\(json);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        return configuration
    }
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(PhotoLibraryPlugin())
        bridge?.registerPluginInstance(CocoMonetizationPlugin())
        bridge?.registerPluginInstance(CocoFacesPlugin())
        webView?.allowsLinkPreview = false
        devLog("COCOWASH_BRIDGE_READY")
    }
    // Coco Cream (0.9): dark status bar text on the light cream frame.
    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }
}

@objc(PhotoLibraryPlugin)
public class PhotoLibraryPlugin: CAPPlugin, CAPBridgedPlugin, PHPhotoLibraryChangeObserver {
    public let identifier = "PhotoLibraryPlugin"
    public let jsName = "PhotoLibrary"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "assets", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "libraryVersion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "thumbnail", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelThumbnailPreparation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cacheThumbnails", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareMany", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "albums", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "addToAlbum", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createAlbum", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "metadata", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "favorite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteAssets", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "preview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "prepareVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelVideoPreparation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "releasePreparedVideos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "analyze", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelAnalysis", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sizes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "classify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelClassify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openLink", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manageLimitedAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "understand", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dictation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startDictation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopDictation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "place", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "diagnostic", returnType: CAPPluginReturnPromise)
    ]
    /// The home-screen widget opens `cocowash://review?range=…` (CocoWidget.swift). Kept until
    /// the web side listens: on a cold start the link arrives before the interface is ready.
    private var widgetLink: NSObjectProtocol?
    private var memoryWatch: NSObjectProtocol?
    override public func load() {
        widgetLink = NotificationCenter.default.addObserver(forName: .capacitorOpenURL, object: nil, queue: .main) { [weak self] note in
            guard let url = (note.object as? [String: Any?])?["url"] as? URL, url.scheme == "cocowash", url.host == "review",
                  let range = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "range" })?.value,
                  ["1h", "24h", "7d", "30d"].contains(range) else { return }
            self?.notifyListeners("openReview", data: ["range": range], retainUntilConsumed: true)
        }
        memoryWatch = NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            // The tiles prepared ahead are the largest thing here and can be asked for again.
            self.precacheQueue.async { self.imageManager.stopCachingImagesForAllAssets(); self.precached = [:] }
            self.notifyListeners("memoryWarning", data: [:])
        }
    }
    private let geocoder = CLGeocoder()
    private var placeCache: [String: [String: String]] = [:] // Rounded coordinates -> names; memory only.
    private var placeQueue: [(key: String, location: CLLocation, calls: [CAPPluginCall])] = []
    private var geocoding = false
    private let imageManager = PHCachingImageManager()
    private let analysisQueue = DispatchQueue(label: "work.joaquin.mano.vision", qos: .utility)
    private let videoQueue = DispatchQueue(label: "work.joaquin.mano.video-cache", qos: .userInitiated)
    private let thumbnailQueue = DispatchQueue(label: "work.joaquin.mano.thumbnail-cache", qos: .userInitiated)
    /// JPEG encoding of previews (tens of ms each) runs here, concurrently, so the
    /// serial thumbnailQueue keeps answering cache hits — the card on screen —
    /// while the read-ahead window encodes.
    private let encodeQueue = DispatchQueue(label: "work.joaquin.mano.thumbnail-encode", qos: .userInitiated, attributes: .concurrent)
    private var thumbnailJobs: [String: PreparedThumbnailJob] = [:]
    /// Writes since launch; the preview cache is pruned on the first and then every 16th.
    private var thumbnailWrites = 0
    private var thumbnailBudget: Int64 = 0
    /// Background analysis yields between assets while visible media prepares.
    /// Separate condition avoids reading job dictionaries across their queues.
    private let mediaCondition = NSCondition()
    private var mediaWork = 0
    private func beginMediaWork() { CocoMediaPressure.change(1); mediaCondition.lock(); mediaWork += 1; mediaCondition.unlock() }
    private func endMediaWork() { CocoMediaPressure.change(-1); mediaCondition.lock(); mediaWork = max(0, mediaWork - 1); mediaCondition.broadcast(); mediaCondition.unlock() }
    private func waitForMedia(cancelled: () -> Bool = { false }) -> Bool {
        mediaCondition.lock(); defer { mediaCondition.unlock() }
        while mediaWork > 0 && !cancelled() { _ = mediaCondition.wait(until: Date().addingTimeInterval(0.1)) }
        return !cancelled()
    }
    private let metadataQueue = DispatchQueue(label: "work.joaquin.mano.metadata", qos: .utility)
    private var metadataJobs: [String: LocalMetadataJob] = [:]
    private var exifCache: [String: CachedAssetExif] = [:]
    private var exifCacheOrder: [String] = []
    private var videoJobs: [String: PreparedVideoJob] = [:]
    private var pinnedVideos: [String: String] = [:] // Cache key -> Photos identifier; never logged.
    private let videoCacheLimit: Int64 = 1024 * 1024 * 1024
    /// Above this a video is not copied: it is watched from Photos' own file (OpenVideos).
    private let videoCopyLimit: Int64 = 512 * 1024 * 1024
    private var videoFolder: URL { preparedVideoFolder }
    private var analyzing = false
    private let cancelLock = NSLock()
    private var cancelRequested = false
    private func cancelled() -> Bool { cancelLock.lock(); defer { cancelLock.unlock() }; return cancelRequested }
    @objc func cancelAnalysis(_ call: CAPPluginCall) { cancelLock.lock(); cancelRequested = true; cancelLock.unlock(); call.resolve() }
    // Library weight and clean-up signals: serial queues own their caches, which
    // persist in Caches keyed by identifier + modification date (no image data).
    private let sizeQueue = DispatchQueue(label: "work.joaquin.mano.sizes", qos: .utility)
    private var sizeCache: [String: Any]?
    private var sizeSavedAt = Date.distantPast
    private let classifyQueue = DispatchQueue(label: "work.joaquin.mano.insights", qos: .utility)
    private var insightCache: [String: Any]?
    private var insightSavedAt = Date.distantPast
    private let classifyLock = NSLock()
    private var classifyCancelled = false
    private func classifyStopped() -> Bool { classifyLock.lock(); defer { classifyLock.unlock() }; return classifyCancelled }
    @objc func cancelClassify(_ call: CAPPluginCall) { classifyLock.lock(); classifyCancelled = true; classifyLock.unlock(); call.resolve() }
    /// «Pídelo con tus palabras»: what the rules did not know, read by the iPhone's own model (AskModel).
    @objc func understand(_ call: CAPPluginCall) {
        guard let phrase = call.getString("text"), !phrase.isEmpty, phrase.count <= 160 else { call.resolve(["state": "unsupported"]); return }
        let language = call.getString("language") ?? "es", unknown = call.getArray("unknown", String.self) ?? []
        let state = AskModel.state(language: language)
        guard state == "ready" else { call.resolve(["state": state]); return }
        Task {
            let reading = await AskModel.read(phrase: phrase, unknown: Array(unknown.prefix(12)), language: language)
            var result: [String: Any] = ["state": state]
            if let reading { result["reading"] = reading }
            call.resolve(result)
        }
    }
    /// The same phrase, out loud (Dictation.swift). Asking whether it is possible opens nothing.
    @MainActor private lazy var ear = Dictation()
    @objc func dictation(_ call: CAPPluginCall) {
        let language = call.getString("language") ?? "es"
        Task { let available = await Dictation.available(language: language); call.resolve(["available": available]) }
    }
    @objc func startDictation(_ call: CAPPluginCall) {
        let language = call.getString("language") ?? "es", session = call.getInt("session") ?? 0
        Task { @MainActor in
            let outcome = await self.ear.start(language: language) { [weak self] state, text in
                var data: [String: Any] = ["session": session, "state": state]
                if let text { data["text"] = text }
                self?.notifyListeners("dictation", data: data)
            }
            call.resolve(["state": outcome.rawValue])
        }
    }
    @objc func stopDictation(_ call: CAPPluginCall) {
        let cancel = call.getBool("cancel") == true
        Task { @MainActor in await self.ear.stop(cancel: cancel); call.resolve() }
    }
    private var livePreview: UIViewController?
    private var status: String {
        switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
        case .authorized: return "authorized"
        case .limited: return "limited"
        case .denied, .restricted: return "denied"
        default: return "notDetermined"
        }
    }
    private func allowed(_ call: CAPPluginCall) -> Bool {
        guard ["authorized", "limited"].contains(status) else { call.reject("Permite acceso a Fotos en Ajustes."); return false }; return true
    }
    @MainActor static func presentShare(_ files: [URL], from controller: UIViewController?) async throws {
        guard let controller, controller.viewIfLoaded?.window != nil,
              controller.presentedViewController == nil,
              UIApplication.shared.applicationState == .active else {
            throw CocoaError(.userCancelled)
        }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            let sheet = UIActivityViewController(activityItems: files, applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = controller.view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 1, height: 1)
            sheet.completionWithItemsHandler = { _, _, _, error in
                if let error { continuation.resume(throwing: error) }
                else { continuation.resume() }
            }
            controller.present(sheet, animated: true)
        }
    }

    /// A photo as the app shows it, with its covers, in a file of its own; nothing of the original goes with
    /// it, not even where it was taken. Up to 4096 px: twelve megapixels are 50 MB while it is painted.
    private func painted(_ item: PHAsset, to file: URL, done: @escaping (Bool) -> Void) {
        let options = PHImageRequestOptions(); options.isNetworkAccessAllowed = true; options.deliveryMode = .highQualityFormat; options.resizeMode = .exact
        imageManager.requestImage(for: item, targetSize: CGSize(width: 4096, height: 4096), contentMode: .aspectFit, options: options) { image, info in
            if (info?[PHImageResultIsDegradedKey] as? Bool) == true { return }
            self.encodeQueue.async {
                guard let upright = image.flatMap(FaceGuard.upright) else { done(false); return }
                FaceGuard.shared.show(upright, of: item) { shown in
                    guard let data = shown.flatMap({ UIImage(cgImage: $0.image).jpegData(compressionQuality: 0.92) }) else { done(false); return }
                    done((try? data.write(to: file)) != nil)
                }
            }
        }
    }

    /// `veiled`: a photo with its covers. Without it, the original, whoever is in it: the web side asks.
    @objc func share(_ call: CAPPluginCall) {
        guard let item = asset(call) else { call.reject("La foto o el vídeo ya no está disponible."); return }
        if call.getBool("veiled") == true, item.mediaType == .image { shareFiles(call, [item], veiled: true); return }
        let resources = PHAssetResource.assetResources(for: item)
        let kinds: [PHAssetResourceType] = item.mediaType == .video ? [.fullSizeVideo, .video] : [.fullSizePhoto, .photo]
        guard let resource = kinds.lazy.compactMap({ kind in resources.first { $0.type == kind } }).first else {
            call.reject("No se encontró un archivo para compartir."); return
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let ext = UTType(resource.uniformTypeIdentifier)?.preferredFilenameExtension ?? (item.mediaType == .video ? "mov" : "jpg")
        let file = folder.appendingPathComponent("CocoWash").appendingPathExtension(ext)
        do { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
        catch { call.reject("No se pudo preparar el archivo."); return }
        let options = PHAssetResourceRequestOptions()
        options.isNetworkAccessAllowed = true
        CocoMediaPressure.change(1)
        PHAssetResourceManager.default().writeData(for: resource, toFile: file, options: options) { error in
            CocoMediaPressure.change(-1)
            Task { @MainActor in
                defer { try? FileManager.default.removeItem(at: folder) }
                do {
                    if let error { throw error }
                    try await Self.presentShare([file], from: self.bridge?.viewController)
                    call.resolve()
                } catch { call.reject("No se pudo compartir el archivo. Comprueba la conexión e inténtalo de nuevo.") }
            }
        }
    }

    /// The Fototeca's selection (user, 2026-11-12): each original written to one temporary
    /// folder, then one share sheet with all of them. Up to 50; the folder is removed after.
    @objc func shareMany(_ call: CAPPluginCall) {
        guard allowed(call) else { return }
        let ids = Array((call.getArray("ids", String.self) ?? []).prefix(50))
        let fetched = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        var items: [PHAsset] = []; fetched.enumerateObjects { asset, _, _ in items.append(asset) }
        guard !items.isEmpty else { call.reject("Estos elementos ya no están disponibles en Fotos."); return }
        shareFiles(call, items, veiled: call.getBool("veiled") == true)
    }
    private func shareFiles(_ call: CAPPluginCall, _ items: [PHAsset], veiled: Bool) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
        catch { call.reject("No se pudo preparar el archivo."); return }
        let options = PHAssetResourceRequestOptions(); options.isNetworkAccessAllowed = true
        let group = DispatchGroup(), lock = NSLock(); var files: [(Int, URL)] = []
        CocoMediaPressure.change(1)
        for (index, item) in items.enumerated() {
            if veiled {
                // A video cannot be painted: with somebody covered in it, it stays out.
                if item.mediaType == .image {
                    let file = folder.appendingPathComponent("CocoWash-\(index + 1).jpg"); group.enter()
                    painted(item, to: file) { ok in if ok { lock.lock(); files.append((index, file)); lock.unlock() }; group.leave() }
                    continue
                }
                if FaceGuard.shared.said(item) != false { continue }
            }
            let resources = PHAssetResource.assetResources(for: item)
            let kinds: [PHAssetResourceType] = item.mediaType == .video ? [.fullSizeVideo, .video] : [.fullSizePhoto, .photo]
            guard let resource = kinds.lazy.compactMap({ kind in resources.first { $0.type == kind } }).first else { continue }
            let ext = UTType(resource.uniformTypeIdentifier)?.preferredFilenameExtension ?? (item.mediaType == .video ? "mov" : "jpg")
            let file = folder.appendingPathComponent("CocoWash-\(index + 1)").appendingPathExtension(ext)
            group.enter()
            PHAssetResourceManager.default().writeData(for: resource, toFile: file, options: options) { error in
                if error == nil { lock.lock(); files.append((index, file)); lock.unlock() }
                group.leave()
            }
        }
        group.notify(queue: .main) {
            CocoMediaPressure.change(-1)
            Task { @MainActor in
                defer { try? FileManager.default.removeItem(at: folder) }
                let ordered = files.sorted { $0.0 < $1.0 }.map { $0.1 }
                guard !ordered.isEmpty else { call.reject("No se pudo compartir el archivo. Comprueba la conexión e inténtalo de nuevo."); return }
                do { try await Self.presentShare(ordered, from: self.bridge?.viewController); call.resolve() }
                catch { call.reject("No se pudo compartir el archivo. Comprueba la conexión e inténtalo de nuevo.") }
            }
        }
    }

    private func asset(_ call: CAPPluginCall) -> PHAsset? {
        guard let id = call.getString("id"), let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else { call.reject("Este elemento ya no está disponible en Fotos."); return nil }; return item
    }
    @objc func authorize(_ call: CAPPluginCall) {
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { _ in call.resolve(["status": self.status]) }
    }
    /// JS error text from the web layer, for the simulator CI (Release builds do not
    /// forward the WebView console). Bounded, single line, no media or user data;
    /// nothing is written on a device (devLog).
    @objc func diagnostic(_ call: CAPPluginCall) {
        let message = String((call.getString("message") ?? "").prefix(1500)).replacingOccurrences(of: "\n", with: " | ")
        devLog("COCOWASH_JS_ERROR %@", message)
        call.resolve()
    }
    /// Reads the current state without ever showing the system prompt.
    @objc func permissionStatus(_ call: CAPPluginCall) { call.resolve(["status": status]) }
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else { call.reject("No se pudo abrir Ajustes."); return }
            UIApplication.shared.open(url) { opened in opened ? call.resolve() : call.reject("No se pudo abrir Ajustes.") }
        }
    }
    /// Help and privacy pages open in Safari. Only https pages of the CocoWash site.
    @objc func openLink(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw), url.scheme == "https", url.host == "joaquinmino.work" else {
            call.reject("No se pudo abrir el enlace."); return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in opened ? call.resolve() : call.reject("No se pudo abrir el enlace.") }
        }
    }
    @objc func manageLimitedAccess(_ call: CAPPluginCall) {
        guard status == "limited" else { call.resolve(["changed": false]); return }
        DispatchQueue.main.async {
            guard let controller = self.presenter() else { call.reject("No se pudo abrir el selector de Fotos."); return }
            PHPhotoLibrary.shared().presentLimitedLibraryPicker(from: controller) { _ in call.resolve(["changed": true]) }
        }
    }
    /// Short, contextual feedback; the web layer rate-limits repeated calls.
    @objc func haptic(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? "light"
        DispatchQueue.main.async {
            switch kind {
            case "selection": UISelectionFeedbackGenerator().selectionChanged()
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
            case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            case "soft": UIImpactFeedbackGenerator(style: .soft).impactOccurred()
            case "rigid": UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: 0.7)
            default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
            call.resolve()
        }
    }
    /// City/region for an asset's capture location, from Apple's geocoding service
    /// (a network lookup; see the privacy policy). Only coordinates rounded to ~1 km
    /// leave the device, never the photo; absent location resolves {}. The web side
    /// asks only while «Ubicación» is on in Ajustes.
    @objc func place(_ call: CAPPluginCall) {
        guard allowed(call), let item = asset(call) else { return }
        guard let location = item.location else { call.resolve([:]); return }
        let lat = (location.coordinate.latitude * 100).rounded() / 100, lng = (location.coordinate.longitude * 100).rounded() / 100
        let key = "\(lat),\(lng)"
        DispatchQueue.main.async {
            if let cached = self.placeCache[key] { call.resolve(cached); return }
            if let index = self.placeQueue.firstIndex(where: { $0.key == key }) { self.placeQueue[index].calls.append(call); return }
            self.placeQueue.append((key, CLLocation(latitude: lat, longitude: lng), [call]))
            self.nextPlace()
        }
    }
    private func nextPlace() {
        guard !geocoding, !placeQueue.isEmpty else { return }
        geocoding = true
        let job = placeQueue.removeFirst()
        geocoder.reverseGeocodeLocation(job.location, preferredLocale: Locale.current) { placemarks, error in
            DispatchQueue.main.async {
                var result: [String: String] = [:]
                if let mark = placemarks?.first {
                    if let city = mark.locality ?? mark.subAdministrativeArea ?? mark.administrativeArea ?? mark.name ?? mark.ocean { result["locality"] = city }
                    if let region = mark.administrativeArea, region != result["locality"] { result["region"] = region }
                    if let country = mark.country { result["country"] = country }
                    if let code = mark.isoCountryCode { result["countryCode"] = code }
                }
                // Offline/throttled lookups are not cached: a later card may succeed.
                if error == nil { self.placeCache[job.key] = result } else if result.isEmpty { result["retry"] = "1" }
                for call in job.calls { call.resolve(result) }
                // Apple throttles bursts; keep lookups well under its rate limit.
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { self.geocoding = false; self.nextPlace() }
            }
        }
    }
    private func presenter() -> UIViewController? {
        var top = bridge?.viewController
        while let presented = top?.presentedViewController, !presented.isBeingDismissed { top = presented }
        return top
    }
    // R-00 (user, 2026-11-08): returning to the app re-read the whole library every
    // time. Photos itself reports real changes; the web side re-reads only when this
    // counter moved since its last enumeration. Registered once access is granted.
    private let changeLock = NSLock()
    private var changeCount = 0
    private var observingChanges = false
    private func observeLibraryChanges() {
        changeLock.lock(); defer { changeLock.unlock() }
        guard !observingChanges, ["authorized", "limited"].contains(status) else { return }
        observingChanges = true
        PHPhotoLibrary.shared().register(self)
    }
    public func photoLibraryDidChange(_ changeInstance: PHChange) {
        changeLock.lock(); changeCount += 1; changeLock.unlock()
    }
    @objc func libraryVersion(_ call: CAPPluginCall) {
        observeLibraryChanges()
        changeLock.lock(); let version = changeCount, observing = observingChanges; changeLock.unlock()
        call.resolve(observing ? ["version": version] : [:])
    }
    deinit { if observingChanges { PHPhotoLibrary.shared().unregisterChangeObserver(self) } }

    @objc func assets(_ call: CAPPluginCall) {
        devLog("COCOWASH_PHOTOS_REQUEST status=%@", status)
        guard ["authorized", "limited"].contains(status) else { call.resolve(["assets": [], "status": status]); return }
        // Read before enumerating: a change during the fetch moves it past this value.
        observeLibraryChanges()
        changeLock.lock(); let version = changeCount; changeLock.unlock()
        DispatchQueue.global(qos: .userInitiated).async {
            let options = PHFetchOptions()
            // Favourites are listed too, flagged: the web layer keeps them out of the
            // general pile and shows them only in the «Favoritas» set. Deletion still
            // rechecks the flag at the last moment (deleteAssets).
            options.predicate = NSPredicate(format: "(mediaType == %d OR mediaType == %d) AND hidden == NO", PHAssetMediaType.image.rawValue, PHAssetMediaType.video.rawValue)
            options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
            let result = PHAsset.fetchAssets(with: options)
            var items: [[String: Any]] = []
            result.enumerateObjects { item, _, _ in
                let kind = item.mediaType == .video ? "video" : item.mediaSubtypes.contains(.photoLive) ? "live" : "photo"
                items.append(["id": item.localIdentifier, "kind": kind, "date": (item.creationDate?.timeIntervalSince1970 ?? 0) * 1000,
                              "width": item.pixelWidth, "height": item.pixelHeight, "duration": item.duration,
                              "modified": (item.modificationDate?.timeIntervalSince1970 ?? 0) * 1000,
                              "hasLocation": item.location != nil,
                              "favorite": item.isFavorite,
                              "screenshot": item.mediaSubtypes.contains(.photoScreenshot) || item.mediaSubtypes.contains(.videoScreenRecording)])
            }
            // Runtime smoke-test signal: no asset IDs, names, paths or image data.
            devLog("COCOWASH_PHOTOS_READ_OK count=%d status=%@", items.count, self.status)
            call.resolve(["assets": items, "status": self.status, "version": version])
        }
    }
    @objc func thumbnail(_ call: CAPPluginCall) {
        guard allowed(call), let item = asset(call) else { return }
        let token = call.getString("requestId") ?? UUID().uuidString
        guard !token.isEmpty, token.count <= 160 else { call.reject("Identificador de vista previa no válido.", "INVALID_REQUEST"); return }
        // Preview only (card or anchored view, per the quality profile); never the original.
        let size = min(3072, max(200, call.getInt("size") ?? 900))
        // LRU bound for this cache, chosen by the profile (0 = leave as is).
        let cacheLimit = Int64(min(max(call.getInt("cacheBytes") ?? (300 * 1024 * 1024), 1), 600 * 1024 * 1024))
        // «Ahorrar iCloud» (network false): only what is already on the iPhone. When
        // just a smaller local version exists it is returned marked `cloud` and cached
        // apart, so a later download at full preview size is never shadowed by it.
        let network = call.getBool("network") ?? true
        let started = Date()
        let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("ManoThumbnails", isDirectory: true)
        let fingerprint = item.localIdentifier + "-\(size)-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
        // `key`: how the faces in it are covered, if any (FaceGuard); each way is another copy.
        func path(_ key: String, lite: Bool) -> URL {
            let name = fingerprint + (lite ? "-lite" : "") + (key.isEmpty ? "" : "-veil-" + key)
            return folder.appendingPathComponent(SHA256.hash(data: Data(name.utf8)).map { String(format: "%02x", $0) }.joined() + ".jpg")
        }
        thumbnailQueue.async {
            guard self.thumbnailJobs[token] == nil else { call.reject("Esa vista previa ya se está preparando.", "PREPARATION_BUSY"); return }
            let veils = FaceGuard.shared.active
            for lite in [false, true] where !lite || !network {
                // With somebody covered, only a copy of a photo where it is known who is there.
                guard let covers = veils ? FaceGuard.shared.known(item, side: lite ? 0 : size) : [] else { continue }
                let file = path(FaceCover.key(covers), lite: lite)
                if let bytes = self.videoSize(file), bytes > 0 {
                    try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: file.path)
                    if self.thumbnailBudget != cacheLimit {
                        self.thumbnailBudget = cacheLimit
                        self.pruneThumbnails(folder, limit: cacheLimit)
                    }
                    call.resolve(["path": file.path, "cloud": lite]); return
                }
            }
            let job = PreparedThumbnailJob(call: call)
            self.thumbnailJobs[token] = job
            self.beginMediaWork()
            self.armThumbnailTimeout(token, job: job)
            // requestImage produces a video's poster without requesting/exporting
            // its full AVAsset. One final result settles this promise exactly once.
            func request(lite: Bool) {
                let options = PHImageRequestOptions()
                options.isNetworkAccessAllowed = network && !lite
                options.deliveryMode = lite ? .fastFormat : .highQualityFormat; options.resizeMode = .fast
                if network {
                    // Only called while iCloud bytes arrive: the card shows the download.
                    // Bytes arriving also restart the 60 s limit, so a slow download that
                    // keeps moving is not cut off; a stalled one still times out.
                    options.progressHandler = { [weak self, weak job] progress, _, _, _ in
                        guard let self else { return }
                        self.notifyListeners("mediaPreparationProgress", data: ["requestId": token, "phase": "download", "progress": progress])
                        self.thumbnailQueue.async { if let job { job.lastProgress = Date() } }
                    }
                }
                job.photoRequest = self.imageManager.requestImage(for: item, targetSize: CGSize(width: CGFloat(size), height: CGFloat(size)), contentMode: .aspectFit, options: options) { [weak self, weak job] image, info in
                    guard let self, let job else { return }
                    self.thumbnailQueue.async {
                        guard self.thumbnailJobs[token] === job else { return }
                        if !lite, (info?[PHImageResultIsDegradedKey] as? Bool) == true { return }
                        if (info?[PHImageCancelledKey] as? Bool) == true {
                            self.stopThumbnail(token, job: job, message: "Preparación cancelada.", code: "PREPARATION_CANCELLED"); return
                        }
                        // Written and handed over; without `encoded` Photos had nothing, and without `key` it
                        // could not be known who is in it, so it is not shown.
                        func finish(_ encoded: Data?, _ key: String?) {
                            self.thumbnailQueue.async {
                                // Cancelled or timed out while encoding: the call is already settled.
                                guard self.thumbnailJobs[token] === job else { return }
                                guard let key else { self.stopThumbnail(token, job: job, message: "No se pudo mirar quién sale en esta foto.", code: "NOT_LOOKED"); return }
                                guard let data = encoded else {
                                    if !network && !lite { request(lite: true); return }
                                    if network { self.stopThumbnail(token, job: job, message: "No se pudo descargar la vista previa. Comprueba tu conexión a iCloud.", code: "THUMBNAIL_UNAVAILABLE") }
                                    else { self.stopThumbnail(token, job: job, message: "Esta foto está en iCloud y aún no tiene vista previa en el iPhone.", code: "IN_CLOUD") }
                                    return
                                }
                                let file = path(key, lite: lite)
                                do {
                                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                                    try data.write(to: file, options: .atomic)
                                    job.timeout?.cancel(); self.thumbnailJobs.removeValue(forKey: token); self.endMediaWork()
                                    call.resolve(["path": file.path, "cloud": lite])
                                    // Measurement signal for the quality profiles: no ids, names or paths.
                                    devLog("COCOWASH_PREVIEW size=%ld bytes=%ld ms=%ld lite=%d", size, data.count, Int(Date().timeIntervalSince(started) * 1000), lite ? 1 : 0)
                                    self.thumbnailWrites += 1
                                    if self.thumbnailBudget != cacheLimit || self.thumbnailWrites % 16 == 1 {
                                        self.thumbnailBudget = cacheLimit
                                        self.pruneThumbnails(folder, limit: cacheLimit)
                                    }
                                } catch {
                                    self.stopThumbnail(token, job: job, message: "No se pudo guardar la vista previa. Libera espacio y reintenta.", code: "CACHE_WRITE_FAILED")
                                }
                            }
                        }
                        self.encodeQueue.async {
                            guard veils, let image, let upright = FaceGuard.upright(image) else { finish(veils ? nil : image?.jpegData(compressionQuality: 0.88), ""); return }
                            FaceGuard.shared.show(upright, of: item, cancelled: { self.thumbnailQueue.sync { self.thumbnailJobs[token] !== job } }) { shown in
                                finish(shown.flatMap { UIImage(cgImage: $0.image).jpegData(compressionQuality: 0.88) }, shown?.key)
                            }
                        }
                    }
                }
            }
            request(lite: false)
        }
    }
    /// A preview's inactivity limit: 60 s without iCloud progress. One timer per
    /// window; when it fires after recent progress it re-arms for the time left.
    /// Runs on thumbnailQueue.
    private func armThumbnailTimeout(_ token: String, job: PreparedThumbnailJob, after seconds: Double = 60) {
        job.timeout?.cancel()
        let timeout = DispatchWorkItem { [weak self, weak job] in
            guard let self, let job, self.thumbnailJobs[token] === job else { return }
            let idle = Date().timeIntervalSince(job.lastProgress)
            if idle < 60 { self.armThumbnailTimeout(token, job: job, after: 60 - idle); return }
            self.stopThumbnail(token, job: job, message: "La vista previa tardó demasiado. Comprueba iCloud y reintenta.", code: "PREPARATION_TIMEOUT")
        }
        job.timeout = timeout
        thumbnailQueue.asyncAfter(deadline: .now() + seconds, execute: timeout)
    }
    /// «Fototeca» grid: Photos prepares the next tiles in the scroll direction
    /// before they are asked for. Same size, mode and options as the local-only
    /// review/grid request in thumbnail(), so its requests hit this cache. Only
    /// what is already on the iPhone; an empty list stops it (grid closed).
    private let precacheQueue = DispatchQueue(label: "work.joaquin.mano.thumbnail-precache", qos: .utility)
    private var precached: [String: PHAsset] = [:]
    private var precacheSize = 0
    @objc func cacheThumbnails(_ call: CAPPluginCall) {
        guard allowed(call) else { return }
        let size = min(3072, max(200, call.getInt("size") ?? 300))
        // Bounded by decoded memory (some 48 MB), not by a number of photos: LibraryGrid.tsx.
        let ids = Array((call.getArray("ids", String.self) ?? []).prefix(max(24, min(240, 48_000_000 / (size * size * 4)))))
        precacheQueue.async {
            let options = PHImageRequestOptions()
            options.isNetworkAccessAllowed = false; options.deliveryMode = .highQualityFormat; options.resizeMode = .fast
            let target = CGSize(width: CGFloat(size), height: CGFloat(size))
            if size != self.precacheSize, !self.precached.isEmpty {
                self.imageManager.stopCachingImages(for: Array(self.precached.values), targetSize: CGSize(width: CGFloat(self.precacheSize), height: CGFloat(self.precacheSize)), contentMode: .aspectFit, options: options)
                self.precached = [:]
            }
            self.precacheSize = size
            let wanted = Set(ids)
            let gone = self.precached.filter { !wanted.contains($0.key) }
            if !gone.isEmpty {
                self.imageManager.stopCachingImages(for: Array(gone.values), targetSize: target, contentMode: .aspectFit, options: options)
                for key in gone.keys { self.precached.removeValue(forKey: key) }
            }
            let fresh = ids.filter { self.precached[$0] == nil }
            if !fresh.isEmpty {
                let fetched = PHAsset.fetchAssets(withLocalIdentifiers: fresh, options: nil)
                var added: [PHAsset] = []
                fetched.enumerateObjects { asset, _, _ in self.precached[asset.localIdentifier] = asset; added.append(asset) }
                if !added.isEmpty { self.imageManager.startCachingImages(for: added, targetSize: target, contentMode: .aspectFit, options: options) }
            }
            call.resolve(["cached": self.precached.count])
        }
    }
    @objc func cancelThumbnailPreparation(_ call: CAPPluginCall) {
        guard let token = call.getString("requestId") else { call.reject("Falta el identificador de preparación.", "INVALID_REQUEST"); return }
        thumbnailQueue.async {
            guard let job = self.thumbnailJobs[token] else { call.resolve(["cancelled": false]); return }
            self.stopThumbnail(token, job: job, message: "Preparación cancelada.", code: "PREPARATION_CANCELLED")
            call.resolve(["cancelled": true])
        }
    }
    /// Oldest-used first (hits refresh the modification date) until under `limit`.
    /// Runs on thumbnailQueue; the file just written is the newest and stays.
    private func pruneThumbnails(_ folder: URL, limit: Int64) {
        let keys: [URLResourceKey] = [.contentModificationDateKey, .fileSizeKey]
        guard let files = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: keys) else { return }
        var entries = files.compactMap { url -> (url: URL, used: Date, bytes: Int64)? in
            guard let values = try? url.resourceValues(forKeys: Set(keys)) else { return nil }
            return (url, values.contentModificationDate ?? .distantPast, Int64(values.fileSize ?? 0))
        }
        var total = entries.reduce(Int64(0)) { $0 + $1.bytes }
        guard total > limit else { return }
        entries.sort { $0.used < $1.used }
        for entry in entries {
            guard total > limit else { break }
            if (try? FileManager.default.removeItem(at: entry.url)) != nil { total -= entry.bytes }
        }
    }
    private func stopThumbnail(_ token: String, job: PreparedThumbnailJob, message: String, code: String) {
        guard thumbnailJobs[token] === job else { return }
        thumbnailJobs.removeValue(forKey: token); job.timeout?.cancel(); endMediaWork()
        if job.photoRequest != PHInvalidImageRequestID { imageManager.cancelImageRequest(job.photoRequest) }
        job.call.reject(message, code)
    }
    @objc func albums(_ call: CAPPluginCall) {
        guard allowed(call) else { return }
        let result = PHAssetCollection.fetchAssetCollections(with: .album, subtype: .any, options: nil)
        var items: [[String: String]] = []
        result.enumerateObjects { album, _, _ in
            if album.canPerform(.addContent) { items.append(["id": album.localIdentifier, "title": album.localizedTitle ?? "Sin título"]) }
        }
        call.resolve(["albums": items.sorted { ($0["title"] ?? "") < ($1["title"] ?? "") }])
    }
    private func change(_ call: CAPPluginCall, block: @escaping () -> Void, result: [String: Any] = [:]) {
        DispatchQueue.main.async {
            PHPhotoLibrary.shared().performChanges(block) { success, error in
                if success { call.resolve(result) }
                // «No permitir» in Photos' own confirmation (PHPhotosError 3072):
                // a choice, not a failure — the web side keeps the queue quietly.
                else if let error, (error as NSError).domain == PHPhotosErrorDomain, (error as NSError).code == PHPhotosError.Code.userCancelled.rawValue { call.reject("Cancelado", "CANCELLED") }
                else { call.reject(error?.localizedDescription ?? "Fotos no confirmó el cambio. Tu cola se conserva.") }
            }
        }
    }
    @objc func favorite(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self) else { return }
        let value = call.getBool("value") ?? true
        let result = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        var present = Set<String>(); result.enumerateObjects { item, _, _ in present.insert(item.localIdentifier) }
        let missing = ids.filter { !present.contains($0) }
        guard missing.isEmpty || call.getBool("ignoreMissing") == true else { call.reject("Alguna foto ya no está disponible."); return }
        if result.count == 0 { call.resolve(["missing": missing]); return }
        change(call, block: { result.enumerateObjects { item, _, _ in PHAssetChangeRequest(for: item).isFavorite = value } }, result: ["missing": missing])
    }
    @objc func addToAlbum(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self), let albumId = call.getString("albumId"),
              let album = PHAssetCollection.fetchAssetCollections(withLocalIdentifiers: [albumId], options: nil).firstObject else { call.reject("No se encontró el álbum."); return }
        let result = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        guard result.count == ids.count, album.canPerform(.addContent) else { call.reject("No se pueden añadir esos elementos a este álbum."); return }
        change(call, block: { PHAssetCollectionChangeRequest(for: album)?.addAssets(result) })
    }
    @objc func createAlbum(_ call: CAPPluginCall) {
        guard allowed(call) else { return }
        guard let rawTitle = call.getString("title"), let rawIDs = call.getArray("ids", String.self) else {
            call.reject("Escribe un nombre y selecciona las fotos del álbum.", "INVALID_ALBUM_INPUT"); return
        }
        let title = rawTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty, title.count <= 100,
              title.rangeOfCharacter(from: .newlines) == nil,
              !title.unicodeScalars.contains(where: { $0.value < 32 || $0.value == 127 }),
              !rawIDs.isEmpty, rawIDs.count <= 500, rawIDs.allSatisfy({ !$0.isEmpty }) else {
            call.reject("Usa un nombre de 1 a 100 caracteres y selecciona entre 1 y 500 elementos.", "INVALID_ALBUM_INPUT"); return
        }
        let ids = Array(Set(rawIDs))
        let selected = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        guard selected.count == ids.count else {
            call.reject("Alguna foto ya no está disponible. Actualiza tu selección antes de crear el álbum.", "ASSET_UNAVAILABLE"); return
        }
        // Local diagnostics contain no album title, media IDs, paths or content.
        NSLog("COCOWASH_ALBUM_CREATE_BEGIN count=%ld", ids.count)
        DispatchQueue.main.async {
            var albumID: String?
            // Creation and membership are a single PhotoKit transaction: a
            // failed addition must not leave an unexpected empty album behind.
            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCollectionChangeRequest.creationRequestForAssetCollection(withTitle: title)
                request.addAssets(selected)
                albumID = request.placeholderForCreatedAssetCollection.localIdentifier
            }) { success, error in
                guard success, let albumID else {
                    NSLog("COCOWASH_ALBUM_CREATE_FAILED code=%ld", (error as NSError?)?.code ?? -1)
                    call.reject(error?.localizedDescription ?? "Fotos no confirmó la creación del álbum.", "ALBUM_CREATE_FAILED"); return
                }
                call.resolve(["album": ["id": albumID, "title": title], "added": ids.count])
                NSLog("COCOWASH_ALBUM_CREATE_OK count=%ld", ids.count)
            }
        }
    }
    @objc func metadata(_ call: CAPPluginCall) {
        guard allowed(call), let item = asset(call) else { return }
        let includeExif = call.getBool("includeExif") ?? false
        metadataQueue.async {
            let kind = item.mediaType == .video ? "video" : item.mediaSubtypes.contains(.photoLive) ? "live" : "photo"
            var result: [String: Any] = ["id": item.localIdentifier, "kind": kind,
                "width": item.pixelWidth, "height": item.pixelHeight, "duration": item.duration,
                "isFavorite": item.isFavorite, "isHidden": item.isHidden]
            if let date = item.creationDate { result["creationDate"] = date.timeIntervalSince1970 * 1000 }
            if let date = item.modificationDate { result["modified"] = date.timeIntervalSince1970 * 1000 }
            if let location = item.location {
                var coordinates: [String: Double] = ["latitude": location.coordinate.latitude, "longitude": location.coordinate.longitude]
                if location.verticalAccuracy >= 0, location.altitude.isFinite { coordinates["altitude"] = location.altitude }
                result["location"] = coordinates
            }
            // PHAssetResource descriptors expose filename/UTI without fetching
            // their data. Never request cloud bytes here; the weight comes from sizes().
            let resources = PHAssetResource.assetResources(for: item)
            let resource = resources.first { item.mediaType == .video ? $0.type == .video : $0.type == .photo } ?? resources.first
            if let resource {
                result["filename"] = resource.originalFilename
                result["uniformTypeIdentifier"] = resource.uniformTypeIdentifier
            }
            guard item.mediaType == .image else { result["exifStatus"] = "notApplicable"; call.resolve(result); return }
            let key = item.localIdentifier + "-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
            if let cached = self.exifCache[key] {
                result["exifStatus"] = cached.status
                if !cached.fields.isEmpty { result["exif"] = cached.fields }
                self.exifCacheOrder.removeAll { $0 == key }; self.exifCacheOrder.append(key)
                call.resolve(result); return
            }
            guard includeExif else { result["exifStatus"] = "notRequested"; call.resolve(result); return }
            if let job = self.metadataJobs[key] {
                job.waiters.append((call, result)); return
            }
            // Optional details never occupy an unbounded native request queue.
            guard self.metadataJobs.count < 4 else { result["exifStatus"] = "unavailable"; call.resolve(result); return }
            let job = LocalMetadataJob(asset: item, waiter: (call, result))
            self.metadataJobs[key] = job
            let timeout = DispatchWorkItem { [weak self, weak job] in
                guard let self, let job else { return }
                self.finishMetadata(key, job: job, fields: nil)
            }
            job.timeout = timeout
            self.metadataQueue.asyncAfter(deadline: .now() + 5, execute: timeout)
            let options = PHContentEditingInputRequestOptions()
            options.isNetworkAccessAllowed = false
            // Read the original header rather than asking Photos to render an
            // edited full-resolution image. We never write an editing output.
            options.canHandleAdjustmentData = { _ in true }
            job.requestID = item.requestContentEditingInput(with: options) { [weak self, weak job] input, _ in
                guard let self, let job else { return }
                self.metadataQueue.async {
                    guard self.metadataJobs[key] === job else { return }
                    guard let url = input?.fullSizeImageURL, url.isFileURL else {
                        self.finishMetadata(key, job: job, fields: nil); return
                    }
                    self.finishMetadata(key, job: job, fields: self.localExif(url))
                }
            }
        }
    }
    private func finishMetadata(_ key: String, job: LocalMetadataJob, fields: [String: Any]?) {
        guard metadataJobs[key] === job else { return }
        metadataJobs.removeValue(forKey: key); job.timeout?.cancel()
        if let requestID = job.requestID { job.asset.cancelContentEditingInputRequest(requestID) }
        let status = fields == nil ? "unavailable" : fields!.isEmpty ? "absent" : "available"
        // A cloud-only failure is intentionally not cached: a later user action
        // may have made the original local without changing its modification date.
        if let fields {
            exifCache[key] = CachedAssetExif(status: status, fields: fields)
            exifCacheOrder.removeAll { $0 == key }; exifCacheOrder.append(key)
            while exifCacheOrder.count > 256 { exifCache.removeValue(forKey: exifCacheOrder.removeFirst()) }
        }
        for waiter in job.waiters {
            let call = waiter.0
            var result = waiter.1
            result["exifStatus"] = status
            if let fields, !fields.isEmpty { result["exif"] = fields }
            call.resolve(result)
        }
    }
    private func localExif(_ url: URL) -> [String: Any]? {
        let options = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithURL(url as CFURL, options),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, options) as? [String: Any] else { return nil }
        let exif = properties[kCGImagePropertyExifDictionary as String] as? [String: Any] ?? [:]
        let tiff = properties[kCGImagePropertyTIFFDictionary as String] as? [String: Any] ?? [:]
        var fields: [String: Any] = [:]
        for (name, value) in [("cameraMake", tiff[kCGImagePropertyTIFFMake as String]),
                              ("cameraModel", tiff[kCGImagePropertyTIFFModel as String]),
                              ("lensModel", exif[kCGImagePropertyExifLensModel as String]),
                              ("dateTimeOriginal", exif[kCGImagePropertyExifDateTimeOriginal as String])] {
            if let text = value as? String, !text.isEmpty { fields[name] = String(text.prefix(256)) }
        }
        for (name, value) in [("fNumber", exif[kCGImagePropertyExifFNumber as String]),
                              ("exposureTime", exif[kCGImagePropertyExifExposureTime as String]),
                              ("focalLength", exif[kCGImagePropertyExifFocalLength as String]),
                              ("orientation", properties[kCGImagePropertyOrientation as String])] {
            if let number = value as? NSNumber, number.doubleValue.isFinite, number.doubleValue > 0 { fields[name] = number.doubleValue }
        }
        if let values = exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber],
           let iso = values.first, iso.doubleValue.isFinite, iso.doubleValue > 0 { fields["iso"] = iso.doubleValue }
        return fields
    }
    @objc func deleteAssets(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self), !ids.isEmpty else { call.reject("No hay descartes para borrar."); return }
        let fetched = PHAsset.fetchAssets(withLocalIdentifiers: Array(Set(ids)), options: nil)
        // Recheck favorites at the last moment. Photos changed elsewhere remain protected.
        var safe: [PHAsset] = []; var deleted: [String] = []
        fetched.enumerateObjects { item, _, _ in if !item.isFavorite && !item.isHidden { safe.append(item); deleted.append(item.localIdentifier) } }
        guard !safe.isEmpty else { call.reject("No se borró nada: los elementos ya no están disponibles o ahora son favoritos."); return }
        change(call, block: { PHAssetChangeRequest.deleteAssets(safe as NSArray) }, result: ["deleted": deleted])
    }
    @objc func preview(_ call: CAPPluginCall) {
        guard allowed(call), let item = asset(call) else { return }
        // Another player, another window: only what is known to have nobody covered in it.
        if FaceGuard.shared.active, FaceGuard.shared.uncovered != item.localIdentifier, FaceGuard.shared.said(item) != false { rejectVeiled(call); return }
        if item.mediaType == .video {
            // Fullscreen fallback: a prepared local copy starts instantly; otherwise
            // AVFoundation streams/downloads through Photos with its own buffering.
            let present: (AVPlayerItem) -> Void = { playerItem in
                DispatchQueue.main.async {
                    guard let host = self.presenter() else { call.reject("No se pudo abrir el reproductor.", "PLAYBACK_FAILED"); return }
                    let controller = AVPlayerViewController(); controller.player = AVPlayer(playerItem: playerItem)
                    host.present(controller, animated: true) { controller.player?.play(); call.resolve() }
                }
            }
            if let cached = preparedVideoFile(for: item) { present(AVPlayerItem(url: cached)); return }
            let options = PHVideoRequestOptions(); options.isNetworkAccessAllowed = true; options.deliveryMode = .automatic
            imageManager.requestPlayerItem(forVideo: item, options: options) { playerItem, info in
                guard let playerItem else {
                    let offline = (info?[PHImageErrorKey] as? NSError)?.domain == NSURLErrorDomain
                    call.reject(offline ? "Sin conexión con iCloud. Inténtalo con conexión." : "No se pudo abrir el vídeo.", offline ? "VIDEO_DOWNLOAD_FAILED" : "PLAYBACK_FAILED"); return
                }
                present(playerItem)
            }
        } else if item.mediaSubtypes.contains(.photoLive) {
            let options = PHLivePhotoRequestOptions(); options.isNetworkAccessAllowed = true; options.deliveryMode = .highQualityFormat
            imageManager.requestLivePhoto(for: item, targetSize: CGSize(width: 1400, height: 1400), contentMode: .aspectFit, options: options) { photo, info in
                if (info?[PHImageResultIsDegradedKey] as? Bool) == true { return }
                guard let photo else { call.reject("No se pudo descargar la Live Photo desde iCloud."); return }
                DispatchQueue.main.async {
                    let controller = LivePhotoController(photo: photo); self.livePreview = controller
                    guard let host = self.presenter() else { call.reject("No se pudo abrir la Live Photo."); return }
                    host.present(controller, animated: true) { call.resolve() }
                }
            }
        } else { call.resolve() }
    }
    /// Prepare an app-owned local file for <video playsinline>. Photos originals
    /// remain untouched; iCloud is Apple's on-device download, never an upload.
    @objc func prepareVideo(_ call: CAPPluginCall) {
        guard allowed(call), let item = asset(call) else { return }
        guard item.mediaType == .video || item.mediaSubtypes.contains(.photoLive) else { call.reject("Este elemento no es un vídeo.", "NOT_VIDEO"); return }
        guard let token = call.getString("requestId"), !token.isEmpty, token.count <= 160 else {
            call.reject("Falta el identificador de preparación.", "INVALID_REQUEST"); return
        }
        let key = videoKey(item)
        // «Ahorrar iCloud» (network false): a video that is only in iCloud is not
        // downloaded; JS shows its poster, weight and an explicit «Descargar y ver».
        let network = call.getBool("network") ?? true
        videoQueue.async {
            guard self.videoJobs[token] == nil else { call.reject("Ese vídeo ya se está preparando.", "PREPARATION_BUSY"); return }
            if FaceGuard.shared.said(item) == true, FaceGuard.shared.uncovered != item.localIdentifier { self.rejectVeiled(call); return }
            do {
                try FileManager.default.createDirectory(at: self.videoFolder, withIntermediateDirectories: true)
                // A killed app cannot run its cancellation cleanup. Remove only
                // abandoned files in our own cache, never an active job or Photos.
                let activePartials = Set(self.videoJobs.values.compactMap { $0.partial?.path })
                let cachedFiles = try FileManager.default.contentsOfDirectory(at: self.videoFolder, includingPropertiesForKeys: nil)
                for file in cachedFiles where file.lastPathComponent.hasPrefix("partial-") && !activePartials.contains(file.path) {
                    try? FileManager.default.removeItem(at: file)
                }
                if let name = OpenVideos.shared.name(of: key), let open = OpenVideos.shared.asset(named: name), let bytes = self.videoSize(open.url) {
                    self.pinnedVideos[key] = item.localIdentifier
                    self.hand(call, item.localIdentifier, open, ["path": open.url.path, "url": self.streamURL(open: name), "mimeType": self.videoMime((name as NSString).pathExtension), "cached": true, "bytes": bytes]); return
                }
                for ext in ["mp4", "mov", "m4v"] {
                    let file = self.videoFolder.appendingPathComponent(key + "." + ext)
                    if let bytes = self.videoSize(file), bytes > 0 {
                        self.pinnedVideos[key] = item.localIdentifier
                        try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: file.path)
                        devLog("COCOWASH_VIDEO_PREPARED_OK bytes=%lld cached=1", bytes)
                        if item.mediaSubtypes.contains(.photoLive) { devLog("COCOWASH_LIVE_PREPARED_OK bytes=%lld cached=1",bytes) }
                        self.hand(call, item.localIdentifier, AVURLAsset(url: file), ["path": file.path, "url": self.streamURL(file), "mimeType": self.videoMime(ext), "cached": true, "bytes": bytes]); return
                    }
                }
            } catch { call.reject("No hay espacio para preparar el vídeo.", "CACHE_WRITE_FAILED", error); return }
            guard self.videoJobs.count < 2, !self.videoJobs.values.contains(where: { $0.key == key }) else {
                call.reject("Hay otros vídeos preparándose. Reinténtalo en un momento.", "PREPARATION_BUSY"); return
            }
            let job = PreparedVideoJob(token: token, key: key, assetID: item.localIdentifier, call: call)
            self.videoJobs[token] = job
            self.beginMediaWork()
            // Inactivity watchdog, not a fixed deadline: a large iCloud download that
            // keeps progressing is never killed; a stalled one fails clearly.
            self.armVideoWatchdog(job)
            if item.mediaSubtypes.contains(.photoLive) {
                self.prepareLiveMotion(item, network: network, job: job)
                return
            }
            let options = PHVideoRequestOptions()
            options.isNetworkAccessAllowed = network
            options.version = .current
            options.deliveryMode = .highQualityFormat
            options.progressHandler = { [weak self, weak job] progress, error, stop, _ in
                guard let self, let job else { stop.pointee = true; return }
                if job.isCancelled { stop.pointee = true; return }
                self.videoQueue.async { if self.videoJobs[token] === job { self.armVideoWatchdog(job) } }
                self.notifyListeners("mediaPreparationProgress", data: ["requestId": token, "phase": "download", "progress": progress])
            }
            job.photoRequest = self.imageManager.requestAVAsset(forVideo: item, options: options) { [weak self, weak job] asset, audioMix, info in
                guard let self, let job else { return }
                self.videoQueue.async {
                    guard self.videoJobs[token] === job, !job.isCancelled else { return }
                    if (info?[PHImageCancelledKey] as? Bool) == true {
                        self.stopVideo(job, message: "Preparación cancelada.", code: "PREPARATION_CANCELLED"); return
                    }
                    guard let asset else {
                        if !network, (info?[PHImageResultIsInCloudKey] as? Bool) == true {
                            self.stopVideo(job, message: "Este vídeo está en iCloud.", code: "IN_CLOUD"); return
                        }
                        let error = info?[PHImageErrorKey] as? NSError
                        let network = error?.domain == NSURLErrorDomain || (error?.domain.contains("Cloud") ?? false)
                        self.stopVideo(job, message: network ? "No se pudo descargar el vídeo desde iCloud. Comprueba la conexión y reintenta." : "Este vídeo no está disponible ahora mismo.",
                                       code: network ? "VIDEO_DOWNLOAD_FAILED" : "VIDEO_UNAVAILABLE"); return
                    }
                    self.armVideoWatchdog(job)
                    // Keep the AVURLAsset alive while copying: Photos' sandbox extension
                    // for its file URL is tied to that object, not to the URL string.
                    job.source = asset
                    if let local = asset as? AVURLAsset, local.url.isFileURL {
                        self.copyVideo(local, job: job)
                    } else {
                        self.exportVideo(asset, audioMix: audioMix, job: job)
                    }
                }
            }
        }
    }
    /// A Live Photo remains a photo in the library. Only its paired motion is
    /// streamed into our bounded video cache, on explicit play; Photos is never
    /// exported back to or changed. Current edited motion takes precedence.
    private func prepareLiveMotion(_ item: PHAsset, network: Bool, job: PreparedVideoJob) {
        let resources = PHAssetResource.assetResources(for: item)
        guard let resource = resources.first(where: { $0.type == .fullSizePairedVideo }) ?? resources.first(where: { $0.type == .pairedVideo }) else {
            failVideo(job, error: VideoPreparationFailure.unavailable); return
        }
        let suffix = URL(fileURLWithPath: resource.originalFilename).pathExtension.lowercased()
        let ext = ["mp4", "mov", "m4v"].contains(suffix) ? suffix : "mov"
        let partial = videoFolder.appendingPathComponent("partial-" + UUID().uuidString + "." + ext)
        job.partial = partial
        do { try job.openResource(partial) } catch { failVideo(job, error: error); return }
        let options = PHAssetResourceRequestOptions(); options.isNetworkAccessAllowed = network
        options.progressHandler = { [weak self, weak job] progress in
            guard let self, let job, !job.isCancelled else { return }
            self.videoQueue.async { if self.videoJobs[job.token] === job { self.armVideoWatchdog(job) } }
            self.notifyListeners("mediaPreparationProgress", data: ["requestId": job.token, "phase": "download", "progress": progress])
        }
        // Photos supplies both callbacks on a serial queue. Write each chunk
        // synchronously, never accumulate a whole motion file in Data/JS memory.
        var writeError: Error?
        job.resourceRequest = PHAssetResourceManager.default().requestData(for: resource, options: options, dataReceivedHandler: { [weak self, weak job] data in
            guard let self, let job, writeError == nil else { return }
            do {
                try job.appendResource(data)
                self.videoQueue.async { if self.videoJobs[job.token] === job { self.armVideoWatchdog(job) } }
            } catch {
                writeError = error
                self.videoQueue.async { self.failVideo(job, error: error) }
            }
        }, completionHandler: { [weak self, weak job] error in
            guard let self, let job else { return }
            do { try job.closeResource() } catch { if writeError == nil { writeError = error } }
            let failure = writeError ?? error
            self.videoQueue.async {
                guard self.videoJobs[job.token] === job, !job.isCancelled else { return }
                if let failure {
                    let value = failure as NSError
                    if !network, value.domain == PHPhotosErrorDomain, value.code == PHPhotosError.Code.networkAccessRequired.rawValue {
                        self.stopVideo(job, message: "Este vídeo está en iCloud.", code: "IN_CLOUD")
                    } else { self.failVideo(job, error: failure) }
                } else { self.commitVideo(job, ext: ext) }
            }
        })
    }
    @objc func cancelVideoPreparation(_ call: CAPPluginCall) {
        guard let token = call.getString("requestId") else { call.reject("Falta el identificador de preparación.", "INVALID_REQUEST"); return }
        videoQueue.async {
            guard let job = self.videoJobs[token] else { call.resolve(["cancelled": false]); return }
            self.stopVideo(job, message: "Preparación cancelada.", code: "PREPARATION_CANCELLED")
            call.resolve(["cancelled": true])
        }
    }
    /// Call only after the session's video elements have stopped/unmounted. With
    /// ids omitted, release all session pins; supplied ids release a moving window.
    @objc func releasePreparedVideos(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self).map { Set($0) }
        videoQueue.async {
            let keys = self.pinnedVideos.filter { ids == nil || ids!.contains($0.value) }.map { $0.key }
            for key in keys { self.pinnedVideos.removeValue(forKey: key); OpenVideos.shared.close(key) }
            call.resolve(["released": keys.count])
        }
    }
    private func videoKey(_ item: PHAsset) -> String {
        let fingerprint = item.localIdentifier + "-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
        return SHA256.hash(data: Data(fingerprint.utf8)).map { String(format: "%02x", $0) }.joined()
    }
    private func preparedVideoFile(for item: PHAsset) -> URL? {
        let key = videoKey(item)
        return ["mp4", "mov", "m4v"].lazy.map { self.videoFolder.appendingPathComponent(key + "." + $0) }
            .first { (self.videoSize($0) ?? 0) > 0 }
    }
    private func streamURL(_ file: URL) -> String { streamURL(open: file.lastPathComponent) }
    private func streamURL(open name: String) -> String { "\(PreparedVideoStreamHandler.scheme)://localhost/\(name)" }
    /// Called on videoQueue. Restarts the 90 s inactivity window for a live job.
    private func armVideoWatchdog(_ job: PreparedVideoJob) {
        job.timeout?.cancel()
        let timeout = DispatchWorkItem { [weak self, weak job] in
            guard let self, let job else { return }
            self.stopVideo(job, message: "El vídeo dejó de descargarse. Comprueba tu conexión a iCloud y reintenta.", code: "PREPARATION_TIMEOUT")
        }
        job.timeout = timeout
        videoQueue.asyncAfter(deadline: .now() + 90, execute: timeout)
    }
    private func videoSize(_ url: URL) -> Int64? {
        ((try? FileManager.default.attributesOfItem(atPath: url.path)[.size]) as? NSNumber)?.int64Value
    }
    private func videoMime(_ ext: String) -> String { ext == "mov" ? "video/quicktime" : "video/mp4" }
    /// Drops the oldest copies nobody is watching until `bytes` more fit. The limit is ours, not the
    /// person's: what does not fit is still watched, it is never a reason to refuse a video.
    private func makeVideoRoom(_ bytes: Int64) {
        let files = ((try? FileManager.default.contentsOfDirectory(at: videoFolder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [])
            .filter { ["mp4", "mov", "m4v"].contains($0.pathExtension) && !$0.lastPathComponent.hasPrefix("partial-") }
        var total = files.reduce(Int64(0)) { $0 + (videoSize($1) ?? 0) }
        let oldest = files.sorted {
            ((try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) <
            ((try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast)
        }
        for file in oldest where total + bytes > videoCacheLimit {
            guard pinnedVideos[file.deletingPathExtension().lastPathComponent] == nil else { continue }
            let size = videoSize(file) ?? 0
            guard (try? FileManager.default.removeItem(at: file)) != nil else { continue }
            total -= size
        }
    }
    private func stopVideo(_ job: PreparedVideoJob, message: String, code: String) {
        guard videoJobs[job.token] === job else { return }
        job.cancel()
        job.timeout?.cancel()
        videoJobs.removeValue(forKey: job.token)
        endMediaWork()
        if job.photoRequest != PHInvalidImageRequestID { imageManager.cancelImageRequest(job.photoRequest) }
        if let request = job.resourceRequest { PHAssetResourceManager.default().cancelDataRequest(request) }
        job.exporter?.cancelExport()
        job.source = nil
        if let partial = job.partial { try? FileManager.default.removeItem(at: partial) }
        job.call.reject(message, code)
    }
    private func failVideo(_ job: PreparedVideoJob, error: Error) {
        let failure = error as? VideoPreparationFailure
        let message: String
        let code: String
        switch failure {
        case .some(.cancelled): message = "Preparación cancelada."; code = "PREPARATION_CANCELLED"
        case .some(.unavailable): message = "El archivo del vídeo no está disponible. Comprueba iCloud y reintenta."; code = "VIDEO_UNAVAILABLE"
        default: message = "No se pudo guardar el vídeo para reproducirlo. Comprueba el espacio libre y reintenta."; code = "CACHE_WRITE_FAILED"
        }
        stopVideo(job, message: message, code: code)
    }
    /// The big ones: nothing is copied, the player reads Photos' own file. False when it cannot be read.
    private func openVideo(_ source: AVURLAsset, job: PreparedVideoJob) -> Bool {
        let ext = videoExtension(source.url), name = job.key + "." + ext
        guard let bytes = OpenVideos.shared.open(source, as: name) else { return false }
        finishVideo(job)
        devLog("COCOWASH_VIDEO_OPENED_OK bytes=%lld", bytes)
        hand(job.call, job.assetID, source, ["path": source.url.path, "url": streamURL(open: name), "mimeType": videoMime(ext), "cached": false, "bytes": bytes])
        return true
    }
    private func videoExtension(_ url: URL) -> String { ["mp4", "mov", "m4v"].contains(url.pathExtension.lowercased()) ? url.pathExtension.lowercased() : "mov" }
    private func copyVideo(_ original: AVURLAsset, job: PreparedVideoJob) {
        // The direct Photos AVURL is already downloaded. Copy bytes unchanged:
        // no transcoding, full-file Data allocation, or AVAsset export on this path.
        let source = original.url, ext = videoExtension(source)
        let total = Int64((try? source.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0)
        if total > videoCopyLimit, openVideo(original, job: job) { return }
        let partial = videoFolder.appendingPathComponent("partial-" + UUID().uuidString + "." + ext)
        job.partial = partial
        makeVideoRoom(total)
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                guard !job.isCancelled else { throw VideoPreparationFailure.cancelled }
                guard FileManager.default.createFile(atPath: partial.path, contents: nil) else { throw VideoPreparationFailure.writeFailed }
                let input = try FileHandle(forReadingFrom: source)
                defer { try? input.close() }
                let output = try FileHandle(forWritingTo: partial)
                defer { try? output.close() }
                var bytes: Int64 = 0
                while let data = try input.read(upToCount: 1024 * 1024), !data.isEmpty {
                    guard !job.isCancelled else { throw VideoPreparationFailure.cancelled }
                    bytes += Int64(data.count)
                    try output.write(contentsOf: data)
                    if total > 0, bytes % (8 * 1024 * 1024) < 1024 * 1024 {
                        self.notifyListeners("mediaPreparationProgress", data: ["requestId": job.token, "phase": "prepare", "progress": Double(bytes) / Double(total)])
                    }
                }
                try output.synchronize()
                self.videoQueue.async { self.commitVideo(job, ext: ext) }
            } catch {
                try? FileManager.default.removeItem(at: partial)
                self.videoQueue.async {
                    guard self.videoJobs[job.token] === job, !job.isCancelled else { self.failVideo(job, error: error); return }
                    // No room for the copy: watch the original. Not even that (sandbox/format): let
                    // AVFoundation re-export it instead of failing a video Photos can still decode.
                    job.partial = nil
                    if !self.openVideo(original, job: job) { self.exportVideo(original, audioMix: nil, job: job) }
                }
            }
        }
    }
    private func exportVideo(_ asset: AVAsset, audioMix: AVAudioMix?, job: PreparedVideoJob) {
        // Edited/slow-motion assets can be AVComposition rather than AVURLAsset.
        guard let exporter = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality) else {
            stopVideo(job, message: "Este vídeo no se puede preparar. Ábrelo con el reproductor de Fotos.", code: "VIDEO_UNSUPPORTED"); return
        }
        let type: AVFileType = exporter.supportedFileTypes.contains(.mp4) ? .mp4 : .mov
        guard exporter.supportedFileTypes.contains(type) else {
            stopVideo(job, message: "Este formato no permite reproducción integrada.", code: "VIDEO_UNSUPPORTED"); return
        }
        let ext = type == .mp4 ? "mp4" : "mov"
        let partial = videoFolder.appendingPathComponent("partial-" + UUID().uuidString + "." + ext)
        job.partial = partial; job.exporter = exporter
        exporter.outputURL = partial
        exporter.outputFileType = type
        exporter.audioMix = audioMix
        exporter.shouldOptimizeForNetworkUse = true
        // Report real export progress and keep the inactivity watchdog fed while
        // AVFoundation renders (slow-motion/edited compositions can take a while).
        var reported: Float = -1
        let poll = DispatchSource.makeTimerSource(queue: videoQueue)
        poll.schedule(deadline: .now() + 0.5, repeating: 0.5)
        poll.setEventHandler { [weak self, weak job] in
            guard let self, let job, self.videoJobs[job.token] === job else { poll.cancel(); return }
            if exporter.progress > reported + 0.01 {
                reported = exporter.progress; self.armVideoWatchdog(job)
                self.notifyListeners("mediaPreparationProgress", data: ["requestId": job.token, "phase": "prepare", "progress": Double(reported)])
            }
        }
        poll.resume()
        exporter.exportAsynchronously {
            poll.cancel()
            self.videoQueue.async {
                guard self.videoJobs[job.token] === job, !job.isCancelled else { try? FileManager.default.removeItem(at: partial); return }
                guard exporter.status == .completed else {
                    self.stopVideo(job, message: "No se pudo preparar el vídeo editado. Puedes abrirlo con Fotos.", code: "VIDEO_EXPORT_FAILED"); return
                }
                self.commitVideo(job, ext: ext)
            }
        }
    }
    /// With somebody covered, a video is handed over once it is known that they do not come out in it.
    private let watchQueue = DispatchQueue(label: "work.joaquin.mano.video-watch", qos: .userInitiated)
    private func hand(_ call: CAPPluginCall, _ id: String, _ video: AVURLAsset, _ data: [String: Any]) {
        // Nobody is covered, or this one is being seen as it is.
        guard FaceGuard.shared.active, FaceGuard.shared.uncovered != id else { call.resolve(data); return }
        let token = call.getString("requestId")
        watchQueue.async {
            guard let item = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else { self.rejectVeiled(call); return }
            if let token, FaceGuard.shared.said(item) == nil { self.notifyListeners("mediaPreparationProgress", data: ["requestId": token, "phase": "look", "progress": 0]) }
            guard !FaceGuard.shared.hides(item, video) else { self.rejectVeiled(call); return }
            call.resolve(data)
        }
    }
    private func rejectVeiled(_ call: CAPPluginCall) { call.reject("Sale alguien con la cara tapada.", "VEILED") }
    /// Ready to be watched: pinned until the review moves on, and no longer a job.
    private func finishVideo(_ job: PreparedVideoJob) {
        pinnedVideos[job.key] = job.assetID
        job.timeout?.cancel()
        videoJobs.removeValue(forKey: job.token)
        endMediaWork()
    }
    private func commitVideo(_ job: PreparedVideoJob, ext: String) {
        guard let partial = job.partial else { return }
        guard videoJobs[job.token] === job, !job.isCancelled else { try? FileManager.default.removeItem(at: partial); return }
        do {
            let bytes = videoSize(partial) ?? 0
            guard bytes > 0 else { throw VideoPreparationFailure.unavailable }
            makeVideoRoom(bytes)
            let file = videoFolder.appendingPathComponent(job.key + "." + ext)
            if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
            try FileManager.default.moveItem(at: partial, to: file)
            try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: file.path)
            finishVideo(job)
            devLog("COCOWASH_VIDEO_PREPARED_OK bytes=%lld cached=0", bytes)
            if job.resourceRequest != nil { devLog("COCOWASH_LIVE_PREPARED_OK bytes=%lld cached=0",bytes) }
            job.source = nil
            hand(job.call, job.assetID, AVURLAsset(url: file), ["path": file.path, "url": streamURL(file), "mimeType": videoMime(ext), "cached": false, "bytes": bytes])
        } catch { failVideo(job, error: error) }
    }
    @objc func analyze(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self) else { return }
        DispatchQueue.main.async {
            guard !self.analyzing else { call.reject("Ya hay un análisis en curso."); return }; self.analyzing = true
            self.cancelLock.lock(); self.cancelRequested = false; self.cancelLock.unlock()
            self.analysisQueue.async {
                defer { DispatchQueue.main.async { self.analyzing = false } }
                let threshold = Float(min(0.6, max(0.05, call.getDouble("threshold") ?? 0.28)))
                let fetched = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
                var items: [PHAsset] = []; fetched.enumerateObjects { item, _, _ in items.append(item) }
                items.sort { ($0.creationDate ?? .distantPast) < ($1.creationDate ?? .distantPast) }
                var prints: [(index: Int, feature: VNFeaturePrintObservation)] = []; var skipped = 0
                var signatures = SignatureIndex()
                var signatureVisits = 0
                var parent = Array(0..<items.count)
                func root(_ n: Int) -> Int { var k = n; while parent[k] != k { k = parent[k] }; return k }
                // Feature prints persist per item (identifier + edit date) in Caches, so a
                // search that was stopped, or one rerun because the library changed, only
                // computes prints for new or edited items. One small file each: 8 bytes of
                // signature + the archived observation. No image data is stored.
                let printFolder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("ManoPrints", isDirectory: true)
                try? FileManager.default.createDirectory(at: printFolder, withIntermediateDirectories: true)
                var livePrints = Set<String>()
                for (index, item) in items.enumerated() {
                    if self.cancelled() || !self.waitForMedia(cancelled: { self.cancelled() }) { break }
                    autoreleasepool {
                        let key = item.localIdentifier + "-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
                        let name = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() + ".print"
                        let file = printFolder.appendingPathComponent(name)
                        livePrints.insert(name)
                        var cached: (UInt64, VNFeaturePrintObservation)?
                        if let blob = try? Data(contentsOf: file), blob.count > 8,
                           let observation = try? NSKeyedUnarchiver.unarchivedObject(ofClass: VNFeaturePrintObservation.self, from: blob.dropFirst(8)) {
                            let stored = blob.prefix(8).withUnsafeBytes { $0.loadUnaligned(as: UInt64.self) }
                            cached = (stored, observation)
                        }
                        if cached == nil {
                            let options = PHImageRequestOptions(); options.isSynchronous = true; options.isNetworkAccessAllowed = false
                            options.deliveryMode = .highQualityFormat; options.resizeMode = .fast
                            var image: UIImage?
                            self.imageManager.requestImage(for: item, targetSize: CGSize(width: 300, height: 300), contentMode: .aspectFit, options: options) { value, _ in image = value }
                            guard let cgImage = image?.cgImage else { skipped += 1; return }
                            let request = VNGenerateImageFeaturePrintRequest(); request.revision = VNGenerateImageFeaturePrintRequestRevision2
                            guard (try? VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])) != nil,
                                  let observation = request.results?.first as? VNFeaturePrintObservation else { skipped += 1; return }
                            // A coarse luminance signature shortlists cross-date candidates.
                            let computed = self.imageHash(cgImage)
                            cached = (computed, observation)
                            if let archived = try? NSKeyedArchiver.archivedData(withRootObject: observation, requiringSecureCoding: true) {
                                var blob = withUnsafeBytes(of: computed) { Data($0) }
                                blob.append(archived)
                                try? blob.write(to: file, options: .atomic)
                            }
                        }
                        guard let entry = cached else { skipped += 1; return }
                        let (signature, print) = entry
                        do {
                            // Bound expensive Vision comparisons to 64 per image, rather than all prints.
                            // Exact candidates and ties, with bounded reusable distance buckets.
                            let candidates = signatures.nearest(signature)
                            signatureVisits += signatures.visitedNodes
                            var nearest: (Int, Float)?
                            for i in candidates {
                                if self.cancelled() { break }
                                var distance: Float = 1
                                try print.computeDistance(&distance, to: prints[i].feature)
                                if distance < threshold && (nearest == nil || distance < nearest!.1) { nearest = (i, distance) }
                            }
                            if let nearest { parent[index] = root(prints[nearest.0].index) }
                            else { signatures.insert(signature, index: prints.count); prints.append((index, print)) }
                        } catch { skipped += 1 }
                    }
                    if index % 10 == 0 || index == items.count - 1 { self.notifyListeners("analysisProgress", data: ["done": index + 1, "total": items.count]) }
                }
                // A complete pass knows every live print: drop the ones of deleted or
                // edited items so the cache does not grow without bound.
                if !self.cancelled(), let files = try? FileManager.default.contentsOfDirectory(atPath: printFolder.path) {
                    for file in files where !livePrints.contains(file) { try? FileManager.default.removeItem(at: printFolder.appendingPathComponent(file)) }
                }
                var groups: [Int: [String]] = [:]
                devLog("COCOWASH_VISION_CANDIDATES representatives=%ld visits=%ld", prints.count, signatureVisits)
                for i in items.indices { groups[root(i), default: []].append(items[i].localIdentifier) }
                call.resolve(["groups": groups.values.filter { $0.count > 1 }, "skipped": skipped, "cancelled": self.cancelled()])
            }
        }
    }
    /// Weight of each asset's original file when it is on this iPhone, through
    /// public API only (App Store guideline 2.5.1): a video's file from its
    /// AVURLAsset, a photo's full-size file from its content editing input. Nothing
    /// is downloaded: an original that is only in iCloud has no weight yet and is
    /// asked again on a later call. Live Photo motion and edit sidecars are not
    /// counted, so the figure never overstates what deleting frees.
    @objc func sizes(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self) else { return }
        sizeQueue.async {
            var cache = self.sizeCache ?? self.loadCache("ManoSizes.json"); var changed = false
            let fetched = PHAsset.fetchAssets(withLocalIdentifiers: Array(ids.prefix(400)), options: nil)
            var result: [String: Int] = [:]
            fetched.enumerateObjects { item, _, _ in
                _ = self.waitForMedia()
                let key = item.localIdentifier + "-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
                if let cached = cache[key] as? Int { result[item.localIdentifier] = cached; return }
                guard let bytes = self.localFileSize(item), bytes > 0 else { return }
                cache[key] = bytes; result[item.localIdentifier] = bytes; changed = true
            }
            self.sizeCache = cache
            // The file holds the whole library: write it at most every 20 s, and on
            // the caller's last chunk (`flush`), not after every chunk.
            if changed, call.getBool("flush") == true || Date().timeIntervalSince(self.sizeSavedAt) > 20 {
                self.saveCache(cache, "ManoSizes.json"); self.sizeSavedAt = Date()
            }
            call.resolve(["sizes": result])
        }
    }
    /// Called on sizeQueue (never main: PhotoKit answers editing input on main).
    /// Waits at most 10 s for one local-only PhotoKit answer.
    private func localFileSize(_ item: PHAsset) -> Int? {
        let done = DispatchSemaphore(value: 0)
        var file: URL?
        if item.mediaType == .video {
            let options = PHVideoRequestOptions()
            options.isNetworkAccessAllowed = false; options.version = .original; options.deliveryMode = .highQualityFormat
            _ = imageManager.requestAVAsset(forVideo: item, options: options) { asset, _, _ in
                file = (asset as? AVURLAsset)?.url; done.signal()
            }
        } else {
            let options = PHContentEditingInputRequestOptions()
            options.isNetworkAccessAllowed = false
            _ = item.requestContentEditingInput(with: options) { input, _ in
                file = input?.fullSizeImageURL; done.signal()
            }
        }
        guard done.wait(timeout: .now() + 10) == .success, let file, file.isFileURL else { return nil }
        return (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
    }
    /// Signals for the clean-up filters from a small preview that is already on the
    /// iPhone (never downloaded or uploaded): recognised text coverage and lines,
    /// faces, sharpness (Laplacian variance) and brightness, plus Apple's aesthetics
    /// score and «utility» flag on iOS 18+. JS decides the categories from these.
    /// 1.4: also what is in the photo (`labels`). Entries measured before have none and are
    /// returned as they are; with `contents` only that part is added to them, and videos are
    /// looked at too (their first frame: labels and faces, nothing else).
    @objc func classify(_ call: CAPPluginCall) {
        guard allowed(call), let ids = call.getArray("ids", String.self) else { return }
        let contents = call.getBool("contents") == true
        classifyQueue.async {
            // Reset here, in queue order: a cancel sent for the chunk still running
            // must stop that chunk, not be cleared by the call queued behind it.
            self.classifyLock.lock(); self.classifyCancelled = false; self.classifyLock.unlock()
            var cache = self.insightCache ?? self.loadCache("ManoInsights.json"); var changed = false
            let fetched = PHAsset.fetchAssets(withLocalIdentifiers: Array(ids.prefix(400)), options: nil)
            var results: [String: Any] = [:]; var skipped = 0
            fetched.enumerateObjects { item, _, stop in
                if self.classifyStopped() || !self.waitForMedia(cancelled: { self.classifyStopped() }) { stop.pointee = true; return }
                guard item.mediaType == .image || contents else { return }
                let key = item.localIdentifier + "-\(item.modificationDate?.timeIntervalSince1970 ?? 0)"
                let known = cache[key] as? [String: Any]
                if let known, !contents || known["labels"] != nil { results[item.localIdentifier] = known; return }
                autoreleasepool {
                    var image: UIImage?
                    for mode in [PHImageRequestOptionsDeliveryMode.highQualityFormat, .fastFormat] where image == nil {
                        let options = PHImageRequestOptions(); options.isSynchronous = true; options.isNetworkAccessAllowed = false
                        options.deliveryMode = mode; options.resizeMode = .fast
                        self.imageManager.requestImage(for: item, targetSize: CGSize(width: 512, height: 512), contentMode: .aspectFit, options: options) { value, _ in image = value }
                    }
                    guard let cgImage = image?.cgImage else { skipped += 1; return }
                    // What was already measured stays; a video only gets what is in its frame.
                    let measured: [String: Any]?
                    if let known { measured = known } else if item.mediaType == .video { measured = ["faces": self.faces(cgImage)] } else { measured = self.insights(cgImage) }
                    guard var metrics = measured else { skipped += 1; return }
                    if let labels = self.labels(cgImage) { metrics["labels"] = labels }
                    cache[key] = metrics; results[item.localIdentifier] = metrics; changed = true
                }
            }
            self.insightCache = cache
            if changed, call.getBool("flush") == true || self.classifyStopped() || Date().timeIntervalSince(self.insightSavedAt) > 20 {
                self.saveCache(cache, "ManoInsights.json"); self.insightSavedAt = Date()
            }
            call.resolve(["results": results, "skipped": skipped, "cancelled": self.classifyStopped()])
        }
    }
    /// What Vision recognises, in its own words (1303 of them; concepts.ts gathers them). Only
    /// the ones it is fairly sure of. Dogs and cats have a detector of their own, which finds
    /// them when they are not the subject of the photo.
    private func labels(_ image: CGImage) -> [String]? {
        let scene = VNClassifyImageRequest(), animals = VNRecognizeAnimalsRequest()
        guard (try? VNImageRequestHandler(cgImage: image, options: [:]).perform([scene])) != nil else { return nil }
        var labels = Set((scene.results ?? []).filter { $0.hasMinimumRecall(0.01, forPrecision: 0.8) }.map { $0.identifier })
        // Separate: hardware without it only loses this part.
        if (try? VNImageRequestHandler(cgImage: image, options: [:]).perform([animals])) != nil {
            for animal in animals.results ?? [] { for label in animal.labels where label.confidence >= 0.7 { labels.insert(label.identifier.lowercased()) } }
        }
        return labels.sorted()
    }
    private func faces(_ image: CGImage) -> Int {
        let request = VNDetectFaceRectanglesRequest()
        try? VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
        return request.results?.count ?? 0
    }
    private func insights(_ image: CGImage) -> [String: Any]? {
        let text = VNRecognizeTextRequest(); text.recognitionLevel = .fast; text.usesLanguageCorrection = false
        let faces = VNDetectFaceRectanglesRequest()
        do { try VNImageRequestHandler(cgImage: image, options: [:]).perform([text, faces]) } catch { return nil }
        var coverage = 0.0, lines = 0
        for observation in text.results ?? [] where (observation.topCandidates(1).first?.confidence ?? 0) >= 0.3 {
            coverage += Double(observation.boundingBox.width * observation.boundingBox.height); lines += 1
        }
        let (sharp, luma) = sharpness(image)
        var result: [String: Any] = ["text": min(1, coverage), "lines": lines, "faces": faces.results?.count ?? 0, "sharp": sharp, "luma": luma]
        if #available(iOS 18.0, *) {
            // Separate: unsupported hardware (e.g. some simulators) only loses the score.
            let aesthetics = VNCalculateImageAestheticsScoresRequest()
            if (try? VNImageRequestHandler(cgImage: image, options: [:]).perform([aesthetics])) != nil, let score = aesthetics.results?.first {
                result["score"] = Double(score.overallScore); result["utility"] = score.isUtility
            }
        }
        return result
    }
    /// Variance of the Laplacian on a 256 px grey copy (low = blurred) and mean
    /// brightness 0–1 (very low = too dark).
    private func sharpness(_ image: CGImage) -> (Double, Double) {
        let width = 256, height = max(3, min(512, Int(Double(image.height) / Double(max(1, image.width)) * 256)))
        var pixels = [UInt8](repeating: 0, count: width * height)
        let drawn: Bool = pixels.withUnsafeMutableBytes { buffer in
            guard let context = CGContext(data: buffer.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                          bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
            context.interpolationQuality = .medium
            context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
            return true
        }
        guard drawn else { return (0, 0) }
        var sum = 0.0, squares = 0.0, count = 0.0, light = 0.0
        for value in pixels { light += Double(value) }
        for y in 1..<(height - 1) { for x in 1..<(width - 1) {
            let i = y * width + x
            let v = 4 * Double(pixels[i]) - Double(pixels[i - 1]) - Double(pixels[i + 1]) - Double(pixels[i - width]) - Double(pixels[i + width])
            sum += v; squares += v * v; count += 1
        } }
        let mean = sum / max(1, count)
        return (squares / max(1, count) - mean * mean, light / Double(pixels.count) / 255)
    }
    private func cacheFile(_ name: String) -> URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent(name)
    }
    private func loadCache(_ name: String) -> [String: Any] {
        guard let data = try? Data(contentsOf: cacheFile(name)),
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
        return value
    }
    private func saveCache(_ cache: [String: Any], _ name: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: cache) else { return }
        try? data.write(to: cacheFile(name), options: .atomic)
    }
    private func imageHash(_ image: CGImage) -> UInt64 {
        var pixels = [UInt8](repeating: 0, count: 72)
        return pixels.withUnsafeMutableBytes { buffer in
            guard let context = CGContext(data: buffer.baseAddress, width: 9, height: 8, bitsPerComponent: 8,
                                          bytesPerRow: 9, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return 0 }
            context.interpolationQuality = .low
            context.draw(image, in: CGRect(x: 0, y: 0, width: 9, height: 8))
            var hash: UInt64 = 0
            for y in 0..<8 { for x in 0..<8 {
                if buffer[y * 9 + x] > buffer[y * 9 + x + 1] { hash |= UInt64(1) << (y * 8 + x) }
            } }
            return hash
        }
    }
}

private enum VideoPreparationFailure: Error { case cancelled, writeFailed, unavailable }

private struct CachedAssetExif {
    let status: String
    let fields: [String: Any]
}

private final class LocalMetadataJob {
    let asset: PHAsset
    var waiters: [(CAPPluginCall, [String: Any])]
    var requestID: PHContentEditingInputRequestID?
    var timeout: DispatchWorkItem?
    init(asset: PHAsset, waiter: (CAPPluginCall, [String: Any])) { self.asset = asset; self.waiters = [waiter] }
}

private final class PreparedThumbnailJob {
    let call: CAPPluginCall
    var photoRequest: PHImageRequestID = PHInvalidImageRequestID
    var timeout: DispatchWorkItem?
    /// Last iCloud progress (or creation); read and written on thumbnailQueue.
    var lastProgress = Date()
    init(call: CAPPluginCall) { self.call = call }
}

private final class PreparedVideoJob {
    let token: String
    let key: String
    let assetID: String
    let call: CAPPluginCall
    var photoRequest: PHImageRequestID = PHInvalidImageRequestID
    var resourceRequest: PHAssetResourceDataRequestID?
    var exporter: AVAssetExportSession?
    var source: AVAsset?
    var partial: URL?
    var timeout: DispatchWorkItem?
    private let lock = NSLock()
    private var cancellation = false
    private var resourceFile: FileHandle?
    var isCancelled: Bool { lock.lock(); defer { lock.unlock() }; return cancellation }
    func cancel() { lock.lock(); cancellation = true; try? resourceFile?.close(); resourceFile = nil; lock.unlock() }
    func openResource(_ url: URL) throws {
        lock.lock(); defer { lock.unlock() }
        guard !cancellation, FileManager.default.createFile(atPath: url.path, contents: nil) else { throw VideoPreparationFailure.writeFailed }
        resourceFile = try FileHandle(forWritingTo: url)
    }
    func appendResource(_ data: Data) throws {
        lock.lock(); defer { lock.unlock() }
        guard !cancellation, let resourceFile else { throw VideoPreparationFailure.cancelled }
        try resourceFile.write(contentsOf: data)
    }
    func closeResource() throws {
        lock.lock(); defer { lock.unlock() }
        guard let file = resourceFile else { return }
        resourceFile = nil; defer { try? file.close() }; try file.synchronize()
    }
    init(token: String, key: String, assetID: String, call: CAPPluginCall) {
        self.token = token; self.key = key; self.assetID = assetID; self.call = call
    }
}

final class LivePhotoController: UIViewController {
    private let photo: PHLivePhoto
    init(photo: PHLivePhoto) { self.photo = photo; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }
    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .black
        let live = PHLivePhotoView(); live.livePhoto = photo; live.contentMode = .scaleAspectFit; live.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(live)
        NSLayoutConstraint.activate([live.leadingAnchor.constraint(equalTo: view.leadingAnchor), live.trailingAnchor.constraint(equalTo: view.trailingAnchor), live.topAnchor.constraint(equalTo: view.topAnchor), live.bottomAnchor.constraint(equalTo: view.bottomAnchor)])
        let close = UIButton(type: .system); close.setTitle(Bundle.main.localizedString(forKey: "CocoWashClose", value: "Close", table: "InfoPlist"), for: .normal); close.tintColor = .white; close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(done), for: .touchUpInside); view.addSubview(close)
        NSLayoutConstraint.activate([close.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12), close.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -20), close.heightAnchor.constraint(equalToConstant: 44)])
        live.startPlayback(with: .full)
    }
    @objc private func done() { dismiss(animated: true) }
}
