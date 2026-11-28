import XCTest

final class NairiUITests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    @MainActor
    func testStudioAndSetupNavigation() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.buttons["clear-preview"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["Type Latin.\nWrite Armenian."].exists)
        app.buttons["clear-preview"].tap()
        XCTAssertEqual(app.staticTexts["preview-text"].value as? String, "")
        app.buttons["open-setup"].tap()
        XCTAssertTrue(app.buttons["open-settings"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["Add Nairi"].exists)
        app.buttons["tab-About"].tap()
        XCTAssertTrue(app.staticTexts["A language worth\nkeeping close."].exists)
        app.buttons["tab-Studio"].tap()
        XCTAssertTrue(app.buttons["clear-preview"].exists)
    }
    @MainActor
    func testKeyboardTypingAndTransliteration() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.buttons["clear-preview"].waitForExistence(timeout: 8))
        app.buttons["clear-preview"].tap()
        // The language choice persists, so find Armenian instead of relying on defaults.
        for _ in 0..<3 {
            if app.buttons["keyboard-transliteration"].exists { break }
            app.buttons["keyboard-language"].tap()
        }
        XCTAssertTrue(app.buttons["keyboard-transliteration"].exists)
        if !app.buttons["key-q"].exists { app.buttons["keyboard-transliteration"].tap() }
        for key in ["b", "a", "r", "e", "v"] { app.buttons["key-" + key].tap() }
        XCTAssertEqual(app.staticTexts["preview-text"].value as? String, "Բարև")
        app.buttons["keyboard-delete"].tap()
        XCTAssertEqual(app.staticTexts["preview-text"].value as? String, "Բարե")
        app.buttons["keyboard-settings"].tap()
        XCTAssertTrue(app.staticTexts["Make it yours"].exists)
        app.buttons["Dark"].tap()
        app.buttons["keyboard-settings"].tap()
        app.buttons["tab-About"].tap()
        app.buttons["tab-Studio"].tap()
        XCTAssertEqual(app.staticTexts["preview-text"].value as? String, "Բարե")
    }

    @MainActor
    func testSystemKeyboardExtension() throws {
        let app = XCUIApplication()
        app.launch()
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.launch()
        for _ in 0..<5 {
            if settings.navigationBars["Settings"].exists { break }
            let back = settings.navigationBars.buttons.element(boundBy: 0)
            if back.exists { back.tap() } else { break }
        }
        let general = settings.staticTexts["General"]
        for _ in 0..<5 {
            if general.isHittable { break }
            settings.swipeDown()
        }
        XCTAssertTrue(general.exists)
        general.tap()
        let keyboardSettings = settings.staticTexts["Keyboard"]
        for _ in 0..<5 {
            if keyboardSettings.isHittable { break }
            settings.swipeUp()
        }
        keyboardSettings.tap()
        settings.tables.staticTexts["KEYBOARDS"].tap()
        if !settings.staticTexts["Nairi"].exists {
            settings.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "Add New Keyboard")).firstMatch.tap()
            let nairi = settings.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Nairi")).firstMatch
            XCTAssertTrue(nairi.waitForExistence(timeout: 5))
            nairi.tap()
        }
        app.activate()
        app.buttons["tab-Set up"].tap()
        let field = app.textFields["system-keyboard-test"]
        app.swipeUp()
        let testField = app.descendants(matching: .any)["system-keyboard-test"].firstMatch
        XCTAssertTrue(testField.waitForExistence(timeout: 4))
        if field.exists { field.tap() } else { testField.tap() }
        // New keyboards normally become current; otherwise use the system globe.
        for _ in 0..<5 {
            if app.buttons["keyboard-language"].exists { break }
            let next = app.buttons["Next keyboard"]
            if next.exists { next.tap() }
            else if app.keyboards.buttons["Next keyboard"].exists { app.keyboards.buttons["Next keyboard"].tap() }
            else {
                throw XCTSkip("Simulator exposes no input-mode switch button. Disconnect its hardware keyboard and select Nairi manually, then rerun this test.")
            }
        }
        XCTAssertTrue(app.buttons["keyboard-language"].waitForExistence(timeout: 5), "Real Nairi extension must appear in the system input view.")
        for _ in 0..<3 {
            if app.buttons["keyboard-transliteration"].exists { break }
            app.buttons["keyboard-language"].tap()
        }
        if !app.buttons["key-q"].exists { app.buttons["keyboard-transliteration"].tap() }
        for key in ["b", "a", "r", "e", "v"] { app.buttons["key-" + key].tap() }
        XCTAssertEqual(testField.value as? String, "Բարև")
    }

}
