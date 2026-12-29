import AppIntents
import Photos
import Security
import SwiftUI
import WidgetKit

/// «Revisar fotos» (user, 2026-12-22): one of the person's favourites as a Polaroid, another
/// every hour, and four buttons that open CocoWash with the last hour, day, week or month.
/// The photos are read here, from Photos, on the phone: nothing is copied, sent or downloaded
/// from iCloud. Without permission, favourites, or when the option is off, Coqui poses instead; also while
/// somebody's face is covered in the app, because here nobody looks at who is in the photo.
private enum Reach: String, CaseIterable, Identifiable {
    case hour = "1h", day = "24h", week = "7d", month = "30d"
    var id: String { rawValue }
    /// Joined, not interpolated: an interpolated key would be looked up as «widget.%@».
    var title: LocalizedStringKey { LocalizedStringKey("widget." + rawValue) }
    var url: URL { URL(string: "cocowash://review?range=\(rawValue)")! }
}

private enum Paint {
    static let paper = Color(red: 0.953, green: 0.925, blue: 0.882)
    static let card = Color(red: 1, green: 0.992, blue: 0.969)
    static let ink = Color(red: 0.180, green: 0.114, blue: 0.082)
    static let mint = Color(red: 0.412, green: 0.725, blue: 0.620)
}

/// Touch and hold › Edit Widget.
struct PolaroidOptions: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "widget.review"
    static let description = IntentDescription("widget.about")
    @Parameter(title: "widget.favorites", default: true) var favorites: Bool
}

struct PolaroidEntry: TimelineEntry {
    let date: Date
    var photo: UIImage?
    var taken: Date?
}

/// A widget gets about 30 MB. One photo at a time, asked for at the size it is drawn and
/// redrawn into a bitmap of its own (0.6 MB), so no original is ever kept.
private enum Favorites {
    static let size = CGSize(width: 384, height: 408)
    private static let attempts = 24

    static func pick(_ count: Int) -> [PolaroidEntry] {
        let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        guard status == .authorized || status == .limited else { return [] }
        let options = PHFetchOptions()
        options.predicate = NSPredicate(format: "isFavorite == YES")
        let assets = PHAsset.fetchAssets(with: .image, options: options)
        var found: [PolaroidEntry] = []
        for index in (0..<assets.count).shuffled().prefix(attempts) where found.count < count {
            autoreleasepool {
                let asset = assets.object(at: index)
                // Screenshots may show anything; a panorama has no centre to crop.
                guard asset.mediaSubtypes.isDisjoint(with: [.photoScreenshot, .photoPanorama]), let photo = small(asset) else { return }
                found.append(PolaroidEntry(date: .now, photo: photo, taken: asset.creationDate))
            }
        }
        return found
    }

    /// What is already on the phone, sharp if possible; an iCloud-only photo may still have a preview.
    private static func small(_ asset: PHAsset) -> UIImage? {
        for mode in [PHImageRequestOptionsDeliveryMode.highQualityFormat, .fastFormat] {
            let options = PHImageRequestOptions()
            options.isSynchronous = true
            options.isNetworkAccessAllowed = false
            options.deliveryMode = mode
            options.resizeMode = .fast
            var image: UIImage?
            PHImageManager.default().requestImage(for: asset, targetSize: size, contentMode: .aspectFill, options: options) { result, _ in image = result }
            if let image, min(image.size.width, image.size.height) * image.scale >= 160 { return redrawn(image) }
        }
        return nil
    }

    private static func redrawn(_ image: UIImage) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        format.preferredRange = .standard
        let fill = max(size.width / image.size.width, size.height / image.size.height)
        let drawn = CGSize(width: image.size.width * fill, height: image.size.height * fill)
        // A little above the centre: that is where faces are in a portrait.
        let origin = CGPoint(x: (size.width - drawn.width) / 2, y: (size.height - drawn.height) * 0.4)
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: origin, size: drawn)) }
    }
}

struct PolaroidProvider: AppIntentTimelineProvider {
    private static let hour: TimeInterval = 3600

    func placeholder(in context: Context) -> PolaroidEntry { PolaroidEntry(date: .now) }

    /// The widget gallery always shows Coqui: no personal photo before the widget is chosen.
    func snapshot(for options: PolaroidOptions, in context: Context) async -> PolaroidEntry {
        guard !context.isPreview, shows(options, context) else { return PolaroidEntry(date: .now) }
        return Favorites.pick(1).first ?? PolaroidEntry(date: .now)
    }

    /// Six photos, one per hour, prepared in one go; then iOS asks again.
    func timeline(for options: PolaroidOptions, in context: Context) async -> Timeline<PolaroidEntry> {
        guard shows(options, context) else { return Timeline(entries: [PolaroidEntry(date: .now)], policy: .never) }
        let now = Date.now, photos = Favorites.pick(6)
        guard !photos.isEmpty else { return Timeline(entries: [PolaroidEntry(date: now)], policy: .after(now + 6 * Self.hour)) }
        let entries = photos.enumerated().map { PolaroidEntry(date: now + Double($0.offset) * Self.hour, photo: $0.element.photo, taken: $0.element.taken) }
        return Timeline(entries: entries, policy: .after(now + Double(max(entries.count, 2)) * Self.hour))
    }

    /// Left there by the app (FaceGuard.remember). Whatever is not a clear no counts as a yes; without the
    /// shared keychain (builds that are not signed) the app has nowhere to say it.
    private var covered: Bool {
        let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "work.joaquin.cocowash.veil", kSecAttrAccount as String: "veil"]
        return ![errSecItemNotFound, errSecMissingEntitlement].contains(SecItemCopyMatching(item as CFDictionary, nil))
    }
    private func shows(_ options: PolaroidOptions, _ context: Context) -> Bool {
        options.favorites && !covered && (context.family == .systemSmall || context.family == .systemMedium)
    }
}

