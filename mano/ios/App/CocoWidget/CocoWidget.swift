import SwiftUI
import WidgetKit

/// «Revisar fotos» (user, 2026-12-22): Coqui and four buttons that open CocoWash with the
/// last hour, day, week or month. It shows no photo and reads nothing: no Photos access, no
/// App Group, no refreshes. Each button is a link the app answers (PhotoLibrary.swift).
private enum Reach: String, CaseIterable, Identifiable {
    case hour = "1h", day = "24h", week = "7d", month = "30d"
    var id: String { rawValue }
    /// Joined, not interpolated: an interpolated key would be looked up as «widget.%@».
    var title: LocalizedStringKey { LocalizedStringKey("widget." + rawValue) }
    var url: URL { URL(string: "cocowash://review?range=\(rawValue)")! }
}

private enum Paint {
    static let paper = Color(red: 0.953, green: 0.925, blue: 0.882)
    static let ink = Color(red: 0.071, green: 0.176, blue: 0.180)
    static let turquoise = Color(red: 0.118, green: 0.455, blue: 0.439)
}

private struct StillEntry: TimelineEntry { let date: Date }

private struct StillProvider: TimelineProvider {
    func placeholder(in context: Context) -> StillEntry { StillEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (StillEntry) -> Void) { completion(StillEntry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<StillEntry>) -> Void) {
        completion(Timeline(entries: [StillEntry(date: .now)], policy: .never))
    }
}

private struct Coqui: View {
    var body: some View { picture.scaledToFit().accessibilityHidden(true) }
    /// Tinted Home Screens (iOS 18) would flatten Coqui to a silhouette.
    @ViewBuilder private var picture: some View {
        if #available(iOS 18.0, *) { Image("Coqui").resizable().widgetAccentedRenderingMode(.fullColor) }
        else { Image("Coqui").resizable() }
    }
}

private struct ReachButton: View {
    @Environment(\.widgetRenderingMode) private var mode
    let reach: Reach
    var body: some View {
        Link(destination: reach.url) {
            Text(reach.title)
                .font(.system(.subheadline, design: .rounded).weight(.semibold))
                .lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(mode == .fullColor ? Color.white : Color.primary)
                .padding(.horizontal, 6)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(mode == .fullColor ? Paint.turquoise : Color.primary.opacity(0.16)))
        }
    }
}

private struct ReviewView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    private var ink: Color { mode == .fullColor ? Paint.ink : .primary }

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
            // iOS gives the small size a single tap: it opens the app where it was.
            VStack(spacing: 6) {
                Coqui()
                Text("widget.review").font(.system(.headline, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(ink)
            }
        default:
            HStack(spacing: 12) {
                Coqui().frame(maxWidth: 96)
                VStack(alignment: .leading, spacing: 8) {
                    Text("widget.review").font(.system(.headline, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(ink)
                    HStack(spacing: 8) { ReachButton(reach: .hour); ReachButton(reach: .day) }
                    HStack(spacing: 8) { ReachButton(reach: .week); ReachButton(reach: .month) }
                }
            }
        }
    }
}

@main
struct CocoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "work.joaquin.mano.review", provider: StillProvider()) { _ in
            ReviewView()
                .containerBackground(Paint.paper, for: .widget)
                .widgetURL(URL(string: "cocowash://review"))
        }
        .configurationDisplayName(Text("widget.review"))
        .description(Text("widget.about"))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}
