#!/usr/bin/env bash
# Build out/make/Azure Live for Codex-<version>-arm64.dmg from the packaged app, with an
# /Applications link for drag-to-install. Uses `hdiutil create -srcfolder` (no mount/detach cycle).
set -euo pipefail
cd "$(dirname "$0")/.."
APP="out/Azure Live for Codex-darwin-arm64/Azure Live for Codex.app"
VERSION=$(node -p "require('./package.json').version")
[ -d "$APP" ] || { echo "missing $APP — run npm run package first" >&2; exit 1; }
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
mkdir -p out/make
OUT="out/make/Azure Live for Codex-$VERSION-arm64.dmg"
rm -f "$OUT"
hdiutil create -volname "Azure Live for Codex" -srcfolder "$STAGE" -ov -format ULFO "$OUT" >/dev/null
echo "wrote $OUT"
