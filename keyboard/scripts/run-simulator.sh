#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DERIVED_DATA="${NAIRI_DERIVED_DATA:-$PROJECT_DIR/.build/DerivedData}"
DEVICE_ID="${NAIRI_SIMULATOR_ID:-}"

if [[ -z "$DEVICE_ID" ]]; then
    DEVICE_ID="$(xcrun simctl list devices available -j | /usr/bin/python3 -c '
import json, sys
devices = [d for group in json.load(sys.stdin)["devices"].values() for d in group if d.get("isAvailable") and d["name"].startswith("iPhone")]
if not devices:
    sys.exit("No available iPhone simulator. Install an iOS runtime in Xcode Settings > Components.")
devices.sort(key=lambda d: (d["state"] != "Booted", d["name"] != "iPhone 16", d["name"]))
print(devices[0]["udid"])
')"
fi

if ! xcrun simctl list devices booted -j | /usr/bin/python3 -c 'import json,sys; device=sys.argv[1]; sys.exit(0 if any(d["udid"] == device for group in json.load(sys.stdin)["devices"].values() for d in group) else 1)' "$DEVICE_ID"; then
    xcrun simctl boot "$DEVICE_ID"
fi
open -a Simulator
xcrun simctl bootstatus "$DEVICE_ID" -b
xcodebuild -project "$PROJECT_DIR/Nairi.xcodeproj" -scheme Nairi \
    -configuration Debug -destination "platform=iOS Simulator,id=$DEVICE_ID" \
    -derivedDataPath "$DERIVED_DATA" CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- build
xcrun simctl install "$DEVICE_ID" "$DERIVED_DATA/Build/Products/Debug-iphonesimulator/Nairi.app"
xcrun simctl launch "$DEVICE_ID" com.areg.nairi

echo "Nairi is running. Enable its extension in Simulator Settings > General > Keyboard > Keyboards > Add New Keyboard."
