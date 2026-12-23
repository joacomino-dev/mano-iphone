// Standalone, simulator-only helper for the widget probe. Never part of CocoWash.app.
#if !targetEnvironment(simulator)
#error("FavoriteMarker may only compile for an ephemeral iOS simulator")
#endif
import UIKit
import Photos

/// Marks every photo of the disposable simulator as a favourite and leaves a small report.
@main final class FavoriteMarker: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let report = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("report.txt")
        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            let assets = PHAsset.fetchAssets(with: .image, options: nil)
            PHPhotoLibrary.shared().performChanges({
                assets.enumerateObjects { asset, _, _ in PHAssetChangeRequest(for: asset).isFavorite = true }
            }) { success, _ in
                try? "\(success ? "PASS" : "FAIL") status=\(status.rawValue) photos=\(assets.count)\n".write(to: report, atomically: true, encoding: .utf8)
            }
        }
        return true
    }
}
