import SwiftUI
import UIKit

@main
struct NairiApp: App {
    var body: some Scene {
        WindowGroup {
            NairiRootView()
                .preferredColorScheme(.light)
                .tint(StudioPalette.indigo)
        }
    }
}

enum StudioPalette {
    static let ink = Color(red: 0.12, green: 0.14, blue: 0.22)
    static let muted = Color(red: 0.48, green: 0.50, blue: 0.57)
    static let indigo = Color(red: 0.32, green: 0.29, blue: 0.84)
    static let background = Color(red: 0.965, green: 0.965, blue: 0.982)
    static let line = Color(red: 0.90, green: 0.90, blue: 0.94)
}

private enum StudioTab: String, CaseIterable {
    case studio = "Studio", setup = "Set up", about = "About"
    var icon: String {
        switch self {
        case .studio: return "keyboard"
        case .setup: return "square.stack.3d.up"
        case .about: return "sparkle"
        }
    }
}

struct NairiRootView: View {
    @State private var selectedTab: StudioTab = .studio
    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                StudioView(openSetup: { selectedTab = .setup })
                    .opacity(selectedTab == .studio ? 1 : 0)
                    .allowsHitTesting(selectedTab == .studio)
                    .accessibilityHidden(selectedTab != .studio)
                SetupView()
                    .opacity(selectedTab == .setup ? 1 : 0)
                    .allowsHitTesting(selectedTab == .setup)
                    .accessibilityHidden(selectedTab != .setup)
                AboutView()
                    .opacity(selectedTab == .about ? 1 : 0)
                    .allowsHitTesting(selectedTab == .about)
                    .accessibilityHidden(selectedTab != .about)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            HStack(spacing: 0) {
                ForEach(StudioTab.allCases, id: \.self) { tab in
                    Button {
                        withAnimation(.easeInOut(duration: 0.18)) { selectedTab = tab }
                    } label: {
                        VStack(spacing: 5) {
                            Image(systemName: tab.icon).font(.system(size: 19, weight: .medium))
                            Text(tab.rawValue).font(.system(size: 10, weight: .semibold))
                        }
                        .foregroundStyle(selectedTab == tab ? StudioPalette.indigo : StudioPalette.muted)
                        .frame(maxWidth: .infinity).frame(height: 56)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("tab-\(tab.rawValue)")
                }
            }
            .padding(.horizontal, 28).padding(.top, 4)
            .background(.white)
            .overlay(alignment: .top) { StudioPalette.line.frame(height: 0.5) }
        }
        .background(StudioPalette.background.ignoresSafeArea())
    }
}

private struct BrandHeader: View {
    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: 13).fill(StudioPalette.indigo)
                Text("ն").font(.system(size: 31, weight: .medium)).foregroundStyle(.white).offset(y: -2)
            }.frame(width: 42, height: 42)
            Text("nairi").font(.system(size: 28, weight: .bold, design: .rounded)).tracking(-1.2)
            Spacer()
            HStack(spacing: 5) {
                Circle().fill(Color(red: 0.25, green: 0.62, blue: 0.49)).frame(width: 5, height: 5)
                Text("MADE FOR ARMENIAN").font(.system(size: 8, weight: .bold)).tracking(1.1)
            }.foregroundStyle(StudioPalette.muted)
        }.foregroundStyle(StudioPalette.ink)
    }
}

