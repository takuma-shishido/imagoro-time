# 作り

imagoro-time は TypeScript（React Native for macOS）で書いている。2026-12 に Swift 版（AppKit、最後の版は commit `e472f18` の `Sources/`）から書き直した。課題は Linear の Imagoro-time プロジェクト（親 HID-48）。

## 決めたこと

| 項目 | 決定 |
|---|---|
| 形 | dotoday の TS 版と同じ。bun の workspace、ロジックは `Packages/core`（純粋な TypeScript・`bun test`）、Mac のアプリは `apps/desktop`（react-native-macos 0.83）。画面は core を呼んで描くだけ |
| 版 | React 19.2.0・React Native 0.83.10・react-native-macos 0.83.0（dotoday と同じ）。macOS 14 以降 |
| 決定論 | docs/DETERMINISM.md。lint（`eslint.determinism.mjs`）で守り、例外のリストは 0 行 |
| Xcode のプロジェクト | `apps/desktop/macos/project.yml`（XcodeGen）から作り、`.xcodeproj` は commit しない。`pod install` が React Native の Pod をつなぐ |
| メニューバー | Swift の `AppDelegate`（`apps/desktop/macos/ImagoroTime/`）が `NSStatusItem` と `NSPopover` を持ち、ポップオーバーの中に RN の画面（`apps/desktop/src/App.tsx`）を出す。`LSUIElement` で Dock に出さない |
| 保存の形 | Swift 版と同じ（`~/Library/Application Support/imagoro-time/people.json`・`icons/`、UserDefaults の `showName`・`showDate`・`showWeekday`・`showSeconds`）。Bundle ID `dev.shishido.imagoro-time` とアプリの名前 `imagoro-time.app` も同じ |
| Packages/ui | 作らない。Mac だけなので部品は `apps/desktop/src` に置く |

## リポジトリの形

```
Packages/core/src/     ロジック
  app.ts               アプリの状態・イベント・update・効果
  view.ts              メニューバーと画面に出すもの（状態の純粋な関数）
  time.ts              時刻・時差・日付と曜日の書式（Intl に時間帯とロケールを渡す）
  people.ts            people.json の読み書き・アバター
  zones.ts             時間帯の絞り込み
  l10n.ts              文言 5 言語
  foundation/          Step・Runner・DeadlineScheduler・Clock・IdSource
  system/              本物の時計と ID
Packages/core/test/    bun test。fixtures/swift-snapshots.json は Swift 版の計算の答え（作り方は同じフォルダの .swift）
apps/desktop/src/
  App.tsx              根（知らせ・一覧・編集のページ）
  screens/             一覧（ListScreen）・追加と編集（EditScreen）
  components.tsx       部品（アバター・メニューの行・ボタン・SF Symbols）
  runtime/             組み立ての根（live.tsx）・効果の受け手・ネイティブのモジュールの型・本物のタイマー
  adapters/            OS の通知・ポップオーバーの高さ・候補の一覧のスクロール
apps/desktop/macos/ImagoroTime/
  AppDelegate.swift    メニューバーの項目とポップオーバー
  ImagoroNative.swift  JS から呼ぶ OS の機能（起動時に読むもの・保存・画像の取り込み・ログイン時に起動・OS の通知）
  StatusBarRenderer.swift  メニューバーの絵（Swift 版と同じ寸法）
  ImagoroSymbolView.swift  SF Symbols の部品
patches/               react-native-macos の修正（下の「react-native-macos について」）
scripts/gate.sh        品質ゲート
scripts/build-app.sh   配る形の .app を dist/ に作る
```

- node_modules はリポジトリ直下に平らに置く（`bunfig.toml` の `linker = "hoisted"`）。Metro・CocoaPods・React Native の CLI はこの形を前提に探す。
- Metro は `apps/desktop/metro.config.js` でリポジトリ直下を見る。

## 流れ

1. 起動: `runtime/live.tsx` が `ImagoroNative.launchInfo`（people.json の中身・時間帯・言語・表示の設定・ログイン時に起動）と時間帯の一覧を読み、`initialAppState` を作って `Runner` に渡す。
2. 画面の操作は `AppIntent` を送り、`stampIntent` が要るものに ID と時刻を付けて `updateApp` に通す。
3. update の効果（保存・画像の取り込み・ログイン時に起動など）は `runtime/effects.ts` がネイティブに頼む。結果と失敗はイベントで戻る。
4. 状態が変わるたびに `statusItemContent(state)` を計算し、変わっていればネイティブが絵にしてメニューバーに載せる。
5. 次に表示が変わる時刻（次の分・秒）は `appDeadline` が決め、`DeadlineScheduler` がその時刻に `deadlineReached` を送る。時計・時間帯・言語の変更とスリープからの復帰は `adapters/SystemInputs.tsx` がイベントにする。

