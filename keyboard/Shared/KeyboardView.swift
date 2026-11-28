import SwiftUI
import UIKit

private struct KeyboardPalette {
    let dark: Bool
    var background: Color { dark ? Color(red: 0.10, green: 0.11, blue: 0.15) : Color(red: 0.925, green: 0.93, blue: 0.95) }
    var key: Color { dark ? Color(red: 0.22, green: 0.23, blue: 0.28) : .white }
    var utility: Color { dark ? Color(red: 0.16, green: 0.17, blue: 0.22) : Color(red: 0.83, green: 0.85, blue: 0.89) }
    var text: Color { dark ? Color(red: 0.94, green: 0.94, blue: 0.98) : Color(red: 0.14, green: 0.15, blue: 0.22) }
    var secondary: Color { dark ? Color(red: 0.62, green: 0.64, blue: 0.72) : Color(red: 0.44, green: 0.46, blue: 0.53) }
    var accent: Color { Color(red: 0.32, green: 0.29, blue: 0.86) }
    var line: Color { dark ? Color.white.opacity(0.07) : Color.black.opacity(0.055) }
}

struct KeyboardView: View {
    @ObservedObject var model: KeyboardModel
    @Environment(\.colorScheme) private var colorScheme
    @State private var lastCursorStep = 0
    @State private var cursorDragging = false

    private var palette: KeyboardPalette {
        KeyboardPalette(dark: model.theme == .dark || (model.theme == .system && colorScheme == .dark))
    }
    private var keyHeight: CGFloat { model.compact ? 32 : 43 }
    private var rowSpacing: CGFloat { model.compact ? 5 : 7 }

