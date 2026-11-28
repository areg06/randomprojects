# Nairi — Armenian keyboard for iPhone

A native SwiftUI companion app and an embedded iOS keyboard extension, inspired by [KitKeys Armenian](https://apps.apple.com/am/app/kitkeys-armenian/id1033441716). Requires iOS 17 or newer. There are no external libraries, accounts, backend services, or network requests.

## Open and run

Open `Nairi.xcodeproj` in Xcode, choose the **Nairi** scheme, select an iPhone simulator, and press **Run**. The companion app includes a working keyboard playground and setup guide.

From Terminal on a Mac with Xcode and an installed iOS simulator runtime:

```sh
cd keyboard
./scripts/run-simulator.sh
```

The script prefers a booted iPhone, then iPhone 16, and otherwise another available iPhone. You can select one explicitly with `NAIRI_SIMULATOR_ID=<simulator-UDID> ./scripts/run-simulator.sh`. Build output is stored under `.build/DerivedData`. Simulator builds use local ad-hoc signing (`CODE_SIGN_IDENTITY=-`), which does not require an Apple Account or signing certificate. Physical-iPhone builds use your selected team instead.

`project.yml` is the project source. The generated Xcode project is included; XcodeGen is needed only to regenerate it after changing the project configuration:

```sh
xcodegen generate
```

The app bundles standard PNG icon sizes through `CFBundleIcons`, so builds do not need the asset-catalog simulator agent. The original 1024-pixel icon and asset catalog remain in `App/Assets.xcassets` for future packaging, excluded from the current build. This keeps the project usable with the installed Xcode 16.2 on this Mac, where macOS 26.5 rejects that older Xcode's asset-catalog helper. For development on newer iOS versions and future App Store submission, use a [supported Xcode and macOS combination](https://developer.apple.com/xcode/system-requirements); you can then re-enable the asset catalog if desired.

## Install on your own iPhone

1. Connect your unlocked iPhone to this Mac and approve **Trust This Computer** if prompted.
2. In Xcode, add your Apple Account under **Xcode > Settings > Accounts** (called **Apple Accounts** in newer versions).
3. Select the blue Nairi project in the navigator. Under **Targets > Nairi > Signing & Capabilities**, keep **Automatically manage signing** enabled and select your team. A free account appears as **Personal Team**.
4. Repeat that team selection for **NairiKeyboard**. If the supplied bundle identifiers are unavailable, replace the app identifier with a unique one, such as `com.yourname.nairi`, and use the same identifier plus `.keyboard` for the extension. The extension identifier must begin with the app identifier.
5. Select your connected iPhone as the run destination and press **Run**. If the phone runs a newer iOS version than your Xcode supports, update Xcode first.
6. If requested, enable **Settings > Privacy & Security > Developer Mode** on the iPhone, restart, and confirm the change. Developer Mode appears after the phone is paired with Xcode. Follow any device trust prompts Xcode presents.
7. Open Nairi once. Then go to **Settings > General > Keyboard > Keyboards > Add New Keyboard…** and choose **Nairi**.
8. Open Notes or Messages, hold the globe key, and select **Nairi**. It does **not** require **Allow Full Access**.

Apple allows a free Personal Team to install apps for personal testing. Its provisioning profiles expire after **7 days**, so rebuild and reinstall from Xcode when needed. TestFlight or App Store distribution requires the appropriate Apple Developer Program membership. See [Apple’s account and Personal Team limits](https://developer.apple.com/help/account/basics/about-your-developer-account), [running on a device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices), and [Developer Mode instructions](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device).

## Keyboard controls

- Switch Armenian, English, and Russian using the language control.
- Armenian transliteration lets you type Latin combinations such as `sh`, `ch`, `zh`, and `kh` to produce Armenian letters.
- Hold a letter to reveal its alternatives. This gives access to Armenian letters beyond the main phonetic rows.
- Tap Shift for a capital letter; double-tap it for Caps Lock.
- Hold Backspace to delete repeatedly. Drag across Space to move the insertion cursor.
- Use the suggestion strip for local word completions, and the emoji and symbol controls for quick access.
- Open the keyboard’s settings control to change its appearance and typing preferences.

The companion app’s playground preferences and the system keyboard’s preferences are stored separately. Customize the keyboard from its own settings control while typing in another app. This avoids shared-container entitlements and keeps personal installation straightforward.

## Privacy and platform behavior

The extension sets `RequestsOpenAccess` to `false`. Typed content is sent only to the current text field; the app has no keystroke logging, analytics, or network code. Preferences use local `UserDefaults`. Both targets include privacy manifests declaring that preference access.

iOS uses its own keyboard in secure text fields and certain phone-pad fields, and individual apps can disable third-party keyboards. Those restrictions also apply to Nairi. See [Apple’s custom keyboard documentation](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/CustomKeyboard.html) and [open-access configuration](https://developer.apple.com/documentation/uikit/configuring-open-access-for-a-custom-keyboard).

This is a first working version. Suggestions use a bundled word list rather than a full Armenian language model; they do not learn or upload what you type. Device signing and physical-iPhone validation must be completed with your Apple Account and phone.

## Source layout

- `App/`: companion app, playground, setup screens, and assets.
- `KeyboardExtension/`: real `UIInputViewController` keyboard extension.
- `Shared/`: keyboard view, state, layouts, transliteration, and local suggestions used by both targets.
- `Tests/`: command-line engine checks, separate from the iOS targets.
- `ModelTests/`: iOS input-state and document-safety tests.
- `UITests/`: Xcode UI tests for the companion app and keyboard setup.

## Verification

Run the Foundation-only typing engine checks:

```sh
./scripts/test-engine.sh
```

Run the iOS model and interface tests on an available iPhone simulator:

```sh
xcodebuild -project Nairi.xcodeproj -scheme Nairi \
  -destination 'platform=iOS Simulator,name=iPhone 16' \
  -derivedDataPath .build/DerivedData CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- test
```

The model tests cover transliteration editing, cursor changes, selected-text replacement, capitalization, and unavailable document context. The interface tests cover preview typing, appearance, setup navigation, and enabling the actual keyboard in the simulator's Settings app. The system-keyboard test changes only that simulator's enabled keyboards.

### Validation on this Mac

- App and embedded keyboard extension compile for the iPhone simulator; local ad-hoc bundle signing verifies successfully.
- 102 engine checks and 11 native input-model tests pass.
- Preview typing/transliteration, deletion, theme switching, draft preservation, and companion screen navigation pass in two UI tests.
- The system-keyboard test successfully enabled Nairi in simulator Settings, but the simulator stayed on Apple’s English keyboard and exposed no input-mode switch button to automation. Its assertion failed; subsequent diagnostic collection stalled while disk space was critically low. There is no recorded keyboard-extension crash. Systemwide typing and physical-iPhone behavior still need confirmation. Free disk space, disable the simulator’s hardware keyboard connection if needed, and select Nairi manually before validating it on your device. Use an Xcode version supported by your macOS and phone’s iOS.
