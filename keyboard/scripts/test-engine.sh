#!/bin/zsh
set -euo pipefail
PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEST_BINARY="$(mktemp -t nairi-engine-tests)"
INPUT_BINARY="$(mktemp -t nairi-input-tests)"
trap 'rm -f "$TEST_BINARY" "$INPUT_BINARY"' EXIT
swiftc "$PROJECT_ROOT/Shared/KeyboardEngine.swift" "$PROJECT_ROOT/Tests/KeyboardEngineTests.swift" -o "$TEST_BINARY"
"$TEST_BINARY"
swiftc -O "$PROJECT_ROOT/Shared/KeyboardEngine.swift" "$PROJECT_ROOT/Shared/TransliterationEngine.swift" "$PROJECT_ROOT/Tests/TransliterationEngineTests.swift" -o "$INPUT_BINARY"
NAIRI_LEXICON_PATH="$PROJECT_ROOT/Shared/Resources/ArmenianReformed.lexicon" "$INPUT_BINARY"
