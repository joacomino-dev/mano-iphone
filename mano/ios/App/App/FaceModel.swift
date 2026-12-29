import Foundation
#if canImport(BackgroundAssets)
import BackgroundAssets
#endif
import System

/// Where the three models of FaceEye are. They never travel inside the app of the App Store (55 MB for a
/// part most people may not use): Apple keeps them and the iPhone fetches them when somebody turns
/// «Personas» on, from iOS 26.
/// Builds made to be tried carry them inside (.github/workflows/build-ios-package.yml).
enum FaceModel {
    /// The folder with the three, and the name Apple keeps it under.
    static let folder = "FaceModels", pack = "FaceModels"
    enum State: String { case ready, missing, unavailable }

    private static var inside: URL? { Bundle.main.url(forResource: folder, withExtension: nil) }
    /// The app was built with somewhere to fetch them from.
    private static var hosted: Bool { Bundle.main.object(forInfoDictionaryKey: "BAHasManagedAssetPacks") as? Bool == true }

    static func url() -> URL? {
        if let inside { return inside }
        #if canImport(BackgroundAssets)
        if #available(iOS 26.0, *), hosted, let url = try? AssetPackManager.shared.url(for: FilePath(folder)), FileManager.default.fileExists(atPath: url.path) { return url }
        #endif
        return nil
    }
    static var state: State {
        guard #available(iOS 26.0, *) else { return .unavailable }
        return url() != nil ? .ready : hosted ? .missing : .unavailable
    }
    /// Asks Apple for them; `progress` goes from 0 to 1.
    static func fetch(_ progress: @escaping @Sendable (Double) -> Void) async throws -> URL {
        if let url = url() { return url }
        #if canImport(BackgroundAssets)
        if #available(iOS 26.0, *), hosted {
            let wanted = try await AssetPackManager.shared.assetPack(withID: pack)
            let watch = Task {
                for await update in AssetPackManager.shared.statusUpdates(forAssetPackWithID: pack) {
                    if case .downloading(_, let done) = update { progress(done.fractionCompleted) }
                }
            }
            defer { watch.cancel() }
            try await AssetPackManager.shared.ensureLocalAvailability(of: wanted)
            if let url = url() { return url }
        }
        #endif
        throw CocoaError(.fileNoSuchFile)
    }
    /// The space back, when «Personas» is erased.
    static func remove() async {
        #if canImport(BackgroundAssets)
        if #available(iOS 26.0, *), hosted, inside == nil { try? await AssetPackManager.shared.remove(assetPackWithID: pack) }
        #endif
    }
}
