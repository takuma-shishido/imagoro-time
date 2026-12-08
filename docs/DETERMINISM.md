# 決定論的な設計

同じ状態に同じイベントの列を与えれば、いつ・どの Mac で動かしても同じ状態と同じ副作用になるように作る。テストは時計・ID・時間帯・ロケールを固定して、イベントの列から状態と効果を確かめる。決まりは lint（`eslint.determinism.mjs`）で守る。

dotoday（`ts-rewrite` ブランチの docs/DETERMINISM.md）の決まりを写し、imagoro-time に要らないもの（iPhone・reanimated・同期・保存先の書き換えの関数）を外した。

## 方針

1. **状態は 1 か所に持ち、遷移は純粋な関数にする。** `update(state, event) → { state, effects }`。update は時刻・乱数・ID を自分で取らず、要るものはイベントが運ぶ。
2. **副作用は効果の値で返す。** ファイルの保存・アイコンの書き出し・メニューバーの表示・ログイン時に起動の登録は、update が効果として返し、実行器が 1 か所で動かす。
3. **時刻・ID・乱数は注入する。** `Clock`・`IdSource`・`Random` を外から渡す。テストは固定の時計・連番の ID・シード付きの乱数を渡す。
4. **自分の時間帯とロケールは値で持つ。** 端末の時間帯・言語は OS のアダプタが読み、イベントにして状態に入れる。時刻の書式は、状態にある時間帯とロケールを必ず引数で渡して作る（`Intl.DateTimeFormat(locale, { timeZone })`）。
5. **時間の経過はイベントにする。** 次に表示が変わる時刻（秒を出すなら次の秒、出さないなら次の分）を状態から計算し、スケジューラがその時刻に `deadlineReached` を送る。テストは仮想の時計を進める。
6. **画面は状態の純粋な関数にする。** 画面は状態を受け取って描き、操作をイベントにして送る。命令的な UI の操作（スクロールなど）は、状態から導いた目標をアダプタに渡す。
7. **許可した場所の外では、副作用と非決定の入口を lint で禁止する**（下の「lint」）。

## 名前

| もの | 名前 | 中身 |
|---|---|---|
| 状態 | `<名前>State` | 不変の値（クラスのインスタンスや関数を持たない）。期限は `Instant` で持つ |
| イベント | `<名前>Event` | `type` で分けた合併型。起きたことを過去形で名付ける（`personAdded`・`deadlineReached`・`timeZoneChanged`）。時刻・新しい ID はイベントの値として持つ |
| update | `update<名前>(state, event)` | 純粋な関数。戻り値は `Step<State, Effect>`（`{ state, effects }`） |
| 効果 | `<名前>Effect` | `type` で分けた合併型。することを命令形で名付ける（`savePeople`・`writeIcon`・`showStatusItem`） |
| 初期状態 | `initial<名前>State(…)` | 引数で必要な値（今の時刻・時間帯・ロケールなど）を受け取る |
| 実行器 | `Runner`（`Packages/core/src/foundation/runner.ts`） | 状態を 1 か所に持ち、イベントを update に通し、返った効果を動かす。結果はイベントにして update に戻す |
| スケジューラ | `DeadlineScheduler`（同じファイル） | 状態の一番早い期限にタイマーを 1 つだけ掛け、期限が来たらイベントを送る |
| OS のアダプタ | ファイル `<OS の機能>Adapter.ts` | OS からの入力（時計・時間帯・言語の変更、外観、スリープからの復帰、メニューを開いた・閉じた）を購読してイベントにして送る |
| 時計 | `Clock`（`now(): Instant`） | 本物は `systemClock`、テストは `fixedClock(at)`・`VirtualClock`（`advance(ms)`・`set(at)`）・`steppingClock(start, step)` |
| ID | `IdSource`（`next(): string`） | テストは `sequentialIds()`（連番） |

## 置き場

lint の「許可した場所」はこの表のフォルダ・ファイルと 1 対 1（`eslint.determinism.mjs` の `allowed`）。変えるときは両方を同時に変える。

