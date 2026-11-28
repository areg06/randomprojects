import Foundation

struct TransliterationCandidate: Identifiable, Equatable {
    enum Kind: String, Equatable { case word, completion, phonetic, latin, shortcut }
    let text: String
    let kind: Kind
    var id: String { kind.rawValue + ":" + text }
    init(text: String, kind: Kind) { self.text = text; self.kind = kind }
}

/// Manual, offline choices for informal Eastern Armenian input. Never changes committed text.
enum ArmenianInputEngine {
    // An editorial starting order for everyday chat, not measured corpus frequencies.
    private static let common = [
        "է", "եմ", "ես", "ենք", "եք", "են", "չէ", "չեմ", "չես", "չենք", "չեք", "չեն",
        "եթե", "թե", "որ", "մի", "ու", "և", "էլ", "դու", "մենք", "դուք", "նրանք",
        "բարև", "բարի", "լավ", "շնորհակալություն", "հիմա", "վաղը", "այսօր", "ոնց", "ինչպես", "ինչ", "ինչու",
        "այո", "ոչ", "հա", "հետո", "շատ", "քեզ", "ձեզ", "քո", "ձեր", "իմ", "մեր", "իր", "իրենց",
        "սիրում", "ուզում", "ունեմ", "գիտեմ", "կարող", "կարողություն", "պետք", "կամ", "գալիս", "գնում",
        "համար", "հետ", "մեջ", "վրա", "մոտ", "տուն", "գործ", "դաս", "մարդ", "երեխա", "ընկեր",
        "օր", "օրը", "լույս", "երեկո", "գիշեր", "տեսնվենք", "հանդիպենք", "կգամ", "սպասում", "սիրով",
        "հասկացա", "ճիշտ", "ծառ", "ձմեռ", "ընտանիք", "այստեղ", "այնտեղ", "որտեղ", "այս", "այդ", "նոր",
        "հաջողություն", "շնորհավոր", "ուրախ", "հաճելի", "հայերեն", "Հայաստան", "Երևան", "Եվրոպա"
    ]
    private static let aliases = [
        "barew": "բարև", "vonts": "ոնց", "vonc": "ոնց", "shnorhakalutjun": "շնորհակալություն",
        "shnorhakalutiun": "շնորհակալություն", "shnorakalutyun": "շնորհակալություն",
        "shnorhakalutyoun": "շնորհակալություն", "merci": "մերսի"
    ]
    private static let shortcuts = ["ut": "ություն", "ak": "ական"]
    private static let commonEntries = common.enumerated().map { (rank: $0.offset, word: $0.element, key: romanKey($0.element)) }
    private static let lexicon = CompactArmenianLexicon.load()

    static func candidates(for raw: String, before context: String = "", limit: Int = 3) -> [TransliterationCandidate] {
        guard !raw.isEmpty, limit > 0 else { return [] }
        let maximum = min(limit, 3)
        guard maximum > 1 else { return [.init(text: raw, kind: .latin)] }
        let key = normalizedLatin(raw)
        let phonetic = Transliterator.transliterate(raw)
        guard !key.isEmpty, key.count <= 64 else {
            return Array([TransliterationCandidate(text: phonetic, kind: .phonetic), .init(text: raw, kind: .latin)].suffix(maximum))
        }
        var ranked: [(text: String, kind: TransliterationCandidate.Kind, score: Int)] = []
        if let expansion = shortcuts[raw.lowercased()] { ranked.append((expansion, .shortcut, 21_000)) }
        if let exact = aliases[raw.lowercased()] { ranked.append((exact, .word, 20_000)) }
        let previous = context.split { !$0.isLetter }.last.map(String.init)?.lowercased() ?? ""
        for entry in commonEntries {
            let rank = entry.rank, word = entry.word, candidateKey = entry.key
            guard candidateKey.hasPrefix(key) else { continue }
            let exact = candidateKey == key
            var score = (exact ? 12_000 : 3_000) - rank * 5 - max(0, candidateKey.count - key.count) * 80
            if exact && ((previous == "լավ" || previous == "lav") && word == "է") { score += 5_000 }
            if exact && ((previous == "մի" || previous == "mi") && word == "օր") { score += 5_000 }
            ranked.append((word, exact ? .word : .completion, score))
        }
        for entry in lexicon?.lookup(key: key, maximum: 192) ?? [] {
            let exact = entry.key == key
            let score = (exact ? 8_000 : 1_000) - abs(entry.key.count - key.count) * 80 - entry.word.count
            ranked.append((entry.word, exact ? .word : .completion, score))
        }
        // A literal phonetic fallback always remains available when there is no matching lemma.
        ranked.append((phonetic, .phonetic, ranked.contains(where: { $0.kind == .word }) ? 500 : 2_500))
        ranked.sort {
            if $0.score != $1.score { return $0.score > $1.score }
            return $0.text < $1.text
        }
        var seen = Set<String>()
        var result: [TransliterationCandidate] = []
        for value in ranked {
            let text = caseMatched(value.text, raw: raw)
            guard text != raw, seen.insert(text).inserted else { continue }
            result.append(.init(text: text, kind: value.kind))
            if result.count == maximum - 1 { break }
        }
        result.append(.init(text: raw, kind: .latin))
        return result
    }

