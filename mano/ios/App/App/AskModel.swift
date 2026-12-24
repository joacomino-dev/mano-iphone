import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// «Pídelo con tus palabras», second reading: Apple's own language model, on the iPhone (iOS 26 with
/// Apple Intelligence), for the words the app's rules did not know. Nothing leaves the phone:
/// the on-device model only, never Private Cloud Compute, and it is given the phrase, no photo.
/// It answers with fields of a fixed shape (askModel.ts checks them again) and never counts dates.
enum AskModel {
    /// Same words as CONCEPTS (concepts.ts) and READING (askModel.ts); a test compares them.
    static let concepts = ["dog", "cat", "bird", "horse", "fish", "animal", "beach", "sea", "mountain", "snow", "forest", "flower", "plant", "river", "waterfall", "sunset", "night", "rainbow", "people", "baby", "child", "group", "wedding", "party", "food", "dessert", "coffee", "drink", "city", "street", "bridge", "monument", "museum", "car", "motorcycle", "bicycle", "plane", "boat", "train", "book", "computer", "toy", "sport", "concert", "fireworks", "christmas", "art", "pool", "home", "clothes"]
    static let whens = ["none", "ago", "last", "date", "since", "before", "after"]
    static let units = ["none", "day", "week", "month", "year"]
    static let kinds = ["any", "video", "live"]
    static let quicks = ["none", "similar", "heavy", "lowQuality", "text", "screenshots", "later", "favorites"]
    static let orders = ["none", "oldest", "newest", "largest", "smallest"]

    static let instructions = """
    You turn a short phrase about a person's own photo library into search fields.
    Fill a field only when the phrase says it. Otherwise answer none, any, 0 or an empty list. Never guess.
    visible: what must be seen in the photo. without: what must not be seen in it.
    when: ago is that single day, week, month or year in the past; last is the stretch from then until today.
    Never calculate a date. Copy the numbers as they are said: "hace 5 días" is when ago, unit day, amount 5; "los últimos 5 días" is when last, unit day, amount 5; "ayer" is when ago, unit day, amount 1; "agosto de 2023" is when date, month 8, year 2023.
    quick: similar for repeated photos, heavy for videos that take up space, lowQuality for blurry or dark ones, text for documents and receipts, later for the ones put off, favorites for favorites.
    leftover: the words of the phrase that none of these fields can express, such as names of people or places.
    """

    /// "ready", or why there is no model: "off", "downloading" or "unsupported".
    static func state(language: String) -> String {
        #if canImport(FoundationModels)
        guard #available(iOS 26.0, *) else { return "unsupported" }
        let model = SystemLanguageModel.default
        switch model.availability {
        case .available: return model.supportsLocale(Locale(identifier: language)) ? "ready" : "unsupported"
        case .unavailable(.appleIntelligenceNotEnabled): return "off"
        case .unavailable(.modelNotReady): return "downloading"
        default: return "unsupported"
        }
        #else
        return "unsupported"
        #endif
    }

    /// The fields for a phrase, or nil when the model refuses, takes too long to fit or fails: the
    /// rules' own reading then stands.
    static func read(phrase: String, unknown: [String], language: String) async -> [String: Any]? {
        #if canImport(FoundationModels)
        guard #available(iOS 26.0, *), state(language: language) == "ready" else { return nil }
        let prompt = "Phrase: \(phrase)\nWords the app did not know: \(unknown.joined(separator: ", "))"
        if #available(iOS 26.4, *) {
            // The room depends on the model of each iOS version. A letter is never more than two tokens.
            guard (instructions.count + prompt.count) * 2 < SystemLanguageModel.default.contextSize else { return nil }
        }
        do {
            let session = LanguageModelSession(instructions: instructions)
            let answer = try await session.respond(to: prompt, generating: AskReading.self, options: GenerationOptions(sampling: .greedy)).content
            return ["visible": answer.visible, "without": answer.without, "when": answer.when, "unit": answer.unit, "amount": answer.amount,
                    "day": answer.day, "month": answer.month, "year": answer.year, "kind": answer.kind, "quick": answer.quick, "order": answer.order, "leftover": answer.leftover]
        } catch { return nil }
        #else
        return nil
        #endif
    }
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct AskReading {
    @Guide(description: "What must be seen in the photo", .maximumCount(4), .element(.anyOf(AskModel.concepts)))
    var visible: [String]
    @Guide(description: "What must not be seen in the photo", .maximumCount(2), .element(.anyOf(AskModel.concepts)))
    var without: [String]
    @Guide(description: "How the phrase speaks of time", .anyOf(AskModel.whens))
    var when: String
    @Guide(description: "The unit of ago and last", .anyOf(AskModel.units))
    var unit: String
    @Guide(description: "How many units, as said; 0 if none", .range(0...400))
    var amount: Int
    @Guide(description: "Day of the month, only if said; 0 if none", .range(0...31))
    var day: Int
    @Guide(description: "Month as a number, only if said; 0 if none", .range(0...12))
    var month: Int
    @Guide(description: "Year with four digits, only if said; 0 if none", .range(0...2100))
    var year: Int
    @Guide(description: "Kind of file", .anyOf(AskModel.kinds))
    var kind: String
    @Guide(description: "Quick set", .anyOf(AskModel.quicks))
    var quick: String
    @Guide(description: "Order", .anyOf(AskModel.orders))
    var order: String
    @Guide(description: "Words no field can express", .maximumCount(6))
    var leftover: [String]
}
#endif
