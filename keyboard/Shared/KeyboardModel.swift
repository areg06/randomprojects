import SwiftUI
import UIKit

enum KeyboardTheme: String, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var title: String { rawValue.capitalized }
}

/// Text conversion and preferences remain in the keyboard process.
@MainActor
final class KeyboardModel: ObservableObject {
    @Published var language: KeyboardLanguage = .armenian {
        didSet { resetComposition(); clearLastCommit(); savePreferences(); refreshSuggestions() }
    }
    @Published var mode: KeyboardLayoutMode = .transliteration {
        didSet { resetComposition(); clearLastCommit(); savePreferences(); refreshSuggestions() }
    }
    @Published var theme: KeyboardTheme = .system { didSet { savePreferences() } }
    @Published var suggestionsEnabled = true { didSet { savePreferences(); refreshSuggestions() } }
    @Published var keyHintsEnabled = true { didSet { savePreferences() } }
    @Published private(set) var context = ""
    @Published private(set) var suggestions: [String] = []
    @Published private(set) var rawComposition = ""
    @Published private(set) var compositionCandidates: [TransliterationCandidate] = []
    @Published private(set) var canUndoConversion = false
    @Published private(set) var isShifted = true
    @Published private(set) var capsLock = false
    @Published var page: Page = .letters
    @Published var showsSettings = false
    @Published var alternatives: [String] = []
    @Published var needsInputModeSwitchKey = true
    @Published var returnKeyTitle = "return"
    @Published var compact = false
    /// Host email, URL, and ASCII fields use literal Latin without changing the saved language.
    @Published var prefersASCIIInput = false {
        didSet {
            guard prefersASCIIInput != oldValue else { return }
            resetComposition(); clearLastCommit(); updateCapitalization(); refreshSuggestions()
        }
    }

    enum Page { case letters, numbers, symbols, emoji }
    /// A nil result means context is unavailable; selection is queried separately when supported.
    var onReadContext: (() -> String?)?
    var onHasSelection: (() -> Bool)?
    var onInsert: ((String) -> Void)?
    var onDelete: (() -> Void)?
    var onMoveCursor: ((Int) -> Void)?
    var onNextKeyboard: (() -> Void)?
    var onInputModeList: ((UIView, UIEvent) -> Void)?
    /// Native input methods replace only the text owned by the active composition.
    var onSetMarkedText: ((String, NSRange) -> Void)?
    var onUnmarkText: (() -> Void)?

    private let preferences: UserDefaults
    private let namespace: String
    private var renderedComposition = ""
    private var compositionPrefix = ""
    private var nativeMarkActive = false
    private var forceFallbackComposition = false
    private var literalComposition = false
    private var uppercaseComposition = false
    private var isMutating = false
    private var lastShiftTap = Date.distantPast
    private var lastSpaceTap = Date.distantPast
    private var lastCommit: CommittedWord?

    private struct CommittedWord {
        let raw: String
        let rendered: String
        let prefix: String
        let delimiter: String
        let literal: Bool
        let uppercase: Bool
        var expectedContext: String { prefix + rendered + delimiter }
    }

    init(preferenceNamespace: String = "keyboard", preferences: UserDefaults = .standard) {
        self.namespace = preferenceNamespace
        self.preferences = preferences
        if let value = preferences.string(forKey: "\(preferenceNamespace).language"), let parsed = KeyboardLanguage(rawValue: value) { language = parsed }
        if let value = preferences.string(forKey: "\(preferenceNamespace).mode"), let parsed = KeyboardLayoutMode(rawValue: value) { mode = parsed }
        if let value = preferences.string(forKey: "\(preferenceNamespace).theme"), let parsed = KeyboardTheme(rawValue: value) { theme = parsed }
        if preferences.object(forKey: "\(preferenceNamespace).suggestions") != nil { suggestionsEnabled = preferences.bool(forKey: "\(preferenceNamespace).suggestions") }
        if preferences.object(forKey: "\(preferenceNamespace).hints") != nil { keyHintsEnabled = preferences.bool(forKey: "\(preferenceNamespace).hints") }
        refreshSuggestions()
    }

