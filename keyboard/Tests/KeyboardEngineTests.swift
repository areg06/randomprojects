import Foundation

@main
enum KeyboardEngineTests {
    static func main() {
        var checks = 0
        func expect(_ condition: @autoclosure () -> Bool, _ message: String) {
            checks += 1
            guard condition() else {
                fputs("FAIL: \(message)\n", stderr)
                exit(1)
            }
        }

        let armenian = KeyboardLayouts.rows(for: .armenian)
        let reachable = Set(armenian.flatMap { $0 }.flatMap { [$0.primary] + $0.alternatives }.joined())
        for codePoint in 0x0561...0x0587 {
            let scalar = UnicodeScalar(codePoint)!
            expect(reachable.contains(Character(scalar)), "Armenian \(scalar) must be reachable")
        }
        expect(armenian.flatMap { $0 }.contains { $0.primary == "ու" }, "Modern ու must have a direct key")
        expect(KeyboardLayouts.rows(for: .english).flatMap { $0 }.count == 26, "English alphabet is complete")
        let russian = Set(KeyboardLayouts.rows(for: .russian).flatMap { $0 }.flatMap { [$0.primary] + $0.alternatives }.joined())
        for character in "абвгдеёжзийклмнопрстуфхцчшщъыьэюя" {
            expect(russian.contains(character), "Russian \(character) must be reachable")
        }
        expect(KeyboardLayouts.rows(for: .armenian, mode: .transliteration).first?.first?.primary == "q", "Translit keyboard emits Latin input")
        expect(KeyboardLayouts.rows(for: .english, mode: .transliteration) == KeyboardLayouts.rows(for: .english), "Translit applies only to Armenian")

        let transliterations = [
            ("barev dzez", "բարև ձեզ"),
            ("sh ch zh kh ts dz gh ev vo ye", "շ չ ժ խ ց ձ ղ և ո ե"),
            ("Barev", "Բարև"),
            ("BAREV", "ԲԱՐԵՎ"),
            ("Sh", "Շ"),
            ("SH", "Շ"),
            ("u U", "ու Ու"),
            ("shnorhakalutyun", "շնորհակալություն"),
            ("tch th ph rr eh oh", "ճ թ փ ռ է օ"),
            ("բարև 🙂 123!\n", "բարև 🙂 123!\n"),
            ("", ""),
            ("s", "ս"),
            ("sh", "շ")
        ]
        for (input, output) in transliterations {
            expect(Transliterator.transliterate(input) == output, "Transliteration \(input) → \(output); received \(Transliterator.transliterate(input))")
        }
        expect(Transliterator.transliterate("a\u{301}") == "ա\u{301}", "Combining marks must remain intact")
        expect(Transliterator.transliterate("Evropa") == "Եվրոպա", "Initial ev must preserve separate եվ in Europe")
        expect(Transliterator.transliterate("yev") == "և", "Initial yev is a supported form of and")
        expect(Transliterator.transliterate("Yevropa") == "Եվրոպա", "Initial yev before more letters")
        expect(Transliterator.transliterate("hayeli") == "հայելի", "Internal ye must retain յ")
        expect(Transliterator.transliterate("avor") == "ավոր", "Internal vo must retain վ")
        expect(Transliterator.transliterate("tzar") == "ծար", "tz explicitly types ծ; dictionary suggestions can resolve ռ")
        expect(Transliterator.transliterate("t’") == "թ", "Curly apostrophe modifier accepted")
        expect(KeyboardLayouts.numberRows.flatMap { $0 }.contains { $0.primary == "֏" }, "Dram symbol available")
        expect(KeyboardLayouts.symbolRows.flatMap { $0 }.contains { $0.primary == "։" }, "Armenian punctuation available")

        expect(SuggestionEngine.suggestions(before: "բա", language: .armenian) == ["բարև", "բարի", "բավական"], "Armenian prefix completions")
        expect(SuggestionEngine.suggestions(before: "Բա", language: .armenian).first == "Բարև", "Sentence case completions")
        expect(SuggestionEngine.suggestions(before: "ԲԱ", language: .armenian).first == "ԲԱՐԵՎ", "Uppercase completions")
        expect(SuggestionEngine.suggestions(before: "բարև ", language: .armenian).first == "քեզ", "Next words after whitespace")
        expect(SuggestionEngine.suggestions(before: "good ", language: .english) == ["morning", "evening", "night"], "English next words")
        expect(SuggestionEngine.suggestions(before: "при", language: .russian).first == "привет", "Russian prefix completions")
        expect(SuggestionEngine.suggestions(before: "zzzzzz", language: .english).isEmpty, "Unknown prefixes must not receive unrelated suggestions")
        expect(SuggestionEngine.suggestions(before: "", language: .armenian).count == 3, "Useful opening suggestions")
        expect(SuggestionEngine.suggestions(before: "hello\n", language: .english).first == "there", "Newline commits current word")
        expect(SuggestionEngine.suggestions(before: "hello, ", language: .english).first == "there", "Punctuation commits current word")

        print("Passed \(checks) keyboard engine checks.")
    }
}
