#!/usr/bin/env bash
# 配る形の imagoro-time.app（Release、Apple シリコンと Intel の両方、JS は Hermes のバイトコードで同梱）を dist/ に作る。署名と公証は HID-59。
#
#   scripts/build-app.sh
#   cp -R dist/imagoro-time.app /Applications/
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_ROOT="$ROOT/.build"
export CP_HOME_DIR="${CP_HOME_DIR:-$BUILD_ROOT/cocoapods/home}"
export CP_CACHE_DIR="${CP_CACHE_DIR:-$BUILD_ROOT/cocoapods/cache}"
if [[ -z "${SSL_CERT_FILE:-}" && -f /etc/ssl/cert.pem ]]; then export SSL_CERT_FILE=/etc/ssl/cert.pem; fi

cd "$ROOT"
bun install --frozen-lockfile
(cd apps/desktop/macos && xcodegen generate && pod install)
(cd apps/desktop/macos && xcodebuild -workspace ImagoroTime.xcworkspace -scheme ImagoroTime -configuration Release \
  -destination 'generic/platform=macOS' -derivedDataPath "$BUILD_ROOT/desktop-release" CODE_SIGNING_ALLOWED=NO build)

rm -rf dist && mkdir -p dist
cp -R "$BUILD_ROOT/desktop-release/Build/Products/Release/imagoro-time.app" dist/
echo "dist/imagoro-time.app"