    var rows: [[KeyboardKey]] {
        switch page {
        case .letters: return KeyboardLayouts.rows(for: prefersASCIIInput ? .english : language, mode: language == .armenian && !prefersASCIIInput ? mode : .native)
        case .numbers: return KeyboardLayouts.numberRows
        case .symbols: return KeyboardLayouts.symbolRows
        case .emoji: return []
        }
    }
    var isTransliterating: Bool { wantsTransliteration && page == .letters }
    private var wantsTransliteration: Bool { language == .armenian && mode == .transliteration && !prefersASCIIInput }
    var languageLabel: String { prefersASCIIInput ? "English" : language.title }
    var letterPageTitle: String { language == .armenian && mode == .native && !prefersASCIIInput ? "ԱԲԳ" : "ABC" }
    var undoLatinText: String? { canUndoConversion ? lastCommit?.raw : nil }

    func updateContext(_ newContext: String) {
        guard !isMutating else { return }
        if context != newContext {
            // Some hosts expose the text before an active mark, excluding the mark itself.
            if adoptOwnedCompositionContext(newContext) || adoptLastCommitContext(newContext) { return }
            abandonComposition()
            context = newContext
            clearLastCommit()
        }
        updateCapitalization()
        refreshSuggestions()
    }

    /// Commit our own marked text before a user changes language, mode, or keyboard page.
    func resetComposition() {
        guard !isMutating else { return }
        commitNativeMark()
        clearCompositionState()
    }

    /// External selection/document changes invalidate ownership; never edit the new selection.
    func abandonComposition() {
        guard !isMutating else { return }
        clearCompositionState()
        clearLastCommit()
    }

    func cycleLanguage() {
        let all = KeyboardLanguage.allCases
        guard let current = all.firstIndex(of: language) else { return }
        language = all[(current + 1) % all.count]
        page = .letters
        alternatives = []
        updateCapitalization()
    }

    func toggleMode() {
        if language != .armenian { language = .armenian }
        mode = mode == .native ? .transliteration : .native
        page = .letters
        alternatives = []
    }

    func shift() {
        let now = Date()
        if capsLock {
            resetComposition(); capsLock = false; isShifted = false
        } else if now.timeIntervalSince(lastShiftTap) < 0.32 {
            // Starting a new composition avoids recasing letters already typed.
            resetComposition(); capsLock = true; isShifted = true
        } else { isShifted.toggle() }
        lastShiftTap = now
    }

    func type(_ value: String) {
        synchronizeBeforeEditing()
        alternatives = []
        if isModifierApostrophe(value) {
            appendToComposition("'")
        } else if isTransliterating && !value.isEmpty && value.unicodeScalars.allSatisfy({ CharacterSet.letters.contains($0) && $0.isASCII }) {
            appendToComposition(displayText(value))
        } else {
            resetComposition(); clearLastCommit()
            insert(page == .letters ? displayText(value) : value)
        }
        if !capsLock { isShifted = false }
        refreshSuggestions()
    }

    func insertLiteral(_ value: String) {
        // The apostrophe lives on the symbols page; switching pages must not lose its Latin stem.
        if isModifierApostrophe(value) { type(value); return }
        synchronizeBeforeEditing()
        alternatives = []
        resetComposition(); clearLastCommit()
        insert(value)
        updateCapitalization()
        refreshSuggestions()
    }

    func deleteBackward() {
        synchronizeBeforeEditing()
        alternatives = []
        if !rawComposition.isEmpty && ownsRenderedSuffix {
            rawComposition.removeLast()
            replaceComposition(with: compositionText())
            if rawComposition.isEmpty { commitNativeMark(); clearCompositionState() }
        } else if let committed = lastCommit, committed.delimiter == " ", context == committed.expectedContext, onHasSelection?() != true {
            // First delete removes the boundary. Subsequent edits recover the exact Latin keystrokes.
            performDelete()
            rawComposition = committed.raw
            renderedComposition = committed.rendered
            compositionPrefix = committed.prefix
            uppercaseComposition = committed.uppercase
            literalComposition = committed.literal
            forceFallbackComposition = true
            nativeMarkActive = false
            clearLastCommit()
        } else {
            resetComposition(); clearLastCommit(); performDelete()
        }
        updateCapitalization()
        refreshSuggestions()
    }