| フォルダ | 置くもの | 使ってよいもの |
|---|---|---|
| `Packages/core/src/<分野>/` | 状態・イベント・update・効果の型・初期状態・期限の計算・表示する文字列の計算 | 純粋な計算だけ |
| `Packages/core/src/foundation/` | `Step`・`foldEvents`、`Runner`・`DeadlineScheduler`（タイマーは `Timers` で受け取る）、`Clock`・`IdSource` の型とテスト用の実装 | 純粋な計算だけ |
| `Packages/core/src/system/` | `systemClock` など本物の時計・ID・乱数。`Packages/core/src/index.ts` はこれを公開するためだけに読み込む | `Date.now`・`Temporal.Now`・`Math.random`・`crypto` ほか、下の表の非決定の入口 |
| `apps/desktop/src/runtime/` | 組み立ての根（本物の時計とタイマーを作り、実行器とスケジューラを 1 つずつ作って持つ。OS の購読を始める）、効果の受け手（ネイティブのモジュールを呼ぶ） | `useEffect`・`useLayoutEffect`、`systemClock` など、ネイティブのモジュール |
| `apps/desktop/src/runtime/timers.ts` | 本物のタイマー（`Timers` の実装。組み立ての根がスケジューラに渡す） | 上の `runtime/` のものと、タイマー（`setTimeout` など） |
| `apps/desktop/src/adapters/` | OS のアダプタ（OS の値の読み出しと購読をイベントにする）と UI のアダプタ（スクロールなどの目標を部品に当てる） | `useEffect`・`useLayoutEffect`、外からの入力、ネイティブのモジュール、命令的なスクロール |
| ほか（`apps/desktop/src/screens`・`apps/desktop/src/components` など） | 画面と部品。状態を受け取って描き、操作をイベントにして送る | 上のどれも使わない |

- 実行器・スケジューラ・アダプタは、受け取ったものを当てる・送るだけにして判断を書かない。判断は update に書いてテストする。
- core の関数は時刻・ID・時間帯・ロケールを必ず外から受け取り、省略したときに本物を使う既定値を持たない。
- 1 つの操作（1 つのイベント）で時計を読むのは 1 回。操作の始めに読み、内側の関数には `now` を引数で渡す。

### 実行器とスケジューラ

`Runner`・`DeadlineScheduler` は dotoday の `Packages/core/src/foundation/runner.ts` をそのまま写した。動きの決まりはファイルの先頭のコメントと `Packages/core/test/runner.test.ts`。

- 本物のタイマーは `apps/desktop/src/runtime/timers.ts` だけで、掛けるのはスケジューラだけ。画面・部品・core は自分でタイマーを掛けない。
- `deadlineReached` は時刻の飛び（スリープで何分も遅れた・時計を戻した）をそのまま受ける。鳴ったときの時刻で表示を追いつかせ、そこから次の期限を掛け直す。
- スリープから戻った・時計や時間帯が変わったときは、OS のアダプタがイベントを送り、タイマーを待たずに追いつかせる。

## 何をどこで使ってよいか