private struct StudioView: View {
    let openSetup: () -> Void
    @StateObject private var keyboard = KeyboardModel(preferenceNamespace: "studio-preview")
    @State private var draft = ""
    @State private var cursor = 0
    @State private var copied = false

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 22) {
                BrandHeader()
                VStack(alignment: .leading, spacing: 10) {
                    Text("Type Latin.\nWrite Armenian.")
                        .font(.system(size: 33, weight: .semibold, design: .rounded))
                        .tracking(-1.2).lineSpacing(-1)
                        .foregroundStyle(StudioPalette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("Familiar keys. Eastern Armenian as you type.")
                        .font(.system(size: 13)).foregroundStyle(StudioPalette.muted)
                }
                Button(action: openSetup) {
                    HStack(spacing: 12) {
                        Image(systemName: "plus.app").font(.system(size: 22, weight: .regular))
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Bring Nairi to every conversation").font(.system(size: 12, weight: .semibold))
                            Text("Set up your iPhone keyboard").font(.system(size: 11)).opacity(0.7)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "arrow.up.right").font(.system(size: 15, weight: .medium))
                    }
                    .foregroundStyle(StudioPalette.indigo)
                    .padding(15)
                    .background(StudioPalette.indigo.opacity(0.075), in: RoundedRectangle(cornerRadius: 17))
                }.buttonStyle(.plain).accessibilityIdentifier("open-setup")

                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text("LATIN → ՀԱՅԵՐԵՆ").font(.system(size: 9, weight: .bold)).tracking(1.8)
                        Spacer()
                        Text("LIVE PREVIEW").font(.system(size: 8, weight: .semibold)).tracking(0.8)
                        Circle().fill(Color(red: 0.25, green: 0.62, blue: 0.49)).frame(width: 4, height: 4)
                    }.foregroundStyle(StudioPalette.muted).padding(.horizontal, 3)
                    VStack(spacing: 0) {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack(spacing: 0) {
                                Text("START WITH BAREV").font(.system(size: 8, weight: .bold)).tracking(1.2).foregroundStyle(StudioPalette.muted)
                                Spacer()
                                Button {
                                    UIPasteboard.general.string = draft
                                    copied = true
                                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
                                } label: {
                                    Image(systemName: copied ? "checkmark" : "square.on.square")
                                        .font(.system(size: 13)).foregroundStyle(StudioPalette.muted)
                                        .frame(width: 44, height: 44).contentShape(Rectangle())
                                }.accessibilityLabel(copied ? "Copied" : "Copy preview text")
                                Button {
                                    draft = ""; cursor = 0; keyboard.resetComposition(); synchronizeContext()
                                } label: {
                                    Image(systemName: "arrow.counterclockwise").font(.system(size: 13)).foregroundStyle(StudioPalette.muted)
                                        .frame(width: 44, height: 44).contentShape(Rectangle())
                                }.accessibilityLabel("Clear preview").accessibilityIdentifier("clear-preview")
                            }
                            (
                                Text(String(draft.prefix(cursor))).foregroundColor(UIColor.label.swiftUIColor) +
                                Text("│").foregroundColor(UIColor(StudioPalette.indigo).swiftUIColor) +
                                Text(String(draft.dropFirst(cursor))).foregroundColor(UIColor.label.swiftUIColor)
                            )
                            .font(.system(size: 21, weight: .medium))
                            .frame(maxWidth: .infinity, minHeight: 35, alignment: .leading)
                            .accessibilityLabel("Preview text")
                            .accessibilityValue(draft)
                            .accessibilityIdentifier("preview-text")
                        }.padding(18).background(.white)
                        Rectangle().fill(StudioPalette.line).frame(height: 0.5)
                        KeyboardView(model: keyboard)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 21))
                    .overlay(RoundedRectangle(cornerRadius: 21).stroke(StudioPalette.line.opacity(0.8), lineWidth: 0.7))
                    .shadow(color: StudioPalette.ink.opacity(0.035), radius: 15, y: 8)
                }
                HStack(alignment: .top, spacing: 9) {
                    Image(systemName: "hand.draw").font(.system(size: 13))
                    Text("Choose an Armenian spelling above the keys, or keep the Latin original. Slide Space to move the cursor.")
                        .font(.system(size: 11)).lineSpacing(3)
                }.foregroundStyle(StudioPalette.muted).padding(.horizontal, 4)
                HStack(spacing: 10) {
                    FeaturePill(icon: "wifi.slash", title: "Works offline")
                    FeaturePill(icon: "lock.shield", title: "Stays private")
                    FeaturePill(icon: "globe", title: "3 languages")
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("You choose the word.").font(.system(size: 21, weight: .semibold, design: .rounded)).tracking(-0.5)
                    Text("Phonetic conversion appears immediately. Suggestions offer other spellings; a word changes only when you choose one.")
                        .font(.system(size: 12)).foregroundStyle(StudioPalette.muted).lineSpacing(3)
                    Text("This typing room has its own preferences. Set your everyday preferences from the keyboard in any app.")
                        .font(.system(size: 10)).foregroundStyle(StudioPalette.muted).lineSpacing(3)
                }.padding(19).frame(maxWidth: .infinity, alignment: .leading)
                    .background(.white, in: RoundedRectangle(cornerRadius: 19))
            }
            .padding(.horizontal, 22).padding(.top, 15).padding(.bottom, 26)
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
        }
        .onAppear(perform: wireKeyboard)
    }

    private func wireKeyboard() {
        cursor = min(cursor, draft.count)
        keyboard.onInsert = { text in
            let index = draft.index(draft.startIndex, offsetBy: min(cursor, draft.count))
            draft.insert(contentsOf: text, at: index)
            cursor += text.count
            synchronizeContext()
        }
        keyboard.onDelete = {
            guard cursor > 0 else { return }
            let index = draft.index(draft.startIndex, offsetBy: cursor - 1)
            draft.remove(at: index); cursor -= 1
            synchronizeContext()
        }
        keyboard.onMoveCursor = { offset in
            cursor = max(0, min(draft.count, cursor + offset))
            synchronizeContext()
        }
        keyboard.onNextKeyboard = {
            keyboard.cycleLanguage()
        }
        synchronizeContext()
    }
    private func synchronizeContext() {
        // The model owns edits; its context is updated by insert/delete callbacks.
        keyboard.updateContext(String(draft.prefix(cursor)))
    }
}

