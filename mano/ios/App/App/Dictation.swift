import AVFoundation
import Foundation
#if canImport(Speech)
import Speech
#endif
import UIKit

/// «Pídelo con tus palabras», out loud: the voice becomes text on the iPhone (SpeechAnalyzer,
/// iOS 26). Apple's transcriber modules do not send the audio anywhere, it is never written to a
/// file, and the microphone is open only while the button is on. Only the microphone permission is
/// asked for, and only when the button is touched; the older recogniser, which can use Apple's
/// servers, is not used.
@MainActor
final class Dictation {
    enum Outcome: String { case listening, denied, unsupported, failed }
    typealias Report = @MainActor (_ state: String, _ text: String?) -> Void
    /// A phrase, not a speech: closed by itself after this long whatever happens.
    static let longest: TimeInterval = 30

    private var closing: (@MainActor () async -> Void)?
    private var turn = 0
    private var watch: [NSObjectProtocol] = []
    private var limit: Task<Void, Never>?

    static func available(language: String) async -> Bool {
        #if canImport(Speech)
        guard #available(iOS 26.0, *) else { return false }
        return await Ear.hearing(language) != nil
        #else
        return false
        #endif
    }

    func start(language: String, report: @escaping Report) async -> Outcome {
        #if canImport(Speech)
        guard #available(iOS 26.0, *) else { return .unsupported }
        await stop(cancel: true)
        turn += 1
        let mine = turn
        guard let ear = await Ear.hearing(language) else { return .unsupported }
        guard await AVAudioApplication.requestRecordPermission() else { return .denied }
        do {
            // The language comes from Apple once and stays in the system, shared by every app.
            if let request = try await AssetInventory.assetInstallationRequest(supporting: [ear.module]) {
                guard mine == turn else { return .failed }
                report("downloading", nil)
                try await request.downloadAndInstall()
            }
            guard mine == turn, let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [ear.module]) else { return .failed }
            let analyzer = SpeechAnalyzer(modules: [ear.module])
            let (sound, builder) = AsyncStream.makeStream(of: AnalyzerInput.self)
            let microphone = Microphone()
            let phrase = Phrase { [weak self] text in if mine == self?.turn { report("text", text) } }
            let words = Task { try? await ear.listen(phrase) }
            closing = { [weak self] in
                microphone.close()
                builder.finish()
                guard let self else { return }
                guard mine == self.turn else { words.cancel(); await analyzer.cancelAndFinishNow(); return }
                try? await analyzer.finalizeAndFinishThroughEndOfInput()
                _ = await words.value
            }
            try await analyzer.start(inputSequence: sound)
            guard mine == turn else { builder.finish(); await analyzer.cancelAndFinishNow(); return .failed }
            try microphone.open(for: format) { builder.yield(AnalyzerInput(buffer: $0)) }
            finishWhenLeft(report: report)
            return .listening
        } catch {
            await stop(cancel: true)
            return .failed
        }
        #else
        return .unsupported
        #endif
    }

    /// The last words arrive before this returns; with `cancel`, none does.
    func stop(cancel: Bool) async {
        if cancel { turn += 1 }
        limit?.cancel(); limit = nil
        watch.forEach { NotificationCenter.default.removeObserver($0) }; watch = []
        let close = closing; closing = nil
        await close?()
    }

    /// A call, another app or the time limit: closed as if the button had been touched.
    private func finishWhenLeft(report: @escaping Report) {
        let mine = turn
        let end: @MainActor @Sendable () async -> Void = { [weak self] in
            guard let self, mine == self.turn, self.closing != nil else { return }
            await self.stop(cancel: false)
            report("ended", nil)
        }
        for name in [AVAudioSession.interruptionNotification, UIApplication.willResignActiveNotification] {
            watch.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in Task { @MainActor in await end() } })
        }
        limit = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(Dictation.longest * 1_000_000_000))
            // In a task of its own: closing cancels this one, and the last words would be lost.
            if !Task.isCancelled { Task { @MainActor in await end() } }
        }
    }
}

