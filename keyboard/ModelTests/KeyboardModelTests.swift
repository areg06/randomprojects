import XCTest
@testable import Nairi

@MainActor
final class KeyboardModelTests: XCTestCase {
    private func makeModel() -> KeyboardModel {
        let suite = "NairiModelTests.\(UUID().uuidString)"
        let preferences = UserDefaults(suiteName: suite)!
        preferences.removePersistentDomain(forName: suite)
        return KeyboardModel(preferenceNamespace: "test", preferences: preferences)
    }

    func testTransliterationReplacesDigraphAndBackspaceRestoresFirstLetter() {
        let model = makeModel()
        let document = Document(model)
        model.mode = .transliteration
        model.type("s")
        XCTAssertEqual(document.before, "Ս")
        model.type("h")
        XCTAssertEqual(document.before, "Շ")
        XCTAssertEqual(model.context, document.before)
        model.deleteBackward()
        XCTAssertEqual(document.before, "Ս")
        model.type("a")
        XCTAssertEqual(document.before, "Սա")
        model.space()
        model.type("h")
        XCTAssertEqual(document.before, "Սա հ")
    }

    func testExternalCursorMoveRevalidatesLiveContextBeforeReplacingComposition() {
        let model = makeModel()
        let document = Document(model, before: "First ")
        model.mode = .transliteration
        model.type("s")
        let originalDeleteCount = document.deleteCount
        document.before = "A different place " // Host changed before notifying the keyboard.
        model.type("h")
        XCTAssertEqual(document.before, "A different place հ")
        XCTAssertEqual(document.deleteCount, originalDeleteCount, "A stale composition must not delete text at the new cursor.")
        XCTAssertEqual(model.context, document.before)
    }

    func testUnavailableContextNeverDeletesCachedComposition() {
        let model = makeModel()
        let document = Document(model)
        model.mode = .transliteration
        model.type("s")
        document.contextAvailable = false
        let previousDeletes = document.deleteCount
        model.type("h")
        XCTAssertEqual(document.deleteCount, previousDeletes)
        XCTAssertEqual(document.before, "Սհ", "Hidden context must not delete prior output or force every letter uppercase.")
    }

    func testSuggestionReplacesSelectionWithoutDeletingPrecedingText() {
        let model = makeModel()
        let document = Document(model, before: "Keep this ")
        document.selection = "selected words"
        model.acceptSuggestion("բարև")
        XCTAssertEqual(document.deleteCount, 0)
        XCTAssertEqual(document.before, "Keep this բարև ")
        XCTAssertNil(document.selection)
    }

    func testSuggestionUsesLiveWordAfterExternalEdit() {
        let model = makeModel()
        model.language = .english
        let document = Document(model, before: "hel")
        document.before = "Keep tha"
        model.acceptSuggestion("thanks")
        XCTAssertEqual(document.before, "Keep thanks ")
        XCTAssertEqual(document.deleteCount, 0, "The unchanged prefix must not be deleted.")
    }

    func testCurlyApostropheSuggestionReplacesWholeWord() {
        let model = makeModel()
        model.language = .english
        let document = Document(model, before: "let’")
        model.acceptSuggestion("let’s")
        XCTAssertEqual(document.before, "let’s ")
        XCTAssertEqual(document.deleteCount, 0, "Appending to the matching prefix needs no deletion.")
    }

    func testCursorGestureCommitsComposition() {
        let model = makeModel()
        let document = Document(model, before: "abc ")
        model.mode = .transliteration
        model.type("s")
        model.onMoveCursor = { offset in
            XCTAssertEqual(offset, -1)
            document.before.removeLast()
            model.updateContext(document.before)
        }
        model.moveCursor(by: -1)
        let deletes = document.deleteCount
        model.type("h")
        XCTAssertEqual(document.before, "abc հ")
        XCTAssertEqual(document.deleteCount, deletes)
    }

