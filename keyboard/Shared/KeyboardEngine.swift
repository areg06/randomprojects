import Foundation

/// Available locally, with no network or account required.
enum KeyboardLanguage: String, CaseIterable, Identifiable {
    case armenian
    case english
    case russian

    var id: String { rawValue }

    var title: String {
        switch self {
        case .armenian: return "Հայերեն"
        case .english: return "English"
        case .russian: return "Русский"
        }
    }

    var shortTitle: String {
        switch self {
        case .armenian: return "ՀԱՅ"
        case .english: return "ENG"
        case .russian: return "РУС"
        }
    }

    var localeIdentifier: String {
        switch self {
        case .armenian: return "hy-AM"
        case .english: return "en-US"
        case .russian: return "ru-RU"
        }
    }
}

enum KeyboardLayoutMode: String, CaseIterable, Identifiable {
    case native
    case transliteration

    var id: String { rawValue }
    var title: String { self == .native ? "Armenian letters" : "Latin → Հայերեն" }
}

struct KeyboardKey: Identifiable, Equatable {
    let primary: String
    /// The small secondary hint. Latin on the Armenian layout; Armenian in transliteration mode.
    let latin: String?
    let alternatives: [String]

    var id: String { primary }

    init(primary: String, latin: String? = nil, alternatives: [String] = []) {
        self.primary = primary
        self.latin = latin
        self.alternatives = alternatives
    }
}

enum KeyboardLayouts {
    /// A compact phonetic layout. Every Armenian letter is present as a key or a held-key alternative.
    private static let armenianRows: [[KeyboardKey]] = [
        [
            .init(primary: "ք", latin: "q", alternatives: ["ճ"]),
            .init(primary: "ո", latin: "w"),
            .init(primary: "ե", latin: "e", alternatives: ["է"]),
            .init(primary: "ր", latin: "r", alternatives: ["ռ"]),
            .init(primary: "տ", latin: "t", alternatives: ["թ"]),
            .init(primary: "ը", latin: "y"),
            .init(primary: "ու", latin: "u", alternatives: ["ւ"]),
            .init(primary: "ի", latin: "i"),
            .init(primary: "օ", latin: "o"),
            .init(primary: "պ", latin: "p", alternatives: ["փ"])
        ],
        [
            .init(primary: "ա", latin: "a"),
            .init(primary: "ս", latin: "s", alternatives: ["շ"]),
            .init(primary: "դ", latin: "d", alternatives: ["ձ"]),
            .init(primary: "ֆ", latin: "f"),
            .init(primary: "գ", latin: "g", alternatives: ["ղ"]),
            .init(primary: "հ", latin: "h"),
            .init(primary: "յ", latin: "j", alternatives: ["ջ"]),
            .init(primary: "կ", latin: "k", alternatives: ["չ"]),
            .init(primary: "լ", latin: "l")
        ],
        [
            .init(primary: "զ", latin: "z", alternatives: ["ժ"]),
            .init(primary: "խ", latin: "x"),
            .init(primary: "ծ", latin: "c", alternatives: ["ց"]),
            .init(primary: "վ", latin: "v", alternatives: ["և"]),
            .init(primary: "բ", latin: "b"),
            .init(primary: "ն", latin: "n"),
            .init(primary: "մ", latin: "m")
        ]
    ]

    private static let englishRows: [[KeyboardKey]] = [
        Array("qwertyuiop").map { KeyboardKey(primary: String($0)) },
        Array("asdfghjkl").map { KeyboardKey(primary: String($0)) },
        Array("zxcvbnm").map { KeyboardKey(primary: String($0)) }
    ]

    private static let russianRows: [[KeyboardKey]] = [
        Array("йцукенгшщзх").map { KeyboardKey(primary: String($0), alternatives: $0 == "е" ? ["ё"] : []) },
        Array("фывапролджэ").map { KeyboardKey(primary: String($0)) },
        Array("ячсмитьбю").map { KeyboardKey(primary: String($0), alternatives: $0 == "ь" ? ["ъ"] : []) }
    ]

    static func rows(for language: KeyboardLanguage, mode: KeyboardLayoutMode = .native) -> [[KeyboardKey]] {
        switch language {
        case .armenian:
            guard mode == .transliteration else { return armenianRows }
            return englishRows.map { row in
                row.map { key in
                    let native = armenianRows.flatMap { $0 }.first { $0.latin == key.primary }
                    let hint = Transliterator.transliterate(key.primary)
                    let alternatives = ([native?.primary].compactMap { $0 } + (native?.alternatives ?? [])).filter { $0 != hint }
                    return KeyboardKey(
                        primary: key.primary,
                        latin: hint,
                        alternatives: alternatives
                    )
                }
            }
        case .english:
            return englishRows
        case .russian:
            return russianRows
        }
    }