    var body: some View {
        VStack(spacing: 0) {
            toolbar
            if model.showsSettings {
                settingsPanel
            } else if model.page == .emoji {
                emojiPanel
            } else {
                suggestionBar
                VStack(spacing: rowSpacing) {
                    ForEach(Array(model.rows.enumerated()), id: \.offset) { index, row in
                        keyboardRow(row, index: index)
                    }
                    bottomRow
                }
                .padding(.horizontal, 5)
                .padding(.bottom, model.compact ? 5 : 8)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: model.compact ? 226 : 300, alignment: .top)
        .background(palette.background)
        .foregroundStyle(palette.text)
        .environment(\.colorScheme, palette.dark ? .dark : .light)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Nairi keyboard")
    }

    private var toolbar: some View {
        HStack(spacing: 12) {
            HStack(spacing: 5) {
                Image(systemName: "square.grid.3x3.fill").font(.system(size: 11, weight: .semibold))
                Text("NAIRI").font(.system(size: 9, weight: .bold, design: .rounded)).tracking(1.7)
            }
            .foregroundStyle(palette.accent)
            Spacer(minLength: 0)
            if model.canUndoConversion {
                Button { model.undoLastConversion() } label: {
                    Image(systemName: "arrow.uturn.backward").font(.system(size: 14, weight: .medium)).frame(width: 24, height: 30)
                }
                .accessibilityLabel("Restore original Latin: " + (model.undoLatinText ?? ""))
                .accessibilityIdentifier("keyboard-undo")
            }
            if model.language == .armenian && !model.prefersASCIIInput {
                Button { model.toggleMode() } label: {
                    HStack(spacing: 4) {
                        Text("abc").font(.system(size: 11, weight: .medium))
                        Image(systemName: "arrow.right").font(.system(size: 8, weight: .semibold))
                        Text("հայ").font(.system(size: 11, weight: .semibold))
                    }
                    .foregroundStyle(model.mode == .transliteration ? palette.accent : palette.secondary)
                    .padding(.horizontal, 9).padding(.vertical, 5)
                    .background(model.mode == .transliteration ? palette.accent.opacity(0.11) : Color.clear, in: Capsule())
                }
                .accessibilityLabel(model.mode == .transliteration ? "Use Armenian letter keys" : "Type Armenian using Latin letters")
                .accessibilityIdentifier("keyboard-transliteration")
            }
            Button {
                model.resetComposition(); model.alternatives = []; model.showsSettings = false
                model.page = model.page == .emoji ? .letters : .emoji
            } label: { Image(systemName: model.page == .emoji ? "keyboard" : "face.smiling").font(.system(size: 17, weight: .regular)).frame(width: 27, height: 30) }
                .accessibilityLabel(model.page == .emoji ? "Show letter keys" : "Show emoji")
            Button { model.showsSettings.toggle(); model.alternatives = [] } label: {
                Image(systemName: model.showsSettings ? "xmark" : "slider.horizontal.3").font(.system(size: 15, weight: .medium)).frame(width: 27, height: 30)
            }
            .accessibilityLabel(model.showsSettings ? "Close keyboard settings" : "Keyboard settings")
            .accessibilityIdentifier("keyboard-settings")
        }
        .buttonStyle(.plain)
        .foregroundStyle(palette.secondary)
        .padding(.horizontal, 13)
        .frame(height: model.compact ? 29 : 35)
    }

    private var suggestionBar: some View {
        HStack(spacing: 0) {
            if !model.alternatives.isEmpty {
                ForEach(model.alternatives, id: \.self) { value in
                    Button { model.insertLiteral(value) } label: {
                        Text(value).font(.system(size: 20, weight: .medium)).frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                    .accessibilityLabel("Insert \(value)")
                }
                Button { model.alternatives = [] } label: { Image(systemName: "xmark.circle.fill").font(.system(size: 16)).foregroundStyle(palette.secondary).frame(width: 35) }
                    .accessibilityLabel("Dismiss alternate letters")
            } else if !model.compositionCandidates.isEmpty {
                ForEach(Array(model.compositionCandidates.prefix(3).enumerated()), id: \.offset) { index, candidate in
                    if index > 0 { Rectangle().fill(palette.line).frame(width: 1, height: 20) }
                    Button { model.acceptCandidate(candidate) } label: {
                        VStack(spacing: 1) {
                            Text(candidate.text).font(.system(size: 13, weight: candidate.kind == .latin ? .regular : .semibold))
                                .lineLimit(1).minimumScaleFactor(0.6)
                            if candidate.kind == .latin {
                                Text("Keep Latin").font(.system(size: 8, weight: .medium)).foregroundStyle(palette.secondary)
                            }
                        }
                        .foregroundStyle(candidate.kind == .latin ? palette.secondary : palette.accent)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                    .accessibilityLabel(candidate.kind == .latin ? "Keep Latin: \(candidate.text)" : "Use Armenian: \(candidate.text)")
                    .accessibilityIdentifier("candidate-" + (candidate.kind == .latin ? "latin" : String(index)))
                }
            } else if model.suggestionsEnabled && !model.suggestions.isEmpty {
                ForEach(Array(model.suggestions.prefix(3).enumerated()), id: \.offset) { index, word in
                    if index > 0 { Rectangle().fill(palette.line).frame(width: 1, height: 15) }
                    Button { model.acceptSuggestion(word) } label: {
                        Text(word).font(.system(size: 14, weight: index == 0 ? .semibold : .regular))
                            .lineLimit(1).minimumScaleFactor(0.7)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .foregroundStyle(index == 0 ? palette.accent : palette.text)
                    }
                    .accessibilityLabel("Suggestion: \(word)")
                }
            } else {
                Text(model.isTransliterating ? "Latin letters. Armenian words." : "Hold a letter for more · Slide space to move cursor")
                    .font(.system(size: 10, weight: .medium)).foregroundStyle(palette.secondary).frame(maxWidth: .infinity)
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 5)
        .frame(height: model.compact ? 28 : 32)
        .padding(.bottom, 3)
    }

    private func keyboardRow(_ row: [KeyboardKey], index: Int) -> some View {
        HStack(spacing: 4) {
            if index == model.rows.count - 1 {
                utilityKey(symbol: model.capsLock ? "capslock.fill" : (model.isShifted ? "shift.fill" : "shift"), label: model.capsLock ? "Caps lock on" : "Shift", width: model.compact ? 38 : 39) { model.shift() }
            }
            ForEach(Array(row.enumerated()), id: \.offset) { _, key in
                LetterKey(
                    title: model.page == .letters ? model.displayText(key.primary) : key.primary,
                    hint: model.keyHintsEnabled && model.page == .letters ? key.latin : nil,
                    hasAlternatives: !key.alternatives.isEmpty,
                    height: keyHeight,
                    palette: palette,
                    action: { model.type(key.primary) },
                    alternateAction: { model.showAlternatives(for: key) }
                )
            }
            if index == model.rows.count - 1 {
                RepeatDeleteKey(height: keyHeight, width: model.compact ? 38 : 39, palette: palette) { model.deleteBackward() }
            }
        }
        .padding(.horizontal, index == 1 ? 10 : 0)
        .frame(height: keyHeight)
    }

    private var bottomRow: some View {
        HStack(spacing: 5) {
            Button {
                model.alternatives = []
                model.page = model.page == .letters ? .numbers : .letters
            } label: {
                Text(model.page == .letters ? "123" : model.letterPageTitle).font(.system(size: 14, weight: .medium)).frame(width: 43, height: keyHeight)
            }
            .keySurface(palette.utility, palette: palette)
            .accessibilityLabel(model.page == .letters ? "Numbers and symbols" : "Letter keys")
            .accessibilityIdentifier("keyboard-symbols")

            if model.needsInputModeSwitchKey {
                InputModeButton(model: model, color: UIColor(palette.text))
                    .frame(width: 30, height: keyHeight)
                    .background(palette.utility, in: RoundedRectangle(cornerRadius: 7))
                    .accessibilityLabel("Next system keyboard. Hold to choose keyboard.")
            }
            if model.page == .numbers || model.page == .symbols {
                Button { model.page = model.page == .numbers ? .symbols : .numbers } label: {
                    Text(model.page == .numbers ? "#+=" : "123").font(.system(size: 12, weight: .medium)).frame(width: 39, height: keyHeight)
                }
                .keySurface(palette.utility, palette: palette)
                .accessibilityLabel("More symbols")
            } else {
                Button { model.cycleLanguage() } label: {
                    Text(model.prefersASCIIInput ? "ENG" : model.language.shortTitle).font(.system(size: 12, weight: .semibold)).frame(width: 35, height: keyHeight)
                }
                .keySurface(palette.utility, palette: palette)
                .accessibilityLabel(model.prefersASCIIInput ? "English for this input field" : "Switch language. Current language \(model.language.title)")
                .disabled(model.prefersASCIIInput)
                .accessibilityIdentifier("keyboard-language")
                .contextMenu {
                    ForEach(KeyboardLanguage.allCases) { language in
                        Button(language.title) { model.language = language }
                    }
                }
            }

            Text(cursorDragging ? "Move cursor" : model.languageLabel)
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(cursorDragging ? palette.accent : palette.secondary)
                .frame(maxWidth: .infinity).frame(height: keyHeight)
                .background(palette.key, in: RoundedRectangle(cornerRadius: 7))
                .shadow(color: Color.black.opacity(palette.dark ? 0.15 : 0.12), radius: 0, y: 1)
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { value in
                            let step = Int(value.translation.width / 9)
                            if cursorDragging || abs(value.translation.width) > 10 {
                                cursorDragging = true
                                let difference = step - lastCursorStep
                                if difference != 0 { model.moveCursor(by: difference); lastCursorStep = step }
                            }
                        }
                        .onEnded { _ in
                            if !cursorDragging { model.space() }
                            cursorDragging = false; lastCursorStep = 0
                        }
                )
                .accessibilityLabel("Space. Slide left or right to move cursor.")
                .accessibilityIdentifier("keyboard-space")
                .accessibilityAddTraits(.isButton)
                .accessibilityAction { model.space() }
                .accessibilityAdjustableAction { direction in model.moveCursor(by: direction == .increment ? 1 : -1) }

            Button { model.insertLiteral(model.language == .armenian && !model.prefersASCIIInput ? "։" : ".") } label: {
                Text(model.language == .armenian && !model.prefersASCIIInput ? "։" : ".").font(.system(size: 20, weight: .medium)).frame(width: 27, height: keyHeight)
            }
            .keySurface(palette.key, palette: palette)
            .accessibilityLabel("Full stop")
            Button { model.newline() } label: {
                Image(systemName: "return").font(.system(size: 18, weight: .medium)).frame(width: 45, height: keyHeight)
            }
            .foregroundStyle(.white)
            .keySurface(palette.accent, palette: palette)
            .accessibilityLabel(model.returnKeyTitle)
            .accessibilityIdentifier("keyboard-return")
        }
        .buttonStyle(.plain)
    }

    private func utilityKey(symbol: String, label: String, width: CGFloat, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 18, weight: .medium)).frame(width: width, height: keyHeight)
        }
        .buttonStyle(.plain)
        .keySurface(model.capsLock ? palette.accent.opacity(0.18) : palette.utility, palette: palette)
        .accessibilityLabel(label)
        .accessibilityIdentifier("keyboard-shift")
    }