    func testNativeArmenianTitlecaseAndCapsLock() {
        let model = makeModel()
        model.mode = .native
        let document = Document(model)
        XCTAssertEqual(model.displayText("ու"), "Ու")
        XCTAssertEqual(model.displayText("և"), "Եվ")
        model.type("ու")
        XCTAssertEqual(document.before, "Ու")
        XCTAssertFalse(model.isShifted)
        model.shift()
        model.shift()
        XCTAssertTrue(model.capsLock)
        XCTAssertEqual(model.displayText("ու"), "ՈՒ")
        XCTAssertEqual(model.displayText("և"), "ԵՎ")
    }

    func testCapsLockTransliterationUsesUppercaseMultiCharacterLetters() {
        let model = makeModel()
        let document = Document(model)
        model.mode = .transliteration
        model.shift(); model.shift()
        XCTAssertTrue(model.capsLock)
        model.type("u")
        XCTAssertEqual(document.before, "ՈՒ")
    }

    func testDoubleSpaceAddsArmenianPunctuation() {
        let model = makeModel()
        let document = Document(model, before: "Բարև")
        model.space(); model.space()
        XCTAssertEqual(document.before, "Բարև։ ")
        XCTAssertTrue(model.isShifted)
    }

    func testSynchronousHostCallbacksDoNotDuplicateEdits() {
        let model = makeModel()
        let document = Document(model)
        document.echoChanges = true
        model.mode = .transliteration
        model.type("s"); model.type("h"); model.type("a")
        XCTAssertEqual(document.before, "Շա")
        XCTAssertEqual(model.context, "Շա")
    }

    func testFreshInstallStartsWithLatinArmenianMode() {
        XCTAssertEqual(makeModel().mode, .transliteration)
    }

    func testFallbackAppendsWithoutDeletingAnUnchangedPrefix() {
        let model = makeModel()
        let document = Document(model, before: " ")
        for letter in String(repeating: "a", count: 100) { model.type(String(letter)) }
        XCTAssertEqual(document.deleteCount, 0)
        XCTAssertEqual(document.before, " " + String(repeating: "ա", count: 100))
    }

    func testNativeMarkedTextUpdatesWithoutProxyDeleteLoops() {
        let model = makeModel()
        let document = Document(model, nativeMarkedText: true)
        model.type("s"); model.type("h"); model.type("a")
        XCTAssertEqual(document.before, "Շա")
        XCTAssertEqual(document.deleteCount, 0)
        XCTAssertEqual(document.markCount, 3)
        XCTAssertEqual(document.markSelection, NSRange(location: 2, length: 0))
        model.space()
        XCTAssertEqual(document.before, "Շա ")
        XCTAssertEqual(document.unmarkCount, 1)
    }