    static let numberRows: [[KeyboardKey]] = [
        Array("1234567890").map { KeyboardKey(primary: String($0)) },
        ["-", "/", ":", ";", "(", ")", "֏", "&", "@", "\""].map { KeyboardKey(primary: $0) },
        [".", ",", "?", "!", "’"].map { KeyboardKey(primary: $0) }
    ]

    static let symbolRows: [[KeyboardKey]] = [
        ["[", "]", "{", "}", "#", "%", "^", "*", "+", "="].map { KeyboardKey(primary: $0) },
        ["_", "\\", "|", "~", "<", ">", "$", "€", "£", "•"].map { KeyboardKey(primary: $0) },
        ["։", "՝", "՞", "՜", "՚"].map { KeyboardKey(primary: $0) }
    ]
}

/// Recomputing a current Latin composition lets a new `h` turn `s` into `շ` without losing input.
/// Callers should commit the composition on whitespace, punctuation, cursor movement, or a language change.
enum Transliterator {
    private static let mappings: [String: String] = [
        // Longer sequences are matched first. The common colloquial suffix is supported explicitly.
        "utyun": "ություն", "tch": "ճ", "sh": "շ", "ch": "չ", "zh": "ժ",
        "kh": "խ", "ts": "ց", "tz": "ծ", "dz": "ձ", "gh": "ղ", "ev": "և", "yev": "և",
        "vo": "ո", "ye": "ե", "th": "թ", "ph": "փ", "rr": "ռ",
        "eh": "է", "oh": "օ", "e'": "է", "o'": "օ", "t'": "թ", "p'": "փ", "k'": "ք",
        "a": "ա", "b": "բ", "c": "ծ", "d": "դ", "e": "ե", "f": "ֆ",
        "g": "գ", "h": "հ", "i": "ի", "j": "ջ", "k": "կ", "l": "լ",
        "m": "մ", "n": "ն", "o": "ո", "p": "պ", "q": "ք", "r": "ր",
        "s": "ս", "t": "տ", "u": "ու", "v": "վ", "w": "ւ", "x": "խ",
        "y": "յ", "z": "զ"
    ]

    private static let tokenLengths = Array(Set(mappings.keys.map(\.count))).sorted(by: >)

    static func transliterate(_ text: String) -> String {
        let characters = text.replacingOccurrences(of: "’", with: "'").unicodeScalars.map(String.init)
        var result = ""
        var index = 0

        while index < characters.count {
            var consumed = false
            for length in tokenLengths where index + length <= characters.count {
                let token = characters[index..<(index + length)].joined()
                let lower = token.lowercased()
                guard var replacement = mappings[lower] else { continue }
                let atWordStart = index == 0 || !characters[index - 1].unicodeScalars.allSatisfy(CharacterSet.letters.contains)
                // Initial ye/vo express pronunciation; inside a word their y/v must remain.
                if ["ye", "vo", "yev"].contains(lower) && !atWordStart { continue }
                if (lower == "ev" || lower == "yev") && atWordStart {
                    let remaining = characters[index...].prefix { $0.unicodeScalars.allSatisfy(CharacterSet.letters.contains) }.joined().lowercased()
                    let stem = remaining.hasPrefix("y") ? String(remaining.dropFirst()) : remaining
                    if stem.count > 2 && !["evs", "evet", "eveth"].contains(stem) { replacement = "եվ" }
                }
                result += matchingCase(replacement, source: token)
                index += length
                consumed = true
                break
            }
            if !consumed {
                result += characters[index]
                index += 1
            }
        }

        return result
    }

    private static func matchingCase(_ replacement: String, source: String) -> String {
        let letters = source.filter(\.isLetter)
        guard let first = letters.first, first.isUppercase else { return replacement }
        if replacement == "և" { return letters.count > 1 && letters.allSatisfy(\.isUppercase) ? "ԵՎ" : "Եվ" }
        if letters.count > 1 && letters.allSatisfy(\.isUppercase) { return replacement.uppercased() }
        guard let initial = replacement.first else { return replacement }
        return String(initial).uppercased() + replacement.dropFirst()
    }
}

