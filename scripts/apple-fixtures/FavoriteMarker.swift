// Standalone, simulator-only helper for the widget probe. Never part of CocoWash.app.
#if !targetEnvironment(simulator)
#error("FavoriteMarker may only compile for an ephemeral iOS simulator")
#endif
import UIKit
import Photos

/// Marks every photo of the disposable simulator as a favourite and leaves a small report.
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
        print("MARKER authorization")
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            print("MARKER status=\(status.rawValue)")
            let assets = PHAsset.fetchAssets(with: .image, options: nil)
            PHPhotoLibrary.shared().performChanges({
                assets.enumerateObjects { asset, _, _ in PHAssetChangeRequest(for: asset).isFavorite = true }
            }) { success, error in
                print("MARKER success=\(success) error=\(String(describing: error))")
                try? "\(success ? "PASS" : "FAIL") status=\(status.rawValue) photos=\(assets.count)\n".write(to: report, atomically: true, encoding: .utf8)
            }
        }
    }
}