    func testMarkedCompositionWorksWhenHostHidesContext() {
        let model = makeModel()
        let document = Document(model, nativeMarkedText: true)
        document.contextAvailable = false
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, "Շ")
        XCTAssertEqual(document.deleteCount, 0)
    }

    func testMarkedCompositionCanExcludeMarkedTextFromContext() {
        let model = makeModel()
        let document = Document(model, before: "Keep ", nativeMarkedText: true)
        document.excludesMarkedText = true
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, "Keep շ")
        XCTAssertEqual(model.rawComposition, "sh")
    }

    func testTransliterationReplacingSelectionPreservesFirstDigraph() {
        let model = makeModel()
        let document = Document(model, before: "Keep ", nativeMarkedText: true)
        document.selection = "selected"
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, "Keep շ")
        XCTAssertEqual(document.deleteCount, 0)
    }

    func testReplacingSelectionWhenHostExcludesMarkedTextKeepsDigraph() {
        let model = makeModel()
        let document = Document(model, before: "Keep ", nativeMarkedText: true)
        document.selection = "selected"
        document.excludesMarkedText = true
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, "Keep շ")
        XCTAssertEqual(model.context, "Keep շ")
        XCTAssertEqual(document.deleteCount, 0)
    }

    func testDeletingSelectionPreservesBeforeContext() {
        let model = makeModel()
        let document = Document(model, before: "Keep ")
        document.selection = "selected"
        model.deleteBackward()
        XCTAssertEqual(document.before, "Keep ")
        XCTAssertEqual(model.context, "Keep ")
    }

    func testBoundedHostContextPreservesNativeDigraphComposition() {
        let model = makeModel()
        let prefix = String(repeating: "x", count: 100) + " "
        let document = Document(model, before: prefix, nativeMarkedText: true)
        document.contextLimit = 50
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, prefix + "շ")
        XCTAssertEqual(model.rawComposition, "sh")
        XCTAssertEqual(document.deleteCount, 0)
    }

    func testBoundedContextBeforeMarkPreservesNativeDigraphComposition() {
        let model = makeModel()
        let prefix = String(repeating: "x", count: 100) + " "
        let document = Document(model, before: prefix, nativeMarkedText: true)
        document.contextLimit = 50
        document.excludesMarkedText = true
        model.type("s"); model.type("h")
        XCTAssertEqual(document.before, prefix + "շ")
        XCTAssertEqual(model.rawComposition, "sh")
        XCTAssertEqual(document.deleteCount, 0)
    }

    func testKeepLatinCandidateCommitsExactRawWord() {
        let model = makeModel()
        let document = Document(model)
        for letter in "barev" { model.type(String(letter)) }
        let latin = model.compositionCandidates.first { $0.kind == .latin }
        XCTAssertEqual(latin?.text, "Barev")
        if let latin { model.acceptCandidate(latin) }
        XCTAssertEqual(document.before, "Barev ")
        XCTAssertTrue(model.rawComposition.isEmpty)
    }

    func testCandidateDoesNotAutomaticallyReplacePhoneticWord() {
        let model = makeModel()
        let document = Document(model, before: " ")
        for letter in "che" { model.type(String(letter)) }
        XCTAssertEqual(document.before, " " + Transliterator.transliterate("che"))
        XCTAssertFalse(model.compositionCandidates.isEmpty)
        XCTAssertEqual(model.compositionCandidates.last?.kind, .latin)
        XCTAssertLessThanOrEqual(model.compositionCandidates.count, 3)
    }

    func testUndoLastConversionRestoresOriginalLatinOnce() {
        let model = makeModel()
        let document = Document(model)
        for letter in "barev" { model.type(String(letter)) }
        model.space()
        XCTAssertTrue(model.canUndoConversion)
        model.undoLastConversion()
        XCTAssertEqual(document.before, "Barev ")
        XCTAssertFalse(model.canUndoConversion)
        model.undoLastConversion()
        XCTAssertEqual(document.before, "Barev ")
    }

    func testUndoNeverDeletesTextAfterExternalEdit() {
        let model = makeModel()
        let document = Document(model)
        model.type("s"); model.type("h"); model.space()
        document.before = "An unrelated word "
        let deletes = document.deleteCount
        model.undoLastConversion()
        XCTAssertEqual(document.before, "An unrelated word ")
        XCTAssertEqual(document.deleteCount, deletes)
    }

    func testDeletingSpaceReopensRawCompositionForBackspace() {
        let model = makeModel()
        let document = Document(model, nativeMarkedText: true)
        model.type("s"); model.type("h"); model.space()
        model.deleteBackward()
        XCTAssertEqual(document.before, "Շ")
        XCTAssertEqual(model.rawComposition, "Sh")
        model.deleteBackward()
        XCTAssertEqual(document.before, "Ս")
        XCTAssertEqual(model.rawComposition, "S")
    }

    func testManualArmenianCandidateReplacesMarkedWordAndCommitsSpace() {
        let model = makeModel()
        let document = Document(model, before: " ", nativeMarkedText: true)
        for letter in "che" { model.type(String(letter)) }
        let candidate = model.compositionCandidates.first { $0.text == "չէ" }
        XCTAssertTrue(candidate != nil)
        if let candidate { model.acceptCandidate(candidate) }
        XCTAssertEqual(document.before, " չէ ")
        XCTAssertEqual(document.deleteCount, 0)
        XCTAssertTrue(model.canUndoConversion)
        model.undoLastConversion()
        XCTAssertEqual(document.before, " che ")
    }

    func testStaleCandidateNeverReplacesAnExternalSelection() {
        let model = makeModel()
        let document = Document(model, before: " ")
        model.type("s"); model.type("h")
        let candidate = model.compositionCandidates.last!
        let previousDeletes = document.deleteCount
        document.before = "Other "
        document.selection = "selected"
        model.acceptCandidate(candidate)
        XCTAssertEqual(document.before, "Other ")
        XCTAssertEqual(document.selection, "selected")
        XCTAssertEqual(document.deleteCount, previousDeletes)
    }

    func testBoundedContextStillAllowsUndoOfLastOwnedWord() {
        let model = makeModel()
        let prefix = String(repeating: "x", count: 100) + " "
        let document = Document(model, before: prefix, nativeMarkedText: true)
        document.contextLimit = 50
        model.type("s"); model.type("h"); model.space()
        model.undoLastConversion()
        XCTAssertEqual(document.before, prefix + "sh ")
    }

    func testApostropheModifierSurvivesSwitchingToNumbers() {
        let model = makeModel()
        let document = Document(model, before: " ")
        model.type("e")
        model.page = .numbers
        model.type("’")
        XCTAssertEqual(document.before, " է")
        XCTAssertEqual(model.rawComposition, "e'")
        model.deleteBackward()
        XCTAssertEqual(document.before, " ե")
    }

    func testInsertLiteralRoutesSupportedApostropheToComposition() {
        let model = makeModel()
        let document = Document(model, before: " ")
        model.type("k")
        model.page = .numbers
        model.insertLiteral("'")
        XCTAssertEqual(document.before, " ք")
    }

    func testEnablingCapsLockPreservesPreviouslyTypedLetters() {
        let model = makeModel()
        let document = Document(model, before: " ")
        model.type("a"); model.type("b")
        model.shift(); model.shift(); model.type("u")
        XCTAssertEqual(document.before, " աբՈՒ")
    }

    func testASCIIFieldPreservesLiteralEnglishAndDoesNotPersistLanguageChange() {
        let model = makeModel()
        let document = Document(model)
        model.prefersASCIIInput = true
        for letter in "areg@example.com" { model.type(String(letter)) }
        XCTAssertEqual(document.before, "areg@example.com")
        XCTAssertTrue(model.rawComposition.isEmpty)
        XCTAssertEqual(model.language, .armenian)
        XCTAssertEqual(model.rows.first?.first?.primary, "q")
    }

}