private extension UIColor {
    var swiftUIColor: Color { Color(self) }
}

private struct FeaturePill: View {
    let icon: String
    let title: String
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: icon).font(.system(size: 10))
            Text(title).font(.system(size: 9, weight: .medium)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(StudioPalette.muted)
        .frame(maxWidth: .infinity).padding(.vertical, 11)
        .background(.white, in: RoundedRectangle(cornerRadius: 11))
    }
}

private struct SetupView: View {
    @State private var testText = ""
    @FocusState private var testFocused: Bool
    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 24) {
                BrandHeader()
                VStack(alignment: .leading, spacing: 10) {
                    Text("Your keyboard,\neverywhere.").font(.system(size: 36, weight: .semibold, design: .rounded)).tracking(-1.3)
                    Text("A few taps, and you’re right at home.").font(.system(size: 14)).foregroundStyle(StudioPalette.muted)
                }.foregroundStyle(StudioPalette.ink).padding(.vertical, 4)
                VStack(spacing: 0) {
                    SetupStep(number: "01", icon: "gearshape", title: "Open iPhone Settings", detail: "Go to General → Keyboard → Keyboards.")
                    Divider().padding(.leading, 62)
                    SetupStep(number: "02", icon: "plus", title: "Add Nairi", detail: "Tap Add New Keyboard, then choose Nairi under Third-Party Keyboards.")
                    Divider().padding(.leading, 62)
                    SetupStep(number: "03", icon: "globe", title: "Say բարև", detail: "In any text field, hold the globe key and select Nairi. You’re ready.")
                }.background(.white, in: RoundedRectangle(cornerRadius: 22))
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: "lock.shield").font(.system(size: 23))
                    VStack(alignment: .leading, spacing: 5) {
                        Text("Your words stay yours.").font(.system(size: 14, weight: .semibold))
                        Text("No Full Access needed. No accounts, ads, or keystroke collection. Typing and suggestions run on your iPhone.")
                            .font(.system(size: 12)).lineSpacing(4)
                    }
                }.foregroundStyle(StudioPalette.indigo).padding(19)
                    .background(StudioPalette.indigo.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
                Button {
                    if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                } label: {
                    HStack {
                        Spacer(); Text("Open Settings").font(.system(size: 15, weight: .semibold))
                        Image(systemName: "arrow.up.right").font(.system(size: 13, weight: .semibold)); Spacer()
                    }.padding(18).foregroundStyle(.white)
                        .background(StudioPalette.indigo, in: RoundedRectangle(cornerRadius: 16))
                }.accessibilityIdentifier("open-settings")
                Text("This opens Nairi’s settings. If Keyboards isn’t shown, follow the General → Keyboard path above.")
                    .font(.system(size: 11)).foregroundStyle(StudioPalette.muted).lineSpacing(3)
                VStack(alignment: .leading, spacing: 11) {
                    Text("Take it for a spin").font(.system(size: 21, weight: .semibold, design: .rounded))
                    Text("Once enabled, select Nairi using the globe key below.")
                        .font(.system(size: 12)).foregroundStyle(StudioPalette.muted)
                    TextField("Type barev with Nairi…", text: $testText, axis: .vertical)
                        .font(.system(size: 17)).lineLimit(3...5).padding(16)
                        .background(.white, in: RoundedRectangle(cornerRadius: 16))
                        .focused($testFocused).accessibilityIdentifier("system-keyboard-test")
                    if testFocused {
                        Button("Done") { testFocused = false }.font(.system(size: 13, weight: .semibold))
                    }
                }
                Text("iOS uses Apple’s keyboard for passwords and some phone fields. A few apps also restrict third-party keyboards.")
                    .font(.system(size: 11)).foregroundStyle(StudioPalette.muted).lineSpacing(4)
            }.padding(22).padding(.top, 0).padding(.bottom, 20)
                .frame(maxWidth: 620).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}

private struct SetupStep: View {
    let number: String
    let icon: String
    let title: String
    let detail: String
    var body: some View {
        HStack(alignment: .top, spacing: 15) {
            Text(number).font(.system(size: 12, weight: .medium, design: .monospaced))
                .foregroundStyle(StudioPalette.indigo).frame(width: 28, height: 28)
                .background(StudioPalette.indigo.opacity(0.07), in: Circle())
            VStack(alignment: .leading, spacing: 7) {
                Text(title).font(.system(size: 15, weight: .semibold)).foregroundStyle(StudioPalette.ink)
                Text(detail).font(.system(size: 12)).foregroundStyle(StudioPalette.muted).lineSpacing(4)
            }
            Spacer(minLength: 0)
            Image(systemName: icon).font(.system(size: 16)).foregroundStyle(StudioPalette.muted.opacity(0.65)).frame(width: 20)
        }.padding(19)
    }
}

