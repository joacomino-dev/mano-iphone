// Standalone, simulator-only helper for the widget probe. Never part of CocoWash.app.
#if !targetEnvironment(simulator)
#error("FavoriteMarker may only compile for an ephemeral iOS simulator")
#endif
import UIKit
import Photos

/// Adds the demo photos it carries, already marked as favourites, plus 30 plain copies of each,
/// and says so on screen.
/// It creates them itself: changing photos it does not own waited for ever on iOS 26.5.
@main final class FavoriteMarker: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

// The iOS 27 SDK stops an app that does not use scenes.
@objc(MarkerSceneDelegate) final class MarkerSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let label = UILabel(frame: CGRect(x: 20, y: 200, width: 340, height: 60)); label.text = "FAVORITES_PENDING"
        let controller = UIViewController(); controller.view.backgroundColor = .white; controller.view.addSubview(label)
        window = UIWindow(windowScene: scene); window?.rootViewController = controller; window?.makeKeyAndVisible()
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
                // A library long enough to scroll, for the grid's selection test: plain copies.
                for (index, url) in photos.enumerated() {
                    for copy in 1...30 {
                        let request = PHAssetCreationRequest.forAsset()
                        request.addResource(with: .photo, fileURL: url, options: nil)
                        request.creationDate = Date(timeIntervalSinceNow: -86400 * (200 + Double(copy * photos.count + index)))
                    }
                }
            }) { success, error in
                let options = PHFetchOptions(); options.predicate = NSPredicate(format: "isFavorite == YES")
                let count = PHAsset.fetchAssets(with: .image, options: options).count
                print("MARKER success=\(success) favorites=\(count) error=\(String(describing: error))")
                let done = success && count >= photos.count && count > 0
                DispatchQueue.main.async { label.text = done ? "FAVORITES_READY" : "FAVORITES_FAILED" }
            }
        }
    }
}
