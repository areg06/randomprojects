#!/usr/bin/env python3
"""Build a compact, indexed reformed-Armenian lemma lexicon. No third-party packages."""
from pathlib import Path
import hashlib
import json
import struct
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = ROOT / "Shared" / "Resources"
REVISION = "8c730fab8e88beab32509b9eb0307c5c49874d43"
BASE = f"https://raw.githubusercontent.com/seroujo/HySpell3.0_Source/{REVISION}/HySpell/Dictionaries/"
DICTIONARY_URL = BASE + "Dictr/hy-r.dic"
EXPECTED_SHA256 = "cb405cd0a5859b14c75ca493309d1c8d376c3b63dfae09505185ec0998e339a2"
ROMAN = dict(zip("աբգդեզէըթժիլխծկհձղճմյնշոչպջռսվտրցւփքօֆև", [
    "a", "b", "g", "d", "e", "z", "e", "y", "t", "zh", "i", "l", "kh", "c", "k", "h", "dz", "gh", "ch", "m", "y", "n", "sh", "o", "ch", "p", "j", "r", "s", "v", "t", "r", "c", "w", "p", "k", "o", "f", "ev"
]))

def main():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    original = urllib.request.urlopen(DICTIONARY_URL).read()
    digest = hashlib.sha256(original).hexdigest()
    if digest != EXPECTED_SHA256:
        raise SystemExit("Source checksum differs; review upstream before updating data.")
    words = set()
    for line in original.decode("utf-8-sig").splitlines()[1:]:
        word = line.split("/")[0].split("\t")[0].split(" ")[0].strip().lower()
        if word and len(word) <= 48 and all("\u0561" <= c <= "\u0587" for c in word):
            words.add(word)
    def key(word):
        return "".join("u" if c == "\0" else ROMAN[c] for c in word.replace("ու", "\0"))
    entries = sorted((key(word), word) for word in words)
    records = bytearray()
    checkpoints = []
    previous = b""
    for index, (latin, word) in enumerate(entries):
        encoded = latin.encode("ascii")
        prefix = 0
        if index % 32:
            while prefix < min(len(previous), len(encoded)) and previous[prefix] == encoded[prefix]:
                prefix += 1
        else:
            checkpoints.append((len(records), encoded))
        suffix = encoded[prefix:]
        letters = bytes(ord(c) - 0x0560 for c in word)
        records.extend(bytes([prefix, len(suffix), len(letters)]))
        records.extend(suffix)
        records.extend(letters)
        previous = encoded
    index_data = bytearray()
    for offset, latin in checkpoints:
        index_data.extend(struct.pack("<IB", offset, len(latin)))
        index_data.extend(latin)
    header = b"NAI1" + struct.pack("<III", len(entries), len(checkpoints), len(index_data))
    payload = header + index_data + records
    (DESTINATION / "ArmenianReformed.lexicon").write_bytes(payload)
    notice = urllib.request.urlopen(BASE + "license.txt").read()
    (DESTINATION / "HySpell-LICENSE.txt").write_bytes(notice)
    provenance = {
        "source": "HySpell Armenian Spellchecker — Reformed Orthography lemma dictionary",
        "author": "Haro Mherian / hyspell.com", "revision": REVISION,
        "dictionary_url": DICTIONARY_URL, "dictionary_sha256": digest,
        "license_url": BASE + "license.txt", "license": "Author's MIT license; preserve the author's memo and notice",
        "transformation": "Strip Hunspell affix flags, lowercase, keep Armenian-only lemmas of at most 48 characters, deduplicate, index folded Roman keys, encode Armenian letters in one byte, front-code keys in blocks of 32.",
        "word_count": len(entries), "bundle_bytes": len(payload),
        "limitations": "A lemma list, not a frequency corpus or a full inflectional spellchecker. No Hunspell executable or code is bundled."
    }
    (DESTINATION / "ArmenianReformed.provenance.json").write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n")
    print(f"Imported {len(entries):,} lemmas; {len(payload):,} bytes; SHA-256 {hashlib.sha256(payload).hexdigest()}")

if __name__ == "__main__":
    main()
