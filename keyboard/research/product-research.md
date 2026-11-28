# Latin → Eastern Armenian typing research

Researched 28 November 2026. Scope: primary maker material, App Store descriptions/history, developer-supplied screenshots, and clearly attributed user reviews. No competitor app was installed or operated. Screenshots were inspected as static marketing examples; they do not establish responsiveness or correctness in use. Eastern Armenian is the confirmed target.

## What KitKeys actually establishes

[KitKeys’ listing](https://apps.apple.com/am/app/kitkeys-armenian/id1033441716) advertises English/Russian-to-Armenian transliteration, corrections, completions, next-word predictions, and abbreviations: `ut` expands to `utyun`; `ak` to `akan`. Its history explicitly mentions `zh`/`tz`, access to `ւ` by holding a key, capitalization fixes, and a transliteration fix. Exact ambiguous-letter decisions and abbreviation trigger rules are undocumented.

The current version is **1.6, released 25 March 2026**, according to [Apple’s lookup metadata](https://itunes.apple.com/lookup?id=1033441716&country=am). It is inaccurate to call it abandoned. Version 1.5 described keyboard-sizing fixes. Armenian-store reviewers reported excessive keyboard height on iOS 26 and an incomplete iPad keyboard; these are individual reports, not reproduced findings. Older praise and update requests cannot establish today’s behavior.

The implementation partner [Innorise](https://innorise.com/kitkeys) independently describes the same typing features and mentions AI/ML, but provides no architecture, corpus, accuracy, or timing measurements. This does not establish neural prediction or superiority to another keyboard.

### Official screenshot evidence

Apple’s [lookup endpoint](https://itunes.apple.com/lookup?id=1033441716&country=am) supplies five developer screenshots. The relevant ones inspected were:

- [Multilanguage screenshot](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/08/2f/d2/082fd2c7-d81e-893b-25b2-ead99b01989c/pr_source.png/392x696bb.png): space-bar swipes switch English/Russian.
- [Transliteration screenshot](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/eb/4b/c5/eb4bc533-09dd-b807-bca9-25a10db35544/pr_source.png/392x696bb.png): familiar Latin QWERTY labels, Armenian text inserted into the message, Armenian candidate strip, and a visible transliteration toggle.
- [Suggestion screenshot](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/c8/4f/31/c84f31e9-e2d2-7031-6f40-146debff4fe6/pr_source.png/392x696bb.png): candidates remain available while using Latin keys.
- [Cursor screenshot](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/5f/56/c9/5f56c96b-3f98-a8d6-77bd-2fe338f9da8a/pr_source.png/392x696bb.png): cursor movement is described as **hold space, then move**. That differs from the ordinary language-switch swipe.

No official interactive demo or video was established. The [linked website policy](https://kitkeys.com/privacypolicy.htm) is accessible but dated 2016 and mostly discusses a website; the home page could not be retrieved. It does not document the conversion algorithm.

## Current alternatives: documented claims, not test results

| Product | What is relevant to typing quality | What remains unproven |
| --- | --- | --- |
| [Hayatar, Vahe Saroyan, ID 6781209478](https://apps.apple.com/ru/app/hayatar/id6781209478) | Explicit live Latin-to-Armenian conversion with a claimed 65,000-word HySpell dictionary, spelling candidates, and local personal predictions. Version 1.1 notes fixes for duplicate words after Space, sentence capitalization, and capitalization when accepting suggestions. The listing says Full Access is required for its dictionary/settings integration; optional AI rewriting sends the selected message using the user’s API key. | Actual ambiguity accuracy, latency, and corpus coverage. This is distinct from the older similarly named Hayatar app, ID 6446906814. |
| [HayKeys, Vahagn Mkrtchyan, ID 6828383491](https://apps.apple.com/ru/app/haykeys-armenian-keyboard/id6828383491) | Explicit `barev`, `inch ka`, and `shnorhakalutyun` examples. Claims an on-device language model resolves similar-sounding letters from neighboring words, plus next-word suggestions, editable learned words, Latin escape, whole-message conversion, and optional swipe input. Version 1.2 notes stable candidates while moving the cursor and ordinary dots in Safari URLs. | Its advertised 98.8% accuracy has no visible evaluation set or methodology. Do not adopt that number as a verified comparison. |
| [iBuben, Albert Harutyunyan](https://apps.apple.com/am/app/ibuben-keyboard/id6787384453) | Adjacent benchmark for suggestions, adaptive correction, editable personal dictionaries, saved phrases, and delete/restore gestures. A reviewer reports lag/freezes; the developer response acknowledges some users experience them. [Apple metadata](https://itunes.apple.com/lookup?id=6787384453&country=am) reports version 2.4.0 on 26 November 2026, newer than the fetched listing history. | The inspected description does **not** establish Latin-input transliteration. A phonetic Armenian layout and a language translator are different features. Its usability and performance claims were not reproduced. |

## Decisions for Nairi

These are recommendations inferred from the evidence and our implementation, not claims about measured competitor performance.

1. **Make Latin input the default.** Keep QWERTY labels and render Armenian directly in the host field. Show the current Latin composition and Armenian candidates so users understand ambiguous conversions. A dedicated Latin/literal candidate preserves names, English words, URLs, and email addresses without losing the composition.
2. **Add word-level spelling choices above deterministic character conversion.** Fixed `e→ե`, `o→ո`, `t→տ`, `r→ր`, etc. cannot choose every Eastern Armenian word correctly. Keep deterministic conversion as a fallback, then rank dictionary candidates using likely Latin variants, frequency, and a small contextual score. Examples needing lexical/contextual choice include `lav e→լավ է`, `mi or→մի օր`, and `ynker→ընկեր`. Do not globally replace every `e` with `է` or every `o` with `օ`.
3. **Offer corrections before silently changing words.** Present literal Armenian conversion, likely spelling, and the raw Latin alternative. A correction accepted or committed on Space must be reversible with one Backspace/undo action. Preserve case and punctuation independently of candidate ranking. Start with explicit candidate acceptance until corpus results justify automatic correction.
4. **Treat suffix shortcuts as optional suggestions.** Offer `ut→ություն` and `ak→ական` completion only in a suitable suffix context or through an explicit action. Blindly replacing those substrings would corrupt ordinary words such as `mutq` and `shakar`. KitKeys’ listing does not establish its exact trigger rules.
5. **Protect editing before adding more features.** Revalidate host context before replacing a composition; commit safely on cursor movement, selection, language change, or unavailable context. Backspace must undo a digraph logically. A suggestion must replace the selected/current word exactly once. Test Space and Return commits, Armenian full stops, and case after suggestions. Hayatar’s release notes make these concrete regression risks.
6. **Prefer speed and controllability to more tools.** Keep candidate work bounded and off the touch-response path; benchmark latency/memory on an older supported iPhone. Keep learning local, optional, editable, and resettable. Do not promise a complete dictionary, AI, or superior accuracy from the existing small word list. Investigate the dictionary’s license before adopting HySpell; its appearance in another product is not permission to bundle it.

## Proposed acceptance corpus

Use a held-out corpus written/reviewed by an Eastern Armenian speaker. Separate deterministic transliteration correctness, candidate recall, first-candidate accuracy, commits/undo, and timing. Do not report an aggregate accuracy without publishing the sample size and test conditions.

Seed expected examples: `barev→բարև`, `dzez→ձեզ`, `inchpes es→ինչպես ես`, `lav e→լավ է`, `mi or→մի օր`, `ynker→ընկեր`, `che→չէ`, `shnorhakalutyun→շնորհակալություն`, `vorovhetev→որովհետև`. Include title case/ALL CAPS, alternative Latin spellings, unknown names, slang, English/code/URLs, mixed scripts, punctuation, a cursor edit mid-word, selection replacement, and Backspace after accepting a candidate. Confirm ambiguous examples with the language reviewer rather than declaring one spelling universally correct.

Success means fewer correction taps and stable in-place editing on a physical iPhone. A modern appearance is useful only after those behaviors are reliable.

### Independent acceptance fixture

[`typing-evaluation.tsv`](typing-evaluation.tsv) contains 48 hand-authored cases. These are proposed product acceptance examples, not a measured accuracy dataset or an independently reviewed linguistic corpus. `candidate_contains` asks whether the expected spelling is available, not whether it is silently imposed. `also_valid_or_literal` records ambiguity or a literal escape; entries separated by `|` are alternatives. `compose_phrase` evaluates sequential word candidates and commits, not a single whole-phrase candidate. `literal_mapping` checks Nairi's documented apostrophe convention. `keep_latin_exact` explicitly selects Keep Latin for the relevant tokens; `mixed_preserve` combines that with Armenian candidates.

Orthography anchors are the [Institute of Language-hosted study of modern Armenian pronunciation and spelling](https://language.sci.am/sites/default/files/book/aknark_ardy_hayereny_uxxaxosutyun.pdf), which discusses the modern spelling of բարև and և, and [Naira Khachibabyan’s article on modern Armenian grammatical usage](https://language.sci.am/sites/default/files/naira_khachibabyan.pdf), which distinguishes forms including շնորհակալություն բոլորին. These establish relevant Armenian forms, not a mandatory ASCII romanization. Informal input variants, proper-name intentions, and colloquial alternatives remain product proposals for speaker review. The original [HySpell project](https://github.com/hyspell/HySpell_3.0.1) is the dictionary source selected for implementation; do not conflate similarly named repositories or infer its data license from a competitor’s App Store text.

Implementation smoke check, 28 November 2026: a temporary Foundation-only CLI compiled `KeyboardEngine.swift` and `TransliterationEngine.swift` against the bundled lexicon. It evaluated 46 rows as 59 candidate-presence, explicit-letter, or one-token Latin-fallback checks, finding no missing expected result. Phrase words used their expected preceding Armenian context. Multi-token address preservation and mixed-text interaction were excluded because they require model sequencing. This did not test default ranking, automatic commits, undo, latency, or any UI; it is not an accuracy benchmark.