/// What has been heard so far: what is settled stays, and the rest is said again, better, until it
/// settles too.
@MainActor
private final class Phrase {
    private var settled = ""
    private let use: @MainActor (String) -> Void
    init(_ use: @escaping @MainActor (String) -> Void) { self.use = use }
    func hear(_ text: String, settles: Bool) {
        use(settled + text)
        if settles { settled += text }
    }
}

/// The microphone, converted to what the analyzer asks for (it does no conversion of its own).
private final class Microphone: @unchecked Sendable {
    private let engine = AVAudioEngine()
    private var before: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
    private var tapped = false

    struct Unavailable: Error {}

    func open(for format: AVAudioFormat, _ use: @escaping @Sendable (AVAudioPCMBuffer) -> Void) throws {
        let session = AVAudioSession.sharedInstance()
        before = (session.category, session.mode, session.categoryOptions)
        do {
            try session.setCategory(.record, mode: .measurement)
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let node = engine.inputNode, own = node.outputFormat(forBus: 0)
            guard own.sampleRate > 0, own.channelCount > 0, let converter = AVAudioConverter(from: own, to: format) else { throw Unavailable() }
            converter.primeMethod = .none
            node.installTap(onBus: 0, bufferSize: 4096, format: own) { buffer, _ in
                let room = AVAudioFrameCount((Double(buffer.frameLength) * format.sampleRate / own.sampleRate).rounded(.up)) + 32
                guard let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: room) else { return }
                let once = Once()
                var problem: NSError?
                converter.convert(to: out, error: &problem) { _, status in
                    guard once.first() else { status.pointee = .noDataNow; return nil }
                    status.pointee = .haveData
                    return buffer
                }
                if problem == nil, out.frameLength > 0 { use(out) }
            }
            tapped = true
            engine.prepare()
            try engine.start()
        } catch { close(); throw error }
    }

    func close() {
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        if engine.isRunning { engine.stop() }
        guard let before else { return }
        self.before = nil
        // Back to how videos sound in the rest of the app.
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(before.0, mode: before.1, options: before.2)
    }

    private final class Once: @unchecked Sendable {
        private var used = false
        func first() -> Bool { defer { used = true }; return !used }
    }
}

#if canImport(Speech)
/// The transcriber for a language: the newer one or, on phones or in languages it does not cover,
/// the one behind the system's dictation. Both work on the phone.
@available(iOS 26.0, *)
private enum Ear {
    case speech(SpeechTranscriber)
    case dictation(DictationTranscriber)

    var module: any SpeechModule {
        switch self {
        case .speech(let transcriber): return transcriber
        case .dictation(let transcriber): return transcriber
        }
    }

    /// The person's own variety first (es-EC), then the ones Apple is likeliest to have.
    private static func varieties(_ language: String) -> [Locale] {
        let common = ["es": ["es-419", "es-MX", "es-US", "es-ES"], "en": ["en-US", "en-GB"], "fr": ["fr-FR", "fr-CA"], "de": ["de-DE"], "it": ["it-IT"], "ar": ["ar-SA", "ar-AE"], "ja": ["ja-JP"]]
        let own = Locale.preferredLanguages.filter { $0.lowercased().hasPrefix(language) }
        return (own + [language] + (common[language] ?? [])).map { Locale(identifier: $0) }
    }

    static func hearing(_ language: String) async -> Ear? {
        let varieties = varieties(language)
        if SpeechTranscriber.isAvailable {
            for wanted in varieties {
                if let locale = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) { return .speech(SpeechTranscriber(locale: locale, preset: .progressiveTranscription)) }
            }
        }
        for wanted in varieties {
            if let locale = await DictationTranscriber.supportedLocale(equivalentTo: wanted) { return .dictation(DictationTranscriber(locale: locale, preset: .progressiveShortDictation)) }
        }
        return nil
    }

    func listen(_ phrase: Phrase) async throws {
        switch self {
        case .speech(let transcriber): for try await result in transcriber.results { await phrase.hear(String(result.text.characters), settles: result.isFinal) }
        case .dictation(let transcriber): for try await result in transcriber.results { await phrase.hear(String(result.text.characters), settles: result.isFinal) }
        }
    }
}
#endif