    static func normalizedLatin(_ input: String) -> String {
        var text = input.lowercased().replacingOccurrences(of: "’", with: "'")
        if text.hasPrefix("yev") { text.removeFirst() }
        else if text.hasPrefix("ye") { text.removeFirst() }
        else if text.hasPrefix("vo") { text.removeFirst() }
        text = text.replacingOccurrences(of: "ou", with: "u")
            .replacingOccurrences(of: "tch", with: "ch")
            .replacingOccurrences(of: "tz", with: "c")
            .replacingOccurrences(of: "ts", with: "c")
            .replacingOccurrences(of: "rr", with: "r")
            .replacingOccurrences(of: "th", with: "t")
            .replacingOccurrences(of: "ph", with: "p")
            .replacingOccurrences(of: "eh", with: "e")
            .replacingOccurrences(of: "oh", with: "o")
            .replacingOccurrences(of: "x", with: "kh")
            .replacingOccurrences(of: "q", with: "k")
            .replacingOccurrences(of: "'", with: "")
        return text
    }

    private static func romanKey(_ word: String) -> String {
        let mappings: [Character: String] = [
            "ա":"a", "բ":"b", "գ":"g", "դ":"d", "ե":"e", "զ":"z", "է":"e", "ը":"y", "թ":"t", "ժ":"zh",
            "ի":"i", "լ":"l", "խ":"kh", "ծ":"c", "կ":"k", "հ":"h", "ձ":"dz", "ղ":"gh", "ճ":"ch", "մ":"m",
            "յ":"y", "ն":"n", "շ":"sh", "ո":"o", "չ":"ch", "պ":"p", "ջ":"j", "ռ":"r", "ս":"s", "վ":"v",
            "տ":"t", "ր":"r", "ց":"c", "ւ":"w", "փ":"p", "ք":"k", "օ":"o", "ֆ":"f", "և":"ev", "\0":"u"
        ]
        return word.lowercased().replacingOccurrences(of: "ու", with: "\0").map { mappings[$0] ?? String($0) }.joined()
    }

    private static func caseMatched(_ word: String, raw: String) -> String {
        let letters = raw.filter(\.isLetter)
        if letters.count > 1 && letters.allSatisfy(\.isUppercase) { return word.replacingOccurrences(of: "և", with: "եվ").uppercased() }
        guard letters.first?.isUppercase == true else { return word }
        if word.hasPrefix("և") { return "Եվ" + word.dropFirst() }
        guard let first = word.first else { return word }
        return String(first).uppercased() + word.dropFirst()
    }
}

/// A memory-mapped front-coded file with one sparse checkpoint per 32 records.
/// Searches inspect at most 224 records: no expansion into hundreds of thousands of Swift strings.
private struct CompactArmenianLexicon {
    struct Entry { let key: String; let word: String }
    struct Checkpoint { let key: String; let offset: Int }
    let data: Data
    let recordsStart: Int
    let checkpoints: [Checkpoint]

    static func load() -> Self? {
        let environmentURL = ProcessInfo.processInfo.environment["NAIRI_LEXICON_PATH"].map(URL.init(fileURLWithPath:))
        let sourceURL = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Resources/ArmenianReformed.lexicon")
        let urls = [environmentURL, Bundle.main.url(forResource: "ArmenianReformed", withExtension: "lexicon"), sourceURL].compactMap { $0 }
        for url in urls {
            if let data = try? Data(contentsOf: url, options: .mappedIfSafe), let lexicon = Self(data: data) { return lexicon }
        }
        return nil
    }

    init?(data: Data) {
        guard data.count >= 16, Array(data[0..<4]) == Array("NAI1".utf8) else { return nil }
        func uint32(_ offset: Int) -> Int {
            (0..<4).reduce(0) { $0 | Int(data[offset + $1]) << ($1 * 8) }
        }
        let count = uint32(8)
        let indexLength = uint32(12)
        guard count > 0, count < 10_000, indexLength <= data.count - 16 else { return nil }
        let start = 16 + indexLength
        var position = 16
        var index: [Checkpoint] = []
        index.reserveCapacity(count)
        for _ in 0..<count {
            guard position + 5 <= start else { return nil }
            let offset = uint32(position)
            let length = Int(data[position + 4])
            position += 5
            guard position + length <= start, start + offset < data.count else { return nil }
            let key = String(decoding: data[position..<(position + length)], as: UTF8.self)
            index.append(.init(key: key, offset: offset))
            position += length
        }
        self.data = data; self.recordsStart = start; self.checkpoints = index
    }

    func lookup(key: String, maximum: Int) -> [Entry] {
        var low = 0, high = checkpoints.count
        while low < high {
            let middle = (low + high) / 2
            if checkpoints[middle].key < key { low = middle + 1 } else { high = middle }
        }
        let block = max(0, low - 1)
        var position = recordsStart + checkpoints[block].offset
        var previous: [UInt8] = []
        var results: [Entry] = []
        var inspected = 0
        while position + 3 <= data.count && inspected < maximum + 32 {
            let prefix = Int(data[position]), suffix = Int(data[position + 1]), length = Int(data[position + 2])
            position += 3
            guard prefix <= previous.count, position + suffix + length <= data.count else { break }
            let bytes = Array(previous.prefix(prefix)) + data[position..<(position + suffix)]
            let entryKey = String(decoding: bytes, as: UTF8.self)
            position += suffix
            if entryKey.hasPrefix(key) {
                let scalars = data[position..<(position + length)].compactMap { UnicodeScalar(0x0560 + Int($0)) }
                let word = String(String.UnicodeScalarView(scalars))
                results.append(.init(key: entryKey, word: word))
                if results.count >= maximum { break }
            } else if entryKey > key { break }
            position += length
            previous = bytes
            inspected += 1
        }
        return results
    }
}