/// Small, deterministic offline suggestions; these are prefix completions, not a language model.
enum SuggestionEngine {
    private static let words: [KeyboardLanguage: [String]] = [
        .armenian: [
            "բարև", "բարի", "բավական", "շնորհակալություն", "շատ", "շնորհավոր", "լավ", "լինի", "լույս",
            "ինչպես", "ինչ", "ինչու", "ես", "ենք", "եք", "է", "էլ", "այո", "այս", "այստեղ", "այդ", "այն",
            "ոչ", "որ", "որտեղ", "որովհետև", "ու", "ունեմ", "ուրախ", "ուղղակի", "ուզում", "ձեզ", "ձեր",
            "քեզ", "քո", "բոլորին", "բոլորս", "մենք", "մի", "միշտ", "մասին", "մարդ", "մեր", "իմ",
            "հիմա", "հետո", "հետ", "համար", "հայերեն", "հայաստան", "հաճելի", "հաջողություն", "հասկացա",
            "գիտեմ", "գիշեր", "գալիս", "գեղեցիկ", "գործ", "կարող", "կարելի", "կլինի", "կարծում", "կգամ",
            "սիրում", "սպասում", "սիրով", "տեսնել", "տեսնվենք", "տուն", "օրը", "օր", "օգնություն", "ընկեր",
            "ընտանիք", "մոտ", "վաղը", "վաղ", "վերջ", "հանդիպենք", "այսօր", "երեկո", "երևան", "նոր", "նույնպես"
        ],
        .english: [
            "hello", "hey", "hi", "how", "happy", "hope", "have", "help", "here", "home", "thank", "thanks", "the",
            "there", "this", "that", "tomorrow", "today", "together", "you", "your", "yes", "yeah", "please", "perfect",
            "great", "good", "going", "glad", "goodbye", "morning", "meet", "meeting", "message", "much", "my",
            "are", "again", "and", "am", "all", "awesome", "about", "can", "call", "come", "could", "coffee",
            "see", "soon", "sorry", "sounds", "sure", "some", "what", "when", "where", "will", "with", "we", "well",
            "love", "later", "looking", "let", "let’s", "nice", "no", "now", "night", "everyone", "evening", "is", "it", "I"
        ],
        .russian: [
            "привет", "пожалуйста", "пока", "потом", "прекрасно", "спасибо", "сегодня", "сейчас", "скоро", "супер",
            "как", "когда", "конечно", "красиво", "кто", "хорошо", "хорошего", "хочу", "что", "чтобы", "чуть",
            "да", "доброе", "добрый", "день", "дома", "давай", "дела", "до", "нет", "не", "на", "нам", "нужно",
            "утро", "увидимся", "уже", "вечер", "всем", "всё", "вас", "встречи", "вам", "время", "вы", "мы",
            "очень", "отлично", "опять", "ок", "тебе", "тебя", "тоже", "тогда", "ты", "я", "завтра", "здесь", "это"
        ]
    ]

    private static let defaults: [KeyboardLanguage: [String]] = [
        .armenian: ["բարև", "շնորհակալություն", "լավ"],
        .english: ["Hello", "Thanks", "See you"],
        .russian: ["Привет", "Спасибо", "Хорошо"]
    ]

    private static let nextWords: [KeyboardLanguage: [String: [String]]] = [
        .armenian: [
            "բարև": ["քեզ", "ձեզ", "բոլորին"], "բարի": ["լույս", "օր", "երեկո"],
            "ինչպես": ["ես", "եք", "է"], "շատ": ["լավ", "շնորհակալություն", "ուրախ"],
            "ես": ["էլ", "այստեղ", "հիմա"], "շնորհակալություն": ["ձեզ", "քեզ", "շատ"],
            "մենք": ["ենք", "հիմա", "այստեղ"], "հանդիպենք": ["վաղը", "այսօր", "հետո"]
        ],
        .english: [
            "hello": ["there", "again", "everyone"], "how": ["are", "is", "was"],
            "thank": ["you"], "thanks": ["so much", "again", "for"], "see": ["you"],
            "good": ["morning", "evening", "night"], "are": ["you", "we", "they"],
            "you": ["are", "too", "soon"], "sounds": ["good", "great", "perfect"]
        ],
        .russian: [
            "привет": ["как", "всем", "тебе"], "как": ["дела", "ты", "вы"],
            "доброе": ["утро"], "добрый": ["день", "вечер"], "очень": ["хорошо", "красиво", "рад"],
            "до": ["встречи", "завтра", "скорого"], "спасибо": ["тебе", "вам", "большое"]
        ]
    ]

    static func suggestions(before context: String, language: KeyboardLanguage) -> [String] {
        let currentWord = String(context.reversed().prefix { $0.isLetter || $0 == "’" || $0 == "'" }.reversed())

        if !currentWord.isEmpty {
            let prefix = currentWord.lowercased()
            return (words[language] ?? [])
                .filter { $0.lowercased().hasPrefix(prefix) && $0.lowercased() != prefix }
                .prefix(3)
                .map { matchCase(of: currentWord, in: $0) }
        }

        let previous = context.split { !$0.isLetter }.last.map(String.init)?.lowercased() ?? ""
        return nextWords[language]?[previous] ?? defaults[language] ?? []
    }

    private static func matchCase(of prefix: String, in word: String) -> String {
        if prefix.count > 1 && prefix.allSatisfy(\.isUppercase) { return word.replacingOccurrences(of: "և", with: "եվ").uppercased() }
        guard prefix.first?.isUppercase == true, let first = word.first else { return word }
        return String(first).uppercased() + word.dropFirst()
    }
}