    func space() {
        synchronizeBeforeEditing()
        let now = Date()
        let hadComposition = !rawComposition.isEmpty
        let saved = hadComposition ? CommittedWord(raw: rawComposition, rendered: renderedComposition, prefix: compositionPrefix, delimiter: " ", literal: literalComposition, uppercase: uppercaseComposition) : nil
        resetComposition()
        let beforeTrailingSpace = context.dropLast()
        let endsWithLetterOrNumber = beforeTrailingSpace.last.map { $0.isLetter || $0.isNumber } ?? false
        if now.timeIntervalSince(lastSpaceTap) < 0.35 && context.hasSuffix(" ") && endsWithLetterOrNumber && !prefersASCIIInput {
            performDelete()
            insert(language == .armenian ? "։ " : ". ")
            lastSpaceTap = .distantPast
            clearLastCommit()
        } else {
            insert(" ")
            lastSpaceTap = now
            lastCommit = saved
            canUndoConversion = saved.map { $0.raw != $0.rendered } ?? false
        }
        updateCapitalization()
        refreshSuggestions()
    }

    func newline() { insertLiteral("\n") }

    func moveCursor(by offset: Int) {
        guard offset != 0 else { return }
        resetComposition(); clearLastCommit()
        onMoveCursor?(offset)
    }

    func acceptCandidate(_ candidate: TransliterationCandidate) {
        let expectedRaw = rawComposition
        synchronizeBeforeEditing()
        guard !expectedRaw.isEmpty, rawComposition == expectedRaw, ownsRenderedSuffix,
              compositionCandidates.contains(candidate) else { return }
        replaceComposition(with: candidate.text)
        literalComposition = candidate.kind == .latin
        space()
    }

    func undoLastConversion() {
        synchronizeBeforeEditing()
        guard rawComposition.isEmpty, let committed = lastCommit,
              committed.raw != committed.rendered,
              context == committed.expectedContext, onHasSelection?() != true else { return }
        replaceSuffix(committed.rendered + committed.delimiter, with: committed.raw + committed.delimiter)
        clearLastCommit()
        updateCapitalization(); refreshSuggestions()
    }

    func acceptSuggestion(_ suggestion: String) {
        synchronizeBeforeEditing()
        resetComposition(); clearLastCommit()
        let word = onHasSelection?() == true ? "" : String(context.reversed().prefix(while: { $0.isLetter || $0 == "'" || $0 == "’" }).reversed())
        var text = suggestion
        if word.first?.isUppercase == true || (word.isEmpty && isShifted) { text = suggestion.prefix(1).uppercased() + suggestion.dropFirst() }
        replaceSuffix(word, with: text + " ")
        if !capsLock { isShifted = false }
        refreshSuggestions()
    }

    func showAlternatives(for key: KeyboardKey) {
        guard !key.alternatives.isEmpty else { return }
        resetComposition()
        alternatives = key.alternatives.map { displayText($0) }
    }

    func displayText(_ text: String) -> String {
        guard isShifted else { return text }
        if text == "և" { return capsLock ? "ԵՎ" : "Եվ" }
        if text == "ու" { return capsLock ? "ՈՒ" : "Ու" }
        return text.uppercased()
    }

    private var ownsRenderedSuffix: Bool {
        nativeMarkActive || renderedComposition.isEmpty || context.hasSuffix(renderedComposition)
    }

    private func isModifierApostrophe(_ value: String) -> Bool {
        wantsTransliteration && !rawComposition.isEmpty && (value == "'" || value == "’") && rawComposition.last.map { "eotpkEOTPK".contains($0) } == true
    }

    private func appendToComposition(_ value: String) {
        if rawComposition.isEmpty {
            clearLastCommit()
            compositionPrefix = context
            uppercaseComposition = capsLock
            forceFallbackComposition = false
            literalComposition = false
        }
        rawComposition += value
        replaceComposition(with: compositionText())
    }

    private func synchronizeBeforeEditing() {
        if onHasSelection?() == true {
            let prefix = onReadContext?() ?? ""
            abandonComposition(); context = prefix; updateCapitalization(); return
        }
        guard let read = onReadContext else { return }
        guard let live = read() else {
            // Marked-text updates are safe without exposing surrounding private text.
            if nativeMarkActive { return }
            abandonComposition(); context = ""; return
        }
        if live != context {
            if adoptOwnedCompositionContext(live) || adoptLastCommitContext(live) { return }
            abandonComposition()
            context = live
            updateCapitalization()
        }
    }

    private func adoptOwnedCompositionContext(_ live: String) -> Bool {
        guard !rawComposition.isEmpty else { return false }
        if !renderedComposition.isEmpty, context.hasSuffix(live), live.hasSuffix(renderedComposition) {
            context = live
            compositionPrefix = String(live.dropLast(renderedComposition.count))
            return true
        }
        if nativeMarkActive, (!live.isEmpty || compositionPrefix.isEmpty), compositionPrefix.hasSuffix(live) {
            // A host may return a bounded window before the mark instead of including it.
            compositionPrefix = live
            context = live + renderedComposition
            return true
        }
        return false
    }

