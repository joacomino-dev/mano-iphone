// Standalone, simulator-only helper for the widget probe. Never part of CocoWash.app.
#if !targetEnvironment(simulator)
#error("FavoriteMarker may only compile for an ephemeral iOS simulator")
#endif
import UIKit
import Photos

/// Adds the demo photos it carries, already marked as favourites, and leaves a small report.
/// It creates them itself: changing photos it does not own waited for ever on iOS 26.5.
@main final class FavoriteMarker: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

// The iOS 27 SDK stops an app that does not use scenes.
@objc(MarkerSceneDelegate) final class MarkerSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: scene); window?.rootViewController = UIViewController(); window?.makeKeyAndVisible()
        let report = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("report.txt")
        setbuf(stdout, nil)
        print("MARKER authorization")
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            print("MARKER status=\(status.rawValue)")
            let photos = Bundle.main.urls(forResourcesWithExtension: "jpg", subdirectory: nil) ?? []
            PHPhotoLibrary.shared().performChanges({
                for (index, url) in photos.sorted(by: { $0.path < $1.path }).enumerated() {
                    let request = PHAssetCreationRequest.forAsset()
                    request.addResource(with: .photo, fileURL: url, options: nil)
                    request.creationDate = Date(timeIntervalSinceNow: -86400 * 40 * Double(index + 1))
                    request.isFavorite = true
                }
            }) { success, error in
                let options = PHFetchOptions(); options.predicate = NSPredicate(format: "isFavorite == YES")
                let count = PHAsset.fetchAssets(with: .image, options: options).count
                print("MARKER success=\(success) favorites=\(count) error=\(String(describing: error))")
                try? "\(success && count >= photos.count && count > 0 ? "PASS" : "FAIL") status=\(status.rawValue) favorites=\(count)\n".write(to: report, atomically: true, encoding: .utf8)
            }
        }
    }
}
