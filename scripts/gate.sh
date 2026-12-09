#!/usr/bin/env bash
# 品質ゲート（commit / push 前に必ず成功させる）。docs/TS_REWRITE_PLAN.md。
#
#   scripts/gate.sh
#
#   0. bun install --frozen-lockfile     （bun.lock どおりに入れる）
#   1. tsc -b                            （型検査。strict）
#   2. bun run lint                      （ESLint と決定論の規則のテスト。docs/DETERMINISM.md）
#   3. cd Packages/core && bun test      （ロジック）
#   4. Mac のビルド                      （xcodegen generate → pod install → xcodebuild、Debug、署名なし）
#
# 4 の xcodegen と pod install は、ネイティブの入力（package.json・bun.lock・project.yml・Podfile・Podfile.lock の中身と、
# apps/desktop/macos/ImagoroTime のファイルの名前の一覧）が前回成功時から変わったときだけ動かし、変わっていなければ xcodebuild の差分ビルドだけにする。
# ビルド成果物（DerivedData・CocoaPods のキャッシュ）は .build/ に置く。
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

case "${1:-}" in
  "") ;;
  -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
  *) echo "usage: $0" >&2; exit 2 ;;
esac

BUILD_ROOT="$ROOT/.build"
export CP_HOME_DIR="${CP_HOME_DIR:-$BUILD_ROOT/cocoapods/home}"
export CP_CACHE_DIR="${CP_CACHE_DIR:-$BUILD_ROOT/cocoapods/cache}"
# Homebrew の CocoaPods（Ruby）は既定では証明書の束を見つけられず cdn.cocoapods.org に繋がらない。
if [[ -z "${SSL_CERT_FILE:-}" && -f /etc/ssl/cert.pem ]]; then export SSL_CERT_FILE=/etc/ssl/cert.pem; fi

LOG_DIR="$BUILD_ROOT/gate"
mkdir -p "$LOG_DIR"

failed=()
step() {
  local name="$1"; shift
  local log="$LOG_DIR/$name.log" start=$SECONDS
  printf '▶ %-14s ' "$name"
  if "$@" >"$log" 2>&1; then
    printf 'OK   (%ds)\n' $((SECONDS - start))
  else
    printf 'FAIL (%ds)  ログ: %s\n' $((SECONDS - start)) "${log#"$ROOT/"}"
    # Xcode 27 は成功した手順にも「failed with exit code 0 but produced no further output」を出すので除く。
    grep -E " error:|error TS|✕|✘|\(fail\)|BUILD FAILED|not found|\[!\]" "$log" | grep -v "exit code 0 but produced" | head -8 | sed 's/^/    /'
    failed+=("$name")
  fi
}

# 指定した場所（git が追う・追っていないが無視しないファイル）の中身のハッシュ。前回成功時と同じなら仕事を飛ばす。
stamp_of() {
  (cd "$ROOT" && git ls-files -co --exclude-standard -- "$@" | LC_ALL=C sort | while IFS= read -r f; do
    [[ -f "$f" ]] && shasum -a 256 "$f"
  done | shasum -a 256 | cut -d' ' -f1)
}
NATIVE_INPUTS=(package.json bun.lock apps/desktop/package.json Packages/core/package.json apps/desktop/macos/project.yml apps/desktop/macos/Podfile apps/desktop/macos/Podfile.lock)
# xcodegen は ImagoroTime のファイルを並べて project を作るので、ファイルを足す・消すと作り直す（中身の変更は xcodebuild が拾う）。
native_stamp() {
  { stamp_of "${NATIVE_INPUTS[@]}"; (cd "$ROOT" && git ls-files -co --exclude-standard -- apps/desktop/macos/ImagoroTime | LC_ALL=C sort); } | shasum -a 256 | cut -d' ' -f1
}

mac_build() {
  local macos="$ROOT/apps/desktop/macos" stamp_file="$LOG_DIR/mac-native.stamp"
  if [[ -f "$stamp_file" && "$(cat "$stamp_file")" == "$(native_stamp)" && -d "$macos/ImagoroTime.xcworkspace" ]] \
    && cmp -s "$macos/Podfile.lock" "$macos/Pods/Manifest.lock"; then
    echo "ネイティブの入力に変更なし（前回成功時と同じ）: xcodegen と pod install を飛ばす"
  else
    rm -f "$stamp_file"
    (cd "$macos" && xcodegen generate && pod install) || return 1
  fi
  (cd "$macos" && xcodebuild -workspace ImagoroTime.xcworkspace -scheme ImagoroTime -configuration Debug \
    -destination 'platform=macOS,arch=arm64' -derivedDataPath "$BUILD_ROOT/desktop" CODE_SIGNING_ALLOWED=NO build) || return 1
  # pod install が Podfile.lock を書き換えることがあるので、ビルドのあとの中身で控える。
  native_stamp > "$stamp_file"
}

cd "$ROOT"
step install bun install --frozen-lockfile
step typecheck bun run typecheck
step lint bun run lint
step core bun run test:core
step mac mac_build

if (( ${#failed[@]} > 0 )); then
  echo "✘ 失敗: ${failed[*]}"
  exit 1
fi
echo "✔ すべて成功"