    private func adoptLastCommitContext(_ live: String) -> Bool {
        guard rawComposition.isEmpty, let committed = lastCommit,
              context == committed.expectedContext,
              committed.expectedContext.hasSuffix(live),
              live.hasSuffix(committed.rendered + committed.delimiter) else { return false }
        let prefix = String(live.dropLast(committed.rendered.count + committed.delimiter.count))
        context = live
        lastCommit = CommittedWord(raw: committed.raw, rendered: committed.rendered, prefix: prefix, delimiter: committed.delimiter, literal: committed.literal, uppercase: committed.uppercase)
        return true
    }

    private func insert(_ text: String) {
        isMutating = true
        context += text
        onInsert?(text)
        isMutating = false
    }

    private func performDelete() {
        isMutating = true
        if onHasSelection?() != true && !context.isEmpty { context.removeLast() }
        onDelete?()
        isMutating = false
    }

    private func compositionText() -> String {
        if literalComposition { return rawComposition }
        let text = Transliterator.transliterate(rawComposition)
        return uppercaseComposition ? text.replacingOccurrences(of: "և", with: "եվ").uppercased() : text
    }

    private func replaceComposition(with newText: String) {
        isMutating = true
        if let setMarked = onSetMarkedText, !forceFallbackComposition {
            context = compositionPrefix + newText
            nativeMarkActive = true
            setMarked(newText, NSRange(location: newText.utf16.count, length: 0))
        } else {
            replaceSuffix(renderedComposition, with: newText)
        }
        renderedComposition = newText
        // Selection replacement and bounded host contexts may expose a different prefix.
        if let live = onReadContext?(), !newText.isEmpty, live.hasSuffix(newText), onHasSelection?() != true {
            context = live
            compositionPrefix = String(live.dropLast(newText.count))
        }
        isMutating = false
    }

    /// Fallback for the in-app preview and for reopened committed words: edit only the changed suffix.
    private func replaceSuffix(_ oldText: String, with newText: String) {
        guard oldText.isEmpty || context.hasSuffix(oldText) else { return }
        let wasMutating = isMutating
        isMutating = true
        let common = zip(oldText, newText).prefix(while: { $0 == $1 }).count
        for _ in oldText.dropFirst(common) {
            if !context.isEmpty { context.removeLast() }
            onDelete?()
        }
        let addition = String(newText.dropFirst(common))
        context += addition
        if !addition.isEmpty { onInsert?(addition) }
        isMutating = wasMutating
    }

    private func commitNativeMark() {
        guard nativeMarkActive else { return }
        isMutating = true
        onUnmarkText?()
        nativeMarkActive = false
        isMutating = false
    }

    private func clearCompositionState() {
        rawComposition = ""; renderedComposition = ""; compositionPrefix = ""
        nativeMarkActive = false; forceFallbackComposition = false; literalComposition = false; uppercaseComposition = false
        compositionCandidates = []
    }

    private func clearLastCommit() { lastCommit = nil; canUndoConversion = false }

    private func refreshSuggestions() {
        if !rawComposition.isEmpty {
            compositionCandidates = ArmenianInputEngine.candidates(for: rawComposition, before: compositionPrefix, limit: 3)
        } else { compositionCandidates = [] }
        suggestions = suggestionsEnabled ? SuggestionEngine.suggestions(before: context, language: prefersASCIIInput ? .english : language) : []
    }

    private func updateCapitalization() {
        guard !capsLock else { return }
        if prefersASCIIInput { isShifted = false; return }
        if context.isEmpty { isShifted = true; return }
        if context.hasSuffix("\n") { isShifted = true; return }
        let trimmed = context.trimmingCharacters(in: .whitespaces)
        isShifted = context.last?.isWhitespace == true && trimmed.last.map { ".!?։՞՜".contains($0) } == true
    }

    private func savePreferences() {
        preferences.set(language.rawValue, forKey: "\(namespace).language")
        preferences.set(mode.rawValue, forKey: "\(namespace).mode")
        preferences.set(theme.rawValue, forKey: "\(namespace).theme")
        preferences.set(suggestionsEnabled, forKey: "\(namespace).suggestions")
        preferences.set(keyHintsEnabled, forKey: "\(namespace).hints")
    }
}
