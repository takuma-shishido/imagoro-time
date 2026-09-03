#!/bin/sh
# swift build して dist/imagoro-time.app を組み立てる。
set -eu
cd "$(dirname "$0")"
swift build -c release
APP=dist/imagoro-time.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp .build/release/ImagoroTime "$APP/Contents/MacOS/ImagoroTime"
cp Info.plist "$APP/Contents/Info.plist"
codesign --force --sign - "$APP" >/dev/null 2>&1 || true
echo "built: $APP"
echo "install: cp -R $APP /Applications/"
