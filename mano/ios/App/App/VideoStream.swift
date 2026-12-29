import AVFoundation
import WebKit

/// App-owned cache folder for prepared review videos (never Photos originals).
let preparedVideoFolder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("MemSwipeVideos", isDirectory: true)

/// Videos too big to copy, read where Photos keeps them. The right to read that file lasts exactly as
/// long as the AVURLAsset Photos handed over, so the asset itself is held until the review moves on.
/// The file is only ever opened for reading.
final class OpenVideos {
    static let shared = OpenVideos()
    private let lock = NSLock()
    private var assets: [String: AVURLAsset] = [:]
    /// Nil when the file cannot be read from here: the caller prepares its own copy instead.
    func open(_ asset: AVURLAsset, as name: String) -> Int64? {
        guard asset.url.isFileURL, let handle = try? FileHandle(forReadingFrom: asset.url) else { return nil }
        defer { try? handle.close() }
        guard let size = try? handle.seekToEnd(), size > 0, (try? handle.seek(toOffset: 0)) != nil,
              let start = try? handle.read(upToCount: 16), !start.isEmpty else { return nil }
        lock.lock(); assets[name] = asset; lock.unlock()
        return Int64(size)
    }
    func asset(named name: String) -> AVURLAsset? { lock.lock(); defer { lock.unlock() }; return assets[name] }
    func name(of key: String) -> String? { lock.lock(); defer { lock.unlock() }; return assets.keys.first { $0.hasPrefix(key + ".") } }
    func close(_ key: String) { lock.lock(); assets = assets.filter { !$0.key.hasPrefix(key + ".") }; lock.unlock() }
}

/// Serves finished files from `preparedVideoFolder`, and the big ones of `OpenVideos`, in bounded chunks
/// with correct 206 range semantics. Every WKURLSchemeTask call happens on the main thread and never
/// after WebKit stopped the task (that raises an exception).
final class PreparedVideoStreamHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "cocowash-media"
    private let readQueue = DispatchQueue(label: "work.joaquin.mano.video-stream", qos: .userInitiated)
    private var active = Set<ObjectIdentifier>()
    private let chunk = 512 * 1024
    /// WebKit asks for «everything from here on» and keeps in memory whatever it is given. It gets one
    /// piece per request and asks for the next: a video of several GB never sits in memory whole.
    private let piece: Int
    init(piece: Int = 16 * 1024 * 1024) { self.piece = piece; super.init() }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        active.insert(id)
        guard let url = task.request.url,
              url.lastPathComponent.range(of: "^[0-9a-f]{64}\\.(mp4|mov|m4v)$", options: .regularExpression) != nil else {
            fail(task, URLError(.badURL)); return
        }
        // Held through the read: releasing it ends the right to read the file.
        let original = OpenVideos.shared.asset(named: url.lastPathComponent)
        let file = original?.url ?? preparedVideoFolder.appendingPathComponent(url.lastPathComponent)
        let range = task.request.value(forHTTPHeaderField: "Range")
        readQueue.async {
            defer { withExtendedLifetime(original) {} }
            guard let handle = try? FileHandle(forReadingFrom: file) else {
                DispatchQueue.main.async { self.fail(task, URLError(.fileDoesNotExist)) }; return
            }
            defer { try? handle.close() }
            guard let end = try? handle.seekToEnd(), end > 0 else {
                DispatchQueue.main.async { self.fail(task, URLError(.fileDoesNotExist)) }; return
            }
            let size = Int(end)
            guard let parsed = VideoByteRange.parse(range, size: size)?.limited(to: self.piece) else {
                DispatchQueue.main.async {
                    guard self.active.contains(id) else { return }
                    guard let response = HTTPURLResponse(url: url, statusCode: 416, httpVersion: "HTTP/1.1", headerFields: ["Content-Range": "bytes */\(size)"]) else { self.fail(task, URLError(.badServerResponse)); return }
                    task.didReceive(response); task.didFinish(); self.active.remove(id)
                }
                return
            }
            let lower = parsed.lower, upper = parsed.upper
            var headers = ["Content-Type": url.pathExtension == "mov" ? "video/quicktime" : "video/mp4",
                           "Accept-Ranges": "bytes", "Content-Length": String(parsed.length), "Cache-Control": "no-cache"]
            if parsed.partial { headers["Content-Range"] = "bytes \(lower)-\(upper)/\(size)" }
            guard let response = HTTPURLResponse(url: url, statusCode: parsed.partial ? 206 : 200, httpVersion: "HTTP/1.1", headerFields: headers) else {
                DispatchQueue.main.async { self.fail(task, URLError(.badServerResponse)) }; return
            }
            var alive = DispatchQueue.main.sync { () -> Bool in
                guard self.active.contains(id) else { return false }
                task.didReceive(response); return true
            }
            var offset = lower
            do { try handle.seek(toOffset: UInt64(lower)) } catch { alive = false }
            while alive && offset <= upper {
                let data = autoreleasepool { (try? handle.read(upToCount: min(self.chunk, upper - offset + 1))) ?? Data() }
                if data.isEmpty { break }
                offset += data.count
                alive = DispatchQueue.main.sync { () -> Bool in
                    guard self.active.contains(id) else { return false }
                    task.didReceive(data); return true
                }
            }
            DispatchQueue.main.async {
                guard self.active.contains(id) else { return }
                self.active.remove(id)
                if offset > upper { task.didFinish() } else { task.didFailWithError(URLError(.cannotDecodeContentData)) }
            }
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { active.remove(ObjectIdentifier(task)) }
    private func fail(_ task: WKURLSchemeTask, _ error: Error) {
        let id = ObjectIdentifier(task)
        guard active.contains(id) else { return }
        active.remove(id); task.didFailWithError(error)
    }
}
