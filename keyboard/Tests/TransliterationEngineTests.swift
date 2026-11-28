import Foundation

@main
enum TransliterationEngineTests {
    static func main() {
        var checks = 0
        func expect(_ condition: @autoclosure () -> Bool, _ message: String) {
            checks += 1
            guard condition() else { fputs("FAIL: \(message)\n", stderr); exit(1) }
        }
        let start = Date()
        let examples: [(String, String)] = [
            ("barev", "բարև"), ("che", "չէ"), ("ete", "եթե"), ("vonc", "ոնց"),
            ("chisht", "ճիշտ"), ("dzmer", "ձմեռ"), ("shnorhakalutyun", "շնորհակալություն"),
            ("shnorhakalutjun", "շնորհակալություն"), ("shnorhakalutyoun", "շնորհակալություն")
        ]
        for (raw, expected) in examples {
            let candidates = ArmenianInputEngine.candidates(for: raw)
            expect(candidates.first?.text == expected, "\(raw) suggests \(expected), got \(candidates.map(\.text))")
            expect(candidates.last == .init(text: raw, kind: .latin), "Raw Latin is always the last choice")
            expect(candidates.count <= 3, "Candidate row is bounded")
        }
        expect(ArmenianInputEngine.candidates(for: "or", before: "մի ").first?.text == "օր", "մի or suggests օր")
        expect(ArmenianInputEngine.candidates(for: "e", before: "լավ ").first?.text == "է", "լավ e suggests է")
        expect(ArmenianInputEngine.candidates(for: "CHE").first?.text == "ՉԷ", "All caps candidates")
        expect(ArmenianInputEngine.candidates(for: "Che").first?.text == "Չէ", "Titlecase candidates")
        expect(ArmenianInputEngine.candidates(for: "shnorhak").contains { $0.text == "շնորհակալություն" && $0.kind == .completion }, "Useful completion")
        let unknown = ArmenianInputEngine.candidates(for: "qqzzxxq")
        expect(unknown.contains { $0.text == Transliterator.transliterate("qqzzxxq") && $0.kind == .phonetic }, "Unknown words keep phonetic output")
        expect(unknown.last?.text == "qqzzxxq", "Unknown words also keep Latin")
        expect(ArmenianInputEngine.candidates(for: "").isEmpty, "Empty input has no composition choices")
        expect(ArmenianInputEngine.candidates(for: "barev", limit: 0).isEmpty, "Zero limit respected")
        expect(ArmenianInputEngine.candidates(for: "barev", limit: 1) == [.init(text: "barev", kind: .latin)], "One slot preserves exact Latin")
        expect(ArmenianInputEngine.candidates(for: "barev", limit: 20).count <= 3, "Large requested limits remain bounded")
        // This word is not in the editorial common-word list: it must come from the bundled dictionary.
        expect(ArmenianInputEngine.candidates(for: "banasteghtz").contains { $0.text == "բանաստեղծ" }, "Bundled lemma lookup works")
        expect(ArmenianInputEngine.candidates(for: "shakar").contains { $0.text == "շաքար" }, "Informal k also finds ք in bundled words")
        expect(ArmenianInputEngine.candidates(for: "ut").first == .init(text: "ություն", kind: .shortcut), "Optional utyun shortcut")
        expect(ArmenianInputEngine.candidates(for: "ak").first == .init(text: "ական", kind: .shortcut), "Optional akan shortcut")
        let warmStart = Date()
        for _ in 0..<100 { for raw in ["b", "ba", "bare", "barev", "che", "chisht", "dzmer", "qqzzxxq"] { _ = ArmenianInputEngine.candidates(for: raw) } }
        let milliseconds = Date().timeIntervalSince(warmStart) * 1_000 / 800
        print("Passed \(checks) candidate-engine checks; average warm query \(String(format: "%.3f", milliseconds)) ms; total \(String(format: "%.3f", Date().timeIntervalSince(start))) s.")
    }
}
