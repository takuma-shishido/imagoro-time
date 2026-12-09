# imagoro-time

遠くにいる友人が「今ごろ何時か」を Mac のメニューバーに常時表示するアプリ。

```
🇬🇧 16:58 9/3(木)   Ⓑ 08:58 9/3(木)   🐱 03:58 9/4(金)
```

- アイコンは **任意の画像** (ドラッグ&ドロップ / ファイル選択)、絵文字、または名前の頭文字から自動生成
- メニューバーには時刻に加えて **名前・日付・曜日・秒** を任意で表示
- メニューバーの項目を押すと一覧: アイコン / 名前 / 都市 / 時差 / 大きな時刻 / 日付 (曜日) / 前日・翌日 / 生活時間帯

## インストール

```sh
scripts/build-app.sh
cp -R dist/imagoro-time.app /Applications/
open /Applications/imagoro-time.app
```

bun・Xcode・XcodeGen・CocoaPods が要ります。

## 使い方

- メニューバーの項目 → **人を追加…** で名前・アイコン (画像 / 絵文字)・タイムゾーンを入力。タイムゾーンは「tokyo」「new york」のように都市名を打つと候補が絞り込まれ、↑↓ で選び、Enter で確定、もう一度 Enter で保存します
- 一覧の行を押すと編集 (削除もここ)。行の右の矢印で並べ替え
- **メニューバーの表示** → 名前 / 日付 / 曜日 / 秒 を切り替え
- 設定は `~/Library/Application Support/imagoro-time/people.json`、アイコン画像は同 `icons/` に保存 (手で編集も可)。ファイルが読めないときは上書きせずに知らせます
- メニューバーが他のアイコンで満杯だと、ノッチ付き Mac では項目が隠れます。表示項目を減らすか常駐アプリを整理してください

## 言語

システムの優先言語に従って 日本語 / English / 简体中文 / 繁體中文 / 한국어 で表示します
(日付・曜日の書式は端末のロケール)。文言は [Packages/core/src/l10n.ts](Packages/core/src/l10n.ts) にまとめてあり、
環境変数 `IMAGORO_LANG=en` で言語と書式を強制できます。

## 開発

TypeScript（React Native for macOS）で書いています。ロジックは `Packages/core`、Mac のアプリは `apps/desktop`。
同じ状態に同じイベントを与えれば同じ結果になるように作り、その決まりを lint で守っています（[docs/DETERMINISM.md](docs/DETERMINISM.md)）。
作りの全体は [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

```sh
bun install
scripts/gate.sh                                   # 型検査・lint・テスト・Mac のビルド（Debug）
(cd apps/desktop && bunx react-native start)      # Debug のアプリは Metro から JS を読む
open .build/desktop/Build/Products/Debug/imagoro-time.app
```

## 要件

macOS 14 以降（Apple シリコン・Intel）
