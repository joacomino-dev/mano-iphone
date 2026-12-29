// Does a video of several GB play in the app's web view without filling the memory? A Mac answers it with
// the app's own server of videos (VideoStream.swift) and an invented video: no photo or video of anyone.
//   video-bench make big.mov 3        an invented video of 3 GB
//   video-bench play big.mov 16 25    25 s of it in answers of 16 MB (0: without a limit), then a jump near the end
import AVFoundation
import AppKit
import WebKit

setvbuf(stdout, nil, _IOLBF, 0)
let args = CommandLine.arguments, big = URL(fileURLWithPath: args[2])

func make(_ target: Double) async throws {
    let seed = big.deletingLastPathComponent().appendingPathComponent("seed.mov")
    for file in [seed, big] { try? FileManager.default.removeItem(at: file) }
    let size = (w: 1280, h: 720), writer = try AVAssetWriter(outputURL: seed, fileType: .mov)
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: size.w, AVVideoHeightKey: size.h,
        AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 80_000_000, AVVideoMaxKeyFrameIntervalKey: 30, AVVideoAllowFrameReorderingKey: false]])
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: size.w, kCVPixelBufferHeightKey as String: size.h])
    writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
    for frame in 0..<150 {
        while !input.isReadyForMoreMediaData { try await Task.sleep(nanoseconds: 5_000_000) }
        var buffer: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
        CVPixelBufferLockBaseAddress(buffer!, []); arc4random_buf(CVPixelBufferGetBaseAddress(buffer!)!, CVPixelBufferGetDataSize(buffer!)); CVPixelBufferUnlockBaseAddress(buffer!, [])
        guard adaptor.append(buffer!, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: 30)) else { throw writer.error! }
    }
    input.markAsFinished(); await writer.finishWriting()
    let one = AVURLAsset(url: seed), length = try await one.load(.duration)
    let bytes = Double((try seed.resourceValues(forKeys: [.fileSizeKey])).fileSize!), composition = AVMutableComposition()
    for _ in 0..<Int((target * 1e9 / bytes).rounded(.up)) { try await composition.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: one, at: composition.duration) }
    let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough)!
    export.outputURL = big; export.outputFileType = .mov
    await export.export(); guard export.status == .completed else { throw export.error! }
    try FileManager.default.removeItem(at: seed)
    print("made \((try big.resourceValues(forKeys: [.fileSizeKey])).fileSize! / 1_000_000) MB, \(Int(composition.duration.seconds)) s, \(Int(bytes * 8 / length.seconds / 1e6)) Mbps")
}

/// The app's server, counting what it is asked for.
final class Counted: NSObject, WKURLSchemeHandler {
    let server: PreparedVideoStreamHandler; var asked: [String] = []
    init(_ piece: Int) { server = PreparedVideoStreamHandler(piece: piece) }
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) { asked.append(task.request.value(forHTTPHeaderField: "Range") ?? "whole"); server.webView(view, start: task) }
    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) { server.webView(view, stop: task) }
}
/// Resident memory of WebKit's processes and ours, in MB.
func memory() -> Int {
    let ps = Process(), pipe = Pipe(); ps.executableURL = URL(fileURLWithPath: "/bin/ps"); ps.arguments = ["-axo", "rss=,command="]; ps.standardOutput = pipe
    try? ps.run(); let text = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    return text.split(separator: "\n").filter { $0.contains("com.apple.WebKit") || $0.contains("video-bench") }.reduce(0) { $0 + (Int($1.split(separator: " ").first ?? "") ?? 0) } / 1024
}

if args[1] == "make" {
    Task { do { try await make(Double(args[3])!); exit(0) } catch { print("FAIL \(error)"); exit(1) } }
    dispatchMain()
}
let piece = Int(args[3])! * 1024 * 1024, seconds = Int(args[4])!, name = String(repeating: "a", count: 64) + ".mov"
guard let bytes = OpenVideos.shared.open(AVURLAsset(url: big), as: name) else { fatalError("cannot read the video") }
let app = NSApplication.shared; app.setActivationPolicy(.regular)
let counted = Counted(piece == 0 ? Int.max : piece), settings = WKWebViewConfiguration()
settings.mediaTypesRequiringUserActionForPlayback = []; settings.setURLSchemeHandler(counted, forURLScheme: PreparedVideoStreamHandler.scheme)
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 640, height: 360), configuration: settings)
let window = NSWindow(contentRect: view.frame, styleMask: [.titled], backing: .buffered, defer: false)
window.contentView = view; window.makeKeyAndOrderFront(nil); app.activate(ignoringOtherApps: true)
view.loadHTMLString("<video id=v muted autoplay playsinline style='width:100%' src='\(PreparedVideoStreamHandler.scheme)://localhost/\(name)'></video>", baseURL: nil)
var tick = 0, peak = 0, before = 0.0, jumped = 0.0, played = 0.0
Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
    tick += 1; let now = memory(); peak = max(peak, now); let turn = tick
    view.evaluateJavaScript("(()=>{const v=document.getElementById('v');return [v.currentTime,v.duration||0,v.readyState,v.buffered.length?v.buffered.end(v.buffered.length-1):0,v.error?v.error.code:0]})()") { value, error in
        guard let v = value as? [Double] else { print("no answer: \(String(describing: error))"); if turn > 10 { print("FAIL the page died"); exit(1) }; return }
        print(String(format: "%3d s  at %.1f of %.0f  ready %.0f  loaded to %.0f  error %.0f  memory %d MB  requests %d", turn, v[0], v[1], v[2], v[3], v[4], now, counted.asked.count))
        if turn == seconds { before = v[0]; jumped = v[1] * 0.9; view.evaluateJavaScript("document.getElementById('v').currentTime=\(jumped)") }
        if turn == seconds + 10 {
            played = v[0] - jumped
            print("asked: \(counted.asked.prefix(12).joined(separator: " ")) … \(counted.asked.suffix(4).joined(separator: " "))")
            let good = before > Double(seconds) * 0.5 && played > 3 && v[4] == 0
            print("\(good ? "PASS" : "FAIL") \(bytes / 1_000_000) MB in answers of \(piece == 0 ? "any size" : "\(piece / 1_048_576) MB"): played \(String(format: "%.1f", before)) s, after the jump \(String(format: "%.1f", played)) s, peak memory \(peak) MB")
            exit(good ? 0 : 1)
        }
    }
}
app.run()