@MainActor
private final class Document {
    var before: String
    var selection: String?
    var contextAvailable = true
    var echoChanges = false
    var deleteCount = 0
    var markCount = 0
    var unmarkCount = 0
    var markLength: Int?
    var markSelection: NSRange?
    var excludesMarkedText = false
    var contextLimit: Int?
    private unowned let model: KeyboardModel

    init(_ model: KeyboardModel, before: String = "", nativeMarkedText: Bool = false) {
        self.model = model
        self.before = before
        model.updateContext(before)
        model.onReadContext = { [weak self] in
            guard let self, self.contextAvailable else { return nil }
            var text = self.before
            if self.excludesMarkedText, let markLength = self.markLength { text = String(text.dropLast(markLength)) }
            if let limit = self.contextLimit { text = String(text.suffix(limit)) }
            return text
        }
        model.onHasSelection = { [weak self] in self?.selection != nil }
        if nativeMarkedText {
            model.onSetMarkedText = { [weak self] text, range in
                guard let self else { return }
                if let length = self.markLength { self.before.removeLast(length) }
                self.selection = nil
                self.before += text
                self.markLength = text.count
                self.markSelection = range
                self.markCount += 1
                if self.echoChanges { model.updateContext(self.before); model.abandonComposition() }
            }
            model.onUnmarkText = { [weak self] in
                self?.markLength = nil
                self?.unmarkCount += 1
            }
        }
        model.onInsert = { [weak self] text in
            guard let self else { return }
            self.selection = nil
            self.before += text
            if self.echoChanges { model.updateContext(self.before); model.resetComposition() }
        }
        model.onDelete = { [weak self] in
            guard let self else { return }
            self.deleteCount += 1
            if self.selection != nil { self.selection = nil }
            else if !self.before.isEmpty { self.before.removeLast() }
            if self.echoChanges { model.updateContext(self.before); model.resetComposition() }
        }
    }
}