    private var settingsPanel: some View {
        VStack(alignment: .leading, spacing: model.compact ? 7 : 14) {
            HStack {
                Text("Make it yours").font(.system(size: 16, weight: .semibold))
                Spacer()
                Label("On-device", systemImage: "lock.shield").font(.system(size: 10, weight: .medium)).foregroundStyle(palette.secondary)
            }
            HStack(spacing: 6) {
                ForEach(KeyboardTheme.allCases) { theme in
                    Button { model.theme = theme } label: {
                        Text(theme.title).font(.system(size: 13, weight: .medium)).frame(maxWidth: .infinity).padding(.vertical, 9)
                            .background(model.theme == theme ? palette.accent : palette.key, in: RoundedRectangle(cornerRadius: 9))
                            .foregroundStyle(model.theme == theme ? .white : palette.text)
                    }
                }
            }
            Toggle("Word suggestions", isOn: $model.suggestionsEnabled)
            Toggle("Letter hints", isOn: $model.keyHintsEnabled)
            if !model.compact {
                Text("Hold letters for alternatives. Double-tap shift for caps lock. Double-tap space for a full stop.")
                    .font(.system(size: 11)).foregroundStyle(palette.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }
        .font(.system(size: 13, weight: .medium))
        .tint(palette.accent)
        .padding(.horizontal, 15)
        .padding(.vertical, model.compact ? 5 : 12)
        .buttonStyle(.plain)
    }

    private var emojiPanel: some View {
        VStack(spacing: model.compact ? 4 : 8) {
            HStack {
                Text("A little more you").font(.system(size: 12, weight: .medium)).foregroundStyle(palette.secondary)
                Spacer()
                Button("ABC") { model.page = .letters }.font(.system(size: 12, weight: .semibold)).foregroundStyle(palette.accent)
            }.padding(.horizontal, 12).frame(height: 25)
            let emojiRows = [["😀", "😊", "😂", "🥹", "😍", "🥰", "😎", "🤔"], ["❤️", "🧡", "💜", "🤍", "✨", "🔥", "🎉", "🇦🇲"], ["👍", "🙏", "🫶", "👏", "💪", "👋", "☕️", "🌞"]]
            ForEach(emojiRows, id: \.self) { row in
                HStack(spacing: 2) {
                    ForEach(row, id: \.self) { emoji in
                        Button { model.insertLiteral(emoji) } label: {
                            Text(emoji).font(.system(size: model.compact ? 23 : 28)).frame(maxWidth: .infinity).frame(height: keyHeight)
                        }.accessibilityLabel("Insert \(emoji)")
                    }
                }
            }
            HStack {
                Button { model.page = .letters } label: { Image(systemName: "keyboard").frame(width: 55, height: keyHeight) }.keySurface(palette.utility, palette: palette).accessibilityLabel("Show letter keys")
                Button { model.space() } label: { Text("space").font(.system(size: 13)).frame(maxWidth: .infinity).frame(height: keyHeight) }.keySurface(palette.key, palette: palette)
                RepeatDeleteKey(height: keyHeight, width: 55, palette: palette) { model.deleteBackward() }
            }.padding(.horizontal, 5)
        }
        .buttonStyle(.plain)
    }
}

private struct LetterKey: View {
    let title: String
    let hint: String?
    let hasAlternatives: Bool
    let height: CGFloat
    let palette: KeyboardPalette
    let action: () -> Void
    let alternateAction: () -> Void
    @State private var longPressed = false

    var body: some View {
        Button {
            if longPressed { longPressed = false } else { action() }
        } label: {
            ZStack(alignment: .topTrailing) {
                Text(title).font(.system(size: height < 40 ? 19 : 23, weight: .regular))
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .offset(y: hint == nil ? 0 : 2)
                if let hint {
                    Text(hint).font(.system(size: 8, weight: .medium)).foregroundStyle(palette.secondary.opacity(0.75)).padding(.trailing, 4).padding(.top, 3)
                } else if hasAlternatives {
                    Circle().fill(palette.secondary.opacity(0.4)).frame(width: 3, height: 3).padding(4)
                }
            }
            .frame(maxWidth: .infinity).frame(height: height)
        }
        .buttonStyle(KeyboardPressStyle(background: palette.key, palette: palette))
        .simultaneousGesture(LongPressGesture(minimumDuration: 0.4).onEnded { _ in
            if hasAlternatives { longPressed = true; alternateAction() }
        })
        .accessibilityLabel(title + (hasAlternatives ? ", hold for alternate letters" : ""))
        .accessibilityIdentifier("key-" + title.lowercased())
        .accessibilityAction(named: "Show alternate letters") { alternateAction() }
    }
}

private struct KeyboardPressStyle: ButtonStyle {
    let background: Color
    let palette: KeyboardPalette
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? palette.accent.opacity(0.2) : background, in: RoundedRectangle(cornerRadius: 7))
            .shadow(color: Color.black.opacity(palette.dark ? 0.15 : 0.12), radius: 0, y: configuration.isPressed ? 0 : 1)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
    }
}