private struct AboutView: View {
    @State private var showsDictionaryCredits = false

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 26) {
                BrandHeader()
                VStack(alignment: .leading, spacing: 12) {
                    Text("A language worth\nkeeping close.").font(.system(size: 36, weight: .semibold, design: .rounded)).tracking(-1.4)
                    Text("Nairi brings a little more Armenian to your everyday. Thoughtful details, familiar letters, and room to make yourself understood.")
                        .font(.system(size: 14)).foregroundStyle(StudioPalette.muted).lineSpacing(5)
                }.foregroundStyle(StudioPalette.ink)
                ZStack {
                    RoundedRectangle(cornerRadius: 24).fill(StudioPalette.indigo)
                    VStack(alignment: .leading, spacing: 22) {
                        Text("ա բ գ դ ե զ է ը թ\nժ ի լ խ ծ կ հ ձ ղ\nճ մ յ ն շ ո չ պ ջ\nռ ս վ տ ր ց ու փ ք\nև օ ֆ")
                            .font(.system(size: 24, weight: .medium)).tracking(3).lineSpacing(13)
                            .foregroundStyle(.white.opacity(0.92)).minimumScaleFactor(0.8)
                        HStack {
                            Text("39 LETTERS. ENDLESS POSSIBILITIES.").font(.system(size: 8, weight: .bold)).tracking(1.3)
                            Spacer(); Image(systemName: "heart").font(.system(size: 14))
                        }.foregroundStyle(.white.opacity(0.55))
                    }.padding(25)
                }
                VStack(alignment: .leading, spacing: 21) {
                    AboutFeature(icon: "character.cursor.ibeam", title: "Write your way", detail: "Armenian phonetic, English, and Russian layouts. Prefer Latin letters? Turn on transliteration for Armenian.")
                    AboutFeature(icon: "hand.draw", title: "Small gestures. Big difference.", detail: "Hold letters for alternatives, drag the space bar for precise edits, and keep emoji close at hand.")
                    AboutFeature(icon: "text.cursor", title: "Spelling you control", detail: "Eastern Armenian spelling candidates sit beside your original Latin input. Pick a word, keep Latin, or continue with the phonetic spelling. Everything runs on your iPhone.")
                }.padding(21).background(.white, in: RoundedRectangle(cornerRadius: 22))
                Button("Dictionary credits") { showsDictionaryCredits = true }
                    .font(.system(size: 12, weight: .medium))
                Text("NAIRI  /  VERSION 1.0").font(.system(size: 9, weight: .semibold)).tracking(1.5).foregroundStyle(StudioPalette.muted)
            }.padding(22).padding(.top, 0).padding(.bottom, 20)
                .frame(maxWidth: 620).frame(maxWidth: .infinity)
        }
        .sheet(isPresented: $showsDictionaryCredits) { DictionaryCreditsView() }
    }
}

private struct DictionaryCreditsView: View {
    @Environment(\.dismiss) private var dismiss

    private var license: String {
        guard let url = Bundle.main.url(forResource: "HySpell-LICENSE", withExtension: "txt"),
              let text = try? String(contentsOf: url, encoding: .utf8) else {
            return "The HySpell author’s license is included with this app’s dictionary resources."
        }
        return text
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("Armenian spelling candidates use lemmas from HySpell’s Reformed Armenian dictionary. The author’s notice and permission are reproduced below.")
                        .font(.body)
                    Link("Original dictionary source", destination: URL(string: "https://github.com/seroujo/HySpell3.0_Source/tree/8c730fab8e88beab32509b9eb0307c5c49874d43/HySpell/Dictionaries")!)
                    Text(license).font(.system(size: 12, design: .monospaced)).textSelection(.enabled)
                }.padding(22).frame(maxWidth: .infinity, alignment: .leading)
            }
            .navigationTitle("Dictionary credits")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

private struct AboutFeature: View {
    let icon: String
    let title: String
    let detail: String
    var body: some View {
        HStack(alignment: .top, spacing: 13) {
            Image(systemName: icon).font(.system(size: 19)).foregroundStyle(StudioPalette.indigo).frame(width: 25)
            VStack(alignment: .leading, spacing: 7) {
                Text(title).font(.system(size: 14, weight: .semibold)).foregroundStyle(StudioPalette.ink)
                Text(detail).font(.system(size: 12)).foregroundStyle(StudioPalette.muted).lineSpacing(4)
            }
        }
    }
}
