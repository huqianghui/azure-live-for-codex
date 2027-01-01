#!/bin/bash
# The input helper, built twice from native/alc-input.swift:
#   build/native/alc-input                              the bare tool: dev runs (npm start) and the scripts' tests
#   build/native/Azure Live for Codex Helper.app        what the packaged app ships and runs
# A bare tool has no name or icon of its own, so System Settings listed it as a second "Azure Live for Codex"
# under Screen Recording and Accessibility (2026-12-31). As a bundle with its own id it shows as
# "Azure Live for Codex Helper"; electron-osx-sign signs it with the app's identity.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(tr -d '[:space:]' < VERSION)
mkdir -p build/native
swiftc -O native/alc-input.swift -o build/native/alc-input
APP="build/native/Azure Live for Codex Helper.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp build/native/alc-input "$APP/Contents/MacOS/alc-input"
cp build/icon.icns "$APP/Contents/Resources/icon.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>dev.local.azure-live-for-codex.helper</string>
  <key>CFBundleName</key><string>Azure Live for Codex Helper</string>
  <key>CFBundleDisplayName</key><string>Azure Live for Codex Helper</string>
  <key>CFBundleExecutable</key><string>alc-input</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSUIElement</key><true/>
  <key>NSScreenCaptureUsageDescription</key><string>Azure Live for Codex 在操作应用时截取它的窗口，看清要点哪里。</string>
</dict>
</plist>
PLIST