private extension View {
    func keySurface(_ background: Color, palette: KeyboardPalette) -> some View {
        self.background(background, in: RoundedRectangle(cornerRadius: 7))
            .shadow(color: Color.black.opacity(palette.dark ? 0.15 : 0.12), radius: 0, y: 1)
    }
}

private struct RepeatDeleteKey: View {
    let height: CGFloat
    let width: CGFloat
    let palette: KeyboardPalette
    let action: () -> Void
    @State private var pressed = false
    @State private var repeatTask: Task<Void, Never>?
    var body: some View {
        Image(systemName: "delete.left").font(.system(size: 18, weight: .medium)).frame(width: width, height: height)
            .background(pressed ? palette.accent.opacity(0.2) : palette.utility, in: RoundedRectangle(cornerRadius: 7))
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { _ in
                guard !pressed else { return }
                pressed = true; action()
                repeatTask = Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(400))
                    while !Task.isCancelled {
                        action()
                        try? await Task.sleep(for: .milliseconds(75))
                    }
                }
            }.onEnded { _ in pressed = false; repeatTask?.cancel(); repeatTask = nil })
            .onDisappear { repeatTask?.cancel() }
            .accessibilityLabel("Delete. Hold to delete repeatedly.")
            .accessibilityIdentifier("keyboard-delete")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { action() }
    }
}

private struct InputModeButton: UIViewRepresentable {
    let model: KeyboardModel
    let color: UIColor
    func makeUIView(context: Context) -> UIButton {
        let button = UIButton(type: .system)
        button.setImage(UIImage(systemName: "globe"), for: .normal)
        button.accessibilityLabel = "Next keyboard"
        button.addTarget(context.coordinator, action: #selector(Coordinator.handle(_:event:)), for: .allTouchEvents)
        return button
    }
    func updateUIView(_ button: UIButton, context: Context) {
        button.tintColor = color
        context.coordinator.model = model
    }
    func makeCoordinator() -> Coordinator { Coordinator(model: model) }
    @MainActor final class Coordinator: NSObject {
        var model: KeyboardModel
        init(model: KeyboardModel) { self.model = model }
        @objc func handle(_ sender: UIButton, event: UIEvent) {
            if let list = model.onInputModeList { list(sender, event) }
            else if event.allTouches?.first?.phase == .ended { model.onNextKeyboard?() ?? model.cycleLanguage() }
        }
    }
}
