# TypeScript 版（React Native for macOS）への書き直し — 計画書

状態: **土台（HID-49）と決定論の lint（HID-50）済み**。ブランチ `ts-rewrite`。リリースは 2026-12-15。課題は Linear の Imagoro-time プロジェクト（親 HID-48）。

## 決めたこと

| 項目 | 決定 |
|---|---|
| 形 | dotoday の TS 版（`ts-rewrite` ブランチ）と同じ。bun の workspace、ロジックは `Packages/core`（純粋な TypeScript・`bun test`）、Mac のアプリは `apps/desktop`（react-native-macos 0.83）。画面は core を呼んで描くだけ |
| 版 | React 19.2.0・React Native 0.83.10・react-native-macos 0.83.0（dotoday と同じ） |
| 決定論 | docs/DETERMINISM.md。lint（`eslint.determinism.mjs`）で守り、例外のリストは 0 行から始めて増やさない |
| Xcode のプロジェクト | `apps/desktop/macos/project.yml`（XcodeGen）から作り、`.xcodeproj` は commit しない。`pod install` が React Native の Pod をつなぐ |
| メニューバー | Swift の `AppDelegate`（`apps/desktop/macos/ImagoroTime/`）が `NSStatusItem` と `NSPopover` を持ち、ポップオーバーの中に RN の画面（`apps/desktop/src/App.tsx`）を出す。`LSUIElement` で Dock に出さない |
| 保存の形 | Swift 版と同じ（`~/Library/Application Support/imagoro-time/people.json`・`icons/`）。Bundle ID `dev.shishido.imagoro-time` とアプリの名前 `imagoro-time.app` も同じ |
| Swift 版 | `Package.swift`・`Sources/` は仕様書として残し、TS 版で同じことができたら消す（HID-58） |
| Packages/ui | 作らない。Mac だけなので部品は `apps/desktop/src` に置く |

## リポジトリの形

```
apps/desktop/          Mac のアプリ（react-native-macos）。画面と、実行器・アダプタ
  src/                 画面（App.tsx）、runtime/（組み立ての根・本物のタイマー）、adapters/（OS のアダプタ）
  macos/               project.yml（XcodeGen）・Podfile・ImagoroTime/（AppDelegate.swift・Info.plist）
Packages/core/         ロジック（状態・イベント・update・効果・時刻の計算）。bun test
eslint.determinism.mjs 決定論の規則（docs/DETERMINISM.md）
scripts/gate.sh        品質ゲート
Package.swift・Sources/ Swift 版（HID-58 で消す）
```

- node_modules はリポジトリ直下に平らに置く（`bunfig.toml` の `linker = "hoisted"`）。Metro・CocoaPods・React Native の CLI はこの形を前提に探す。
- Metro は `apps/desktop/metro.config.js` でリポジトリ直下を見る。解決は React Native の CLI の既定（Mac では react-native を react-native-macos に置き換える）のまま。

## 品質ゲート

`scripts/gate.sh`: `bun install --frozen-lockfile` → 型検査 `tsc -b` → lint（`bun run lint`）→ `Packages/core` のテスト → Mac のビルド（`xcodegen generate` → `pod install` → `xcodebuild`、Debug、署名なし）。xcodegen と pod install はネイティブの入力が変わったときだけ動く。ビルド成果物は `.build/`。

CI（`.github/workflows/ci.yml`）は Linux で型検査・lint・core のテストを動かす。

## 開発

```sh
bun install
scripts/gate.sh                                   # Mac のアプリも作る（.build/desktop/Build/Products/Debug/imagoro-time.app）
(cd apps/desktop && bunx react-native start)      # Debug のアプリは Metro から JS を読む
open .build/desktop/Build/Products/Debug/imagoro-time.app
```

## ビルドの環境（Xcode 27.2）

| 対象 | すること | 理由 |
|---|---|---|
| Pod の配布先 | すべての Pod の配布先を macOS 14.0 以上にそろえる（`Podfile` の `post_install`） | Xcode 27 は配布先 macOS 12 未満のターゲットをエラーにする |
| Podfile | `react_native_path`（`../../../node_modules/react-native-macos`）を `use_react_native!` と `react_native_post_install` の両方に渡す | 既定はアプリの直下の node_modules を探す |
| CocoaPods | `SSL_CERT_FILE=/etc/ssl/cert.pem`（`gate.sh` が付ける） | Homebrew の Ruby が証明書の束を見つけられず cdn.cocoapods.org に繋がらない |
| RN の束を作るスクリプト | `ENABLE_USER_SCRIPT_SANDBOXING: NO`（`project.yml`） | スクリプトが node_modules を読む |

## 分かったこと

- react-native-macos の RN の画面は `NSPopover` の中でも描ける（`RCTSurfaceHostingProxyRootView` に Fabric のビューが載る）。ルートのビューは寸法 0 で作られるので、ポップオーバーの大きさを先に与える。