| もの | 使ってよい場所 | lint の規則 |
|---|---|---|
| `useEffect`・`useLayoutEffect`・`useInsertionEffect`（`import { useEffect }`・`React.useEffect` とも） | `apps/desktop/src/runtime`・`apps/desktop/src/adapters` | `determinism/no-effect-hook` |
| `setTimeout`・`setInterval`・`setImmediate`・`requestAnimationFrame`・`requestIdleCallback`・`queueMicrotask`、`.runAfterInteractions()`、`Animated.delay`・`AbortSignal.timeout` | `apps/desktop/src/runtime/timers.ts` | `determinism/no-timer` |
| 今の時刻（`Date.now`・引数なしの `new Date()`・`Date()`・`performance.now`・`Temporal.Now`）と、端末の時間帯・ロケールを暗に読むもの（`Intl.DateTimeFormat().resolvedOptions()`、ロケールを省いた・`undefined` にした `Intl.*`、ロケールを省いた `toLocaleString`・`toLocaleDateString`・`toLocaleTimeString`、`Date` の `getHours` などの端末の時間帯での読み書きと `getTimezoneOffset`） | `Packages/core/src/system` | `determinism/no-ambient-time` |
| `Math.random`・`.randomUUID`・`.getRandomValues`・`crypto`・`node:crypto` の読み込み | `Packages/core/src/system` | `determinism/no-ambient-random` |
| `systemClock`・`systemIds`・`systemRandom` の読み込みと参照、`Packages/core/src/system` を指す相対の読み込み・書き出し | `apps/desktop/src/runtime`・`Packages/core/src/system`・`Packages/core/src/index.ts` | `determinism/no-system-source` |
| ネイティブのモジュール（`NativeModules`・`TurboModuleRegistry`。別名・`import * as RN` も追う） | `apps/desktop/src/runtime`・`apps/desktop/src/adapters` | `determinism/no-native-module` |
| `.scrollTo()`・`.scrollToOffset()`・`.scrollToIndex()`・`.scrollToItem()`・`.scrollToEnd()`・`.scrollToLocation()`・`.scrollResponderScrollTo()` | `apps/desktop/src/adapters` | `determinism/no-imperative-scroll` |
| 外からの入力: `useColorScheme`、`AccessibilityInfo.*`・`Appearance.*`・`AppState.*`・`PixelRatio.getFontScale`、外への購読（`.add…Listener()`）、`new NativeEventEmitter()` | `apps/desktop/src/adapters` | `determinism/no-external-input` |
| `eslint-disable … react-hooks/exhaustive-deps`、`determinism/*` を外すコメント、規則を名指ししない `eslint-disable` | どこでも使わない | `determinism/no-disable-directive` |

- `globalThis.`・`window.`・`global.`・`self.` 経由と、文字列の添え字（`Date["now"]`・`React["useEffect"]`）も同じ規則に当たる。
- `clearTimeout`・`new Date(値)`・`getUTCHours` などの UTC の読み書き・`toISOString`・`useMemo`・`useState`・`useSyncExternalStore` は禁止しない。
- lint が見るのは入口（`Date.now` など）だけ。入口を包んだ関数を作ると呼ぶ側は lint に掛からないので、包んだ関数を作らず `Clock`・`IdSource` を受け取る。

## テストの書き方

- **update**: 初期状態とイベントの列を `foldEvents` で畳み、最後の状態と、各段で返った効果の列を確かめる。時刻・ID・時間帯・ロケールはイベントや初期状態の値として書く。
- **時計・ID**: `fixedClock(at)`・`sequentialIds()` を渡す。
- **時間の経過**: `VirtualClock` を `advance(ms)` で進め、偽の `Timers` を鳴らす。実際に待たない（`setTimeout` で待つテストを書かない）。
- **実行器**: 偽の効果の受け手を渡し、効果が 1 回ずつ当たることを確かめる。
- テストのファイル（`Packages/core/test/**`・`*.test.ts(x)`）も同じ規則がかかる。許可した場所は無い。

## lint

- 規則は `eslint.determinism.mjs` のプラグイン `determinism`（依存を足さない自前の規則 9）。`react-hooks/exhaustive-deps` はエラーにしてあり、外すコメントは `determinism/no-disable-directive` が止める。`eslint.config.mjs` が `apps`・`Packages/core` の `*.ts`・`*.tsx` にかけ、許可した場所と例外のリストを外す。設定ファイル（`*.config.js`）は対象外。
- `bun run lint` は ESLint のあとに `eslint.determinism.test.mjs`（`bun test`）を動かす。CI とゲート（`scripts/gate.sh` の lint）は `bun run lint` を呼ぶ。このテストは次を確かめる。
  - 規則ごとに、禁止する書き方がエラーになり、許可した場所と例外のリストでは通り、似た別物（`plan.scrollTop`・`new Date(0)`・`getUTCHours`・同じ名前の自前の関数）は通ること。
  - コメント（`eslint-disable`）を読まずに全体を lint しても、許可した場所と例外のリストの外に違反が無いこと。
  - 例外のリストの各行に、まだ違反があること。

## 例外のリスト

今ある違反は `eslint.determinism.mjs` の `exceptions` に `[ファイル, 規則, 課題]` の行で持つ。新しく書くコードなので、今は行が無い（0 行）。行は足さない。新しいコードは上の置き場に置く。