private struct Polaroid: View {
    @Environment(\.widgetRenderingMode) private var mode
    @Environment(\.redactionReasons) private var redaction
    let entry: PolaroidEntry
    /// On a locked phone the photo gives way to Coqui.
    private var photo: UIImage? { redaction.contains(.privacy) ? nil : entry.photo }
    private var full: Bool { mode == .fullColor }

    var body: some View {
        GeometryReader { box in
            let edge = box.size.width / 18, side = box.size.width - edge * 2
            VStack(spacing: 0) {
                picture.scaledToFill().frame(width: side, height: side * 1.0625).clipShape(RoundedRectangle(cornerRadius: 2))
                caption
                    .font(.system(size: box.size.width * 0.1, weight: .semibold, design: .monospaced))
                    .lineLimit(1).minimumScaleFactor(0.7)
                    .foregroundStyle(full ? Paint.ink : Color.primary)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .padding([.top, .horizontal], edge)
            .frame(width: box.size.width, height: box.size.height)
            .background(RoundedRectangle(cornerRadius: 4).fill(full ? Paint.card : Color.primary.opacity(0.16))
                .shadow(color: .black.opacity(full ? 0.2 : 0), radius: 3, y: 2))
        }
        .aspectRatio(108.0 / 132.0, contentMode: .fit)
        .rotationEffect(.degrees(-3))
        .privacySensitive(photo != nil)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("widget.review"))
    }

    private var base: Image { photo.map { Image(uiImage: $0) } ?? Image("CoquiPhoto") }
    /// Tinted Home Screens (iOS 18) would flatten the photo to a silhouette.
    @ViewBuilder private var picture: some View {
        if #available(iOS 18.0, *) { base.resizable().widgetAccentedRenderingMode(.fullColor) }
        else { base.resizable() }
    }
    @ViewBuilder private var caption: some View {
        if photo != nil, let taken = entry.taken { Text(taken, format: .dateTime.day().month(.abbreviated).year()) }
        else { Text(verbatim: "CocoWash") }
    }
}

/// White letters with an ink contour, as on every pastel button of the app. SwiftUI has no
/// text stroke: the ink is the same word drawn around itself.
private struct Sticker: View {
    let title: LocalizedStringKey
    /// Finer for joined Arabic letters and dense kanji, which would fill up.
    private static let ring: [CGSize] = {
        let line = ["ar", "ja"].contains(Bundle.main.preferredLocalizations.first ?? "") ? 1.0 : 1.4
        return (0..<12).map { CGSize(width: line * cos(Double($0) * .pi / 6), height: line * sin(Double($0) * .pi / 6)) }
    }()
    var body: some View {
        ZStack {
            ForEach(Self.ring.indices, id: \.self) { word.foregroundStyle(Paint.ink).offset(Self.ring[$0]) }
            word.foregroundStyle(Paint.card)
        }
    }
    private var word: some View { Text(title).lineLimit(1).minimumScaleFactor(0.6) }
}

/// The app's sticker button: an ink base below, an ink contour, a cream band and the mint
/// face. Each radius is the outer one less the line between them.
private struct Relief: View {
    static let base: CGFloat = 3
    var body: some View {
        ZStack {
            piece(13, 0, Paint.ink).offset(y: Self.base)
            piece(13, 0, Paint.ink)
            piece(11, 2, Paint.card)
            piece(8, 5, Paint.mint)
        }
    }
    private func piece(_ radius: CGFloat, _ inset: CGFloat, _ color: Color) -> some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous).fill(color).padding(inset)
    }
}

private struct ReachButton: View {
    @Environment(\.widgetRenderingMode) private var mode
    let reach: Reach
    var body: some View {
        Link(destination: reach.url) {
            Group {
                if mode == .fullColor { Sticker(title: reach.title) }
                else { Text(reach.title).lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.primary) }
            }
            .font(.system(.subheadline, design: .rounded).weight(.bold))
            .padding(.horizontal, 8)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background { if mode == .fullColor { Relief() } else { RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.primary.opacity(0.16)) } }
            .padding(.bottom, mode == .fullColor ? Relief.base : 0)
        }
        .accessibilityLabel(Text("widget.review") + Text(verbatim: ": ") + Text(reach.title))
    }
}

private struct ReviewView: View {
    @Environment(\.widgetFamily) private var family
    let entry: PolaroidEntry

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack { AccessoryWidgetBackground(); Image(systemName: "photo.stack").font(.title2) }
                .accessibilityLabel(Text("widget.review"))
        case .accessoryRectangular:
            HStack(spacing: 8) {
                Image(systemName: "photo.stack").font(.title2)
                VStack(alignment: .leading) { Text(verbatim: "CocoWash").font(.headline); Text("widget.review").font(.caption) }
                Spacer(minLength: 0)
            }
        case .systemSmall:
            Polaroid(entry: entry).padding(9)
        default:
            HStack(spacing: 16) {
                Polaroid(entry: entry).padding(.leading, 4)
                VStack(spacing: 8) {
                    HStack(spacing: 8) { ReachButton(reach: .hour); ReachButton(reach: .day) }
                    HStack(spacing: 8) { ReachButton(reach: .week); ReachButton(reach: .month) }
                }
            }
            .padding(12)
        }
    }
}

@main
struct CocoWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "work.joaquin.mano.review", intent: PolaroidOptions.self, provider: PolaroidProvider()) { entry in
            ReviewView(entry: entry)
                .containerBackground(Paint.paper, for: .widget)
                .widgetURL(URL(string: "cocowash://review"))
        }
        .configurationDisplayName(Text("widget.review"))
        .description(Text("widget.about"))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
        .contentMarginsDisabled()
    }
}