## 品質ゲート

`scripts/gate.sh`: `bun install --frozen-lockfile` → 型検査 `tsc -b` → lint（`bun run lint`）→ `Packages/core` のテスト → Mac のビルド（`xcodegen generate` → `pod install` → `xcodebuild`、Debug、署名なし）。xcodegen と pod install はネイティブの入力（依存・project.yml・Podfile と、`ImagoroTime/` のファイルの名前）が変わったときだけ動く。ビルド成果物は `.build/`。

CI（`.github/workflows/ci.yml`）は Linux で型検査・lint・core のテストを動かす。

## ビルドの環境（Xcode 27.2）

| 対象 | すること | 理由 |
|---|---|---|
| Pod の配布先 | すべての Pod の配布先を macOS 14.0 以上にそろえる（`Podfile` の `post_install`） | Xcode 27 は配布先 macOS 12 未満のターゲットをエラーにする |
| Podfile | `react_native_path`（`../../../node_modules/react-native-macos`）を `use_react_native!` と `react_native_post_install` の両方に渡す | 既定はアプリの直下の node_modules を探す |
| CocoaPods | `SSL_CERT_FILE=/etc/ssl/cert.pem`（`gate.sh`・`build-app.sh` が付ける） | Homebrew の Ruby が証明書の束を見つけられず cdn.cocoapods.org に繋がらない |
| RN の束を作るスクリプト | `ENABLE_USER_SCRIPT_SANDBOXING: NO`（`project.yml`） | スクリプトが node_modules を読む |
| Info.plist | `CFBundleLocalizations` に 5 言語 | 無いと `Locale.current` が `en_JP` のようになり、日付が英語の書式になる。画像を選ぶパネルも英語になる |

## react-native-macos について

`patches/react-native-macos@0.83.0.patch`（`bun patch`。`package.json` の `patchedDependencies`）で次を直している。

| 直したこと | 症状 |
|---|---|
| 1 行の TextInput の Enter で、`submitBehavior` が `blurAndSubmit` のときだけフォーカスを外す（`RCTBackedTextInputDelegateAdapter.mm`。iOS の `textFieldShouldReturn:` と同じ分け方） | タイムゾーン欄で Enter で候補を確定すると欄からフォーカスが外れ、続けて Enter で保存できない |
| Fabric の `PlatformColor` の macOS の表に `systemTealColor`・`systemIndigoColor` を足す（`RCTPlatformColorUtils.mm`） | 頭文字のアバターの 8 色のうち 2 色が透明になる |

ほかに分かっていること。

- RN の画面は `NSPopover` の中でも描ける。根のビュー（`RCTSurfaceHostingView`）は白を塗るので透明にする（`AppDelegate.swift`）。大きさは JS が測った高さをネイティブに渡す（`adapters/PopoverSize.tsx`）。
- 型定義に無い View の `tooltip` は `apps/desktop/src/react-native-macos.d.ts` で足している（ネイティブは対応している）。
- RN macOS の Fabric の View は AX の押す操作（`accessibilityPerformPress`）を持たない。VoiceOver で押せない。
- Hermes の `Intl.DateTimeFormat`（時間帯・`formatToParts`）は Swift 版と同じ答えを返す（`fixtures/swift-snapshots.json` の 1,080 件をアプリの中で突き合わせて 0 件違い。2026-12-08）。

## Swift 版との違い

| 項目 | Swift 版 | TS 版 |
|---|---|---|
| 一覧 | `NSMenu` のドロップダウン（行ごとのサブメニューで編集・並べ替え・削除） | ポップオーバー。行を押すと編集のページ（削除もここ）、行の右の矢印で並べ替え |
| 追加・編集 | 別の窓のパネル | ポップオーバーの中のページ |
| 取り込んだ画像 | 128×128 に引き伸ばす（縦横比が崩れる） | 中央を正方形に切り抜いて 128×128 |
| 読めない people.json | 空として扱い、次の保存で上書きする | 知らせを出し、人を変える操作を受け付けず、上書きしない |
| 対応 OS | macOS 13 以降 | macOS 14 以降 |
