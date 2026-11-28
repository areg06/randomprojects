import UIKit
import SwiftUI

final class KeyboardViewController: UIInputViewController {
    private let model = KeyboardModel()
    private var host: UIHostingController<KeyboardView>?
    private var keyboardHeight: NSLayoutConstraint?
    private var activeDocumentIdentifier: UUID?

    override func viewDidLoad() {
        super.viewDidLoad()
        model.onReadContext = { [weak self] in
            guard let self else { return nil }
            let proxy = self.textDocumentProxy
            if self.activeDocumentIdentifier != proxy.documentIdentifier {
                self.model.abandonComposition()
                self.activeDocumentIdentifier = proxy.documentIdentifier
            }
            return proxy.documentContextBeforeInput
        }
        model.onHasSelection = { [weak self] in self?.textDocumentProxy.selectedText?.isEmpty == false }
        model.onSetMarkedText = { [weak self] text, selection in
            self?.textDocumentProxy.setMarkedText(text, selectedRange: selection)
        }
        model.onUnmarkText = { [weak self] in self?.textDocumentProxy.unmarkText() }
        model.onInsert = { [weak self] text in self?.textDocumentProxy.insertText(text) }
        model.onDelete = { [weak self] in self?.textDocumentProxy.deleteBackward() }
        model.onMoveCursor = { [weak self] offset in
            self?.textDocumentProxy.adjustTextPosition(byCharacterOffset: offset)
            self?.syncContext()
        }
        model.onNextKeyboard = { [weak self] in self?.advanceToNextInputMode() }
        model.onInputModeList = { [weak self] sender, event in self?.handleInputModeList(from: sender, with: event) }
        let controller = UIHostingController(rootView: KeyboardView(model: model))
        controller.view.backgroundColor = .clear
        addChild(controller)
        view.addSubview(controller.view)
        controller.view.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            controller.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            controller.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            controller.view.topAnchor.constraint(equalTo: view.topAnchor),
            controller.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        controller.didMove(toParent: self)
        host = controller
        let height = view.heightAnchor.constraint(equalToConstant: 300)
        height.priority = .init(999)
        height.isActive = true
        keyboardHeight = height
        view.backgroundColor = .systemGray5
        syncContext()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        syncContext()
    }

    override func viewWillDisappear(_ animated: Bool) {
        model.resetComposition()
        super.viewWillDisappear(animated)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let landscape = view.bounds.width > 600 && traitCollection.verticalSizeClass == .compact
        if model.compact != landscape { model.compact = landscape }
        let height: CGFloat = landscape ? 226 : 300
        if keyboardHeight?.constant != height { keyboardHeight?.constant = height }
        if model.needsInputModeSwitchKey != needsInputModeSwitchKey {
            model.needsInputModeSwitchKey = needsInputModeSwitchKey
        }
    }

    override func textWillChange(_ textInput: UITextInput?) {
        super.textWillChange(textInput)
    }

    override func textDidChange(_ textInput: UITextInput?) {
        super.textDidChange(textInput)
        syncContext()
    }

    override func selectionDidChange(_ textInput: UITextInput?) {
        super.selectionDidChange(textInput)
        model.abandonComposition()
        syncContext()
    }

    private func syncContext() {
        if activeDocumentIdentifier != textDocumentProxy.documentIdentifier {
            model.abandonComposition()
            activeDocumentIdentifier = textDocumentProxy.documentIdentifier
        }
        switch textDocumentProxy.keyboardType {
        case .emailAddress, .URL, .asciiCapable, .asciiCapableNumberPad:
            if !model.prefersASCIIInput { model.prefersASCIIInput = true }
        default:
            if model.prefersASCIIInput { model.prefersASCIIInput = false }
        }
        if let before = textDocumentProxy.documentContextBeforeInput {
            model.updateContext(before)
        }
        if model.needsInputModeSwitchKey != needsInputModeSwitchKey {
            model.needsInputModeSwitchKey = needsInputModeSwitchKey
        }
        switch textDocumentProxy.returnKeyType {
        case .go: model.returnKeyTitle = "Go"
        case .search: model.returnKeyTitle = "Search"
        case .send: model.returnKeyTitle = "Send"
        case .done: model.returnKeyTitle = "Done"
        case .next: model.returnKeyTitle = "Next"
        default: model.returnKeyTitle = "Return"
        }
        let locale = model.prefersASCIIInput ? "en-US" : model.language.localeIdentifier
        if primaryLanguage != locale { primaryLanguage = locale }
    }
}
