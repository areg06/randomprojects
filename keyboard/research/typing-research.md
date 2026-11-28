# Offline Armenian typing: implementation notes

The selected target is Eastern Armenian as used in Armenia, with reformed spelling. The implemented input engine offers manual alternatives for informal Latin input. It does not claim to implement a complete Armenian language model, infer every intended spelling, or provide a full morphological spellchecker.

## Why literal transliteration needs alternatives

Formal romanization preserves distinctions that people often omit in ASCII chat: ե/է, ո/օ, տ/թ, պ/փ, ր/ռ, and ճ/չ. The Library of Congress table also distinguishes Classical/Eastern and Western pronunciation and explicitly marks digraph ambiguities. ISO's current standard describes unambiguous written conversion and puts pronunciation outside its scope. Consequently, using a formal reverse transliterator alone would not solve informal input ambiguity. [Library of Congress Armenian table](https://www.loc.gov/catdir/cpso/romanization/armenian.pdf), [ISO 9985:2026](https://committee.iso.org/standard/87132.html?browse=tc).

The ICU/CLDR Armenian transform is a useful small, auditable baseline, but uses scholarly distinctions such as ē, ə, č, and aspirating marks. Its j maps to ձ, whereas common informal input often expects ջ. Nairi therefore keeps a separate explicit informal mapping and uses a lexicon for alternatives. [ICU transform source](https://github.com/unicode-org/icu/blob/main/icu4c/source/data/translit/Latn_Armn.txt).

Keyman's Armenian Mnemonic source demonstrates a practical context-sensitive digraph keyboard and is MIT licensed. It is a useful implementation reference rather than a frequency model. [Keyboard source](https://github.com/keymanapp/keyboards/blob/master/release/a/armenian_mnemonic/source/armenian_mnemonic.kmn), [MIT notice](https://github.com/keymanapp/keyboards/blob/master/release/a/armenian_mnemonic/LICENSE.md).

## Data actually bundled

Nairi uses the original HySpell author's **reformed** lemma dictionary at revision `8c730fab8e88beab32509b9eb0307c5c49874d43`. The dictionary directory itself includes the author's MIT permission and explicitly requires preservation of the author's memo, copyright, and permission notice. The exact notice ships in `Shared/Resources/HySpell-LICENSE.txt`; source URL, checksum, transformation, and limitations ship in `ArmenianReformed.provenance.json`. [Pinned dictionary license](https://github.com/seroujo/HySpell3.0_Source/blob/8c730fab8e88beab32509b9eb0307c5c49874d43/HySpell/Dictionaries/license.txt), [Pinned reformed dictionary](https://github.com/seroujo/HySpell3.0_Source/blob/8c730fab8e88beab32509b9eb0307c5c49874d43/HySpell/Dictionaries/Dictr/hy-r.dic).

The import script strips affix flags, keeps Armenian-only lemmas, lowercases, deduplicates, and builds a folded Latin lookup index. It retains **161,559 lemmas** in a **2,617,833-byte** resource. The source dictionary is about 22 MB because of its extensive affix flag lists. Stripping flags does not generate inflected words: editorial everyday forms supplement the lemma list, and unmatched forms remain typable.

Other investigated sources were not bundled. `martakert/hyspell` declares CC0 but its short README gives no source history for the original uploaded lexicon. The older araktransfer dictionary distributed by wooorm carries its own GPL/LGPL/MPL tri-license, separately from the package's MIT wrapper. Using the original HySpell dictionary and its explicit author notice provides a clearer provenance chain. [martakert license](https://github.com/martakert/hyspell/blob/main/LICENSE), [wooorm per-dictionary license](https://github.com/wooorm/dictionaries/blob/main/dictionaries/hy/license).

No external word-frequency corpus is bundled. UD Armenian ArmTDP is a credible possible future source for modest Eastern Armenian token counts and held-out evaluation, with an explicit CC BY-SA 4.0 license. Its metadata includes manually checked genres and transliterations. Derived data would need its own corresponding attribution and license handling. It is much smaller and more formal than a representative private-chat corpus. [ArmTDP source and documentation](https://github.com/UniversalDependencies/UD_Armenian-ArmTDP), [data license](https://github.com/UniversalDependencies/UD_Armenian-ArmTDP/blob/master/LICENSE.txt).

## Implemented behavior and practical limits

- Live text follows deterministic phonetic rules. Selecting a candidate is the only action that applies a lexicon alternative.
- Ambiguous folded keys allow `che` → `չէ`, `ete` → `եթե`, `chisht` → `ճիշտ`, `dzmer` → `ձմեռ`, and `shakar` → `շաքար`. They do not assert that every other spelling sharing the same Latin key is incorrect.
- Common aliases support `vonc` → `ոնց` and several spellings of `shnorhakalutyun`. Editorial context bonuses suggest `լավ e` → `լավ է` and `մի or` → `մի օր`.
- At most three choices are returned. Exact entered Latin is always the last choice. Unknown words retain a phonetic choice. The existing live phonetic text remains visible even when two stronger spelling candidates occupy the first two slots.
- `ut` and `ak` offer manual `ություն` and `ական` shortcuts. There is no automatic suffix expansion.
- Initial `evropa`/`yevropa` preserves separate `եվ`; internal `ye`/`vo` preserves յ/վ. These position rules fix literal conversion defects without selecting dictionary words automatically.

The resource stores front-coded Latin keys and one-byte Armenian letters, with a checkpoint every 32 records. It is memory-mapped; lookup reads at most 224 records per query. The implementation never expands the entire dictionary into a Swift string dictionary or builds combinatorial spelling variants. Editorial words are pre-indexed once. Optimized local Mac testing measured approximately 0.2 ms per warm query across 800 queries; this is a development measurement, not an iPhone performance guarantee.

Run `scripts/test-engine.sh` for pure Swift checks. Rebuild source data explicitly with `python3 scripts/import-armenian-lexicon.py`; the importer validates the pinned upstream SHA-256. `NAIRI_LEXICON_PATH` can point the command-line tests at a chosen compiled resource.

For later quality work, collect an independently authored consented test set of real Eastern Armenian Latin inputs, compare top-one and top-two intended-word accuracy, include names and mixed English, and keep difficult ambiguous cases as manual choices. A measured frequency ranking or compact bigram model should follow that evaluation, rather than being described as already present.
