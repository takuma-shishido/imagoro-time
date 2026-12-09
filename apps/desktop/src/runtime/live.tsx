/**
 * 組み立ての根（docs/DETERMINISM.md「置き場」）。起動時に OS から読み、本物の時計・ID・タイマーで実行器とスケジューラを 1 つずつ
 * 作って持つ。メニューバーの中身は状態から計算してネイティブに渡す。画面は `useApp(select)`・`useDispatch()` で読む・送る。
 */
import {
  appDeadline,
  chooseLocale,
  DeadlineScheduler,
  initialAppState,
  Runner,
  stampIntent,
  statusItemContent,
  systemClock,
  systemIds,
  updateApp,
  type AppEffect,
  type AppEvent,
  type AppIntent,
  type AppState,
} from "@imagoro/core";
import { createContext, Suspense, use, useContext, useSyncExternalStore, type ReactNode } from "react";
import { effectHandler } from "./effects";
import { native } from "./native";
import { systemTimers } from "./timers";

export type LiveApp = {
  readonly runner: Runner<AppState, AppEvent, AppEffect>;
  readonly dispatch: (intent: AppIntent) => void;
  /** OS のアダプタが時刻を付けて送る口（時計を読むのはここで 1 回）。 */
  readonly systemTimeChanged: (zone: string) => void;
};

/** 起動する。OS から読み、実行器とスケジューラを作り、メニューバーを描き始める。 */
async function startApp(): Promise<LiveApp> {
  const info = await native.launchInfo();
  const { language } = chooseLocale(info.preferredLanguages, info.deviceLocale, info.languageOverride);
  const zones = await native.zones(language);
  const initial = initialAppState({ ...info, now: systemClock.now(), zones });

  const runner: Runner<AppState, AppEvent, AppEffect> = new Runner<AppState, AppEvent, AppEffect>(
    initial,
    updateApp,
    effectHandler((event) => runner.send(event)),
    (effect, error) => [{ type: "effectFailed", effect, message: error instanceof Error ? error.message : String(error) }],
  );

  new DeadlineScheduler(runner, appDeadline, (at): AppEvent => ({ type: "deadlineReached", at }), systemClock, systemTimers).start();

  // メニューバーは中身が変わったときだけ描き直す（秒を出さなければ 1 分に 1 回）。
  let shown = "";
  const showStatusItem = () => {
    const content = statusItemContent(runner.state);
    const key = JSON.stringify(content);
    if (key === shown) return;
    shown = key;
    // 形が合わないのは TS と Swift の食い違い（直すべき誤り）なので、開発中は赤い画面で知らせる。
    native.setStatusItem(content).catch((error: unknown) => console.error("メニューバーを描けない", error));
  };
  runner.subscribe(showStatusItem);
  showStatusItem();

  return {
    runner,
    dispatch: (intent) => runner.send(stampIntent(intent, systemClock, systemIds)),
    systemTimeChanged: (zone) => runner.send({ type: "systemTimeChanged", at: systemClock.now(), zone }),
  };
}

const Context = createContext<LiveApp | null>(null);

/** 起動は 1 回だけ（ポップオーバーの画面を作り直しても同じ実行器を使う）。 */
let started: Promise<LiveApp> | null = null;

/** 起動を待ってから中身を描く。起動に失敗したら投げる（開発中は赤い画面）。 */
export function LiveRoot({ children }: { children: ReactNode }) {
  started ??= startApp();
  return (
    <Suspense fallback={null}>
      <Started promise={started}>{children}</Started>
    </Suspense>
  );
}

function Started({ promise, children }: { promise: Promise<LiveApp>; children: ReactNode }) {
  return <Context.Provider value={use(promise)}>{children}</Context.Provider>;
}

function useLive(): LiveApp {
  const app = useContext(Context);
  if (!app) throw new Error("AppProvider の外で実行器を読んだ");
  return app;
}

/** 状態の一部を読む（選んだ値が変わったときだけ描き直す）。 */
export function useApp<T>(select: (state: AppState) => T): T {
  const { runner } = useLive();
  return useSyncExternalStore(runner.subscribe, () => select(runner.state));
}

/** 画面の操作を送る。 */
export function useDispatch(): (intent: AppIntent) => void {
  return useLive().dispatch;
}

/** OS のアダプタに渡す口。 */
export function useLiveApp(): LiveApp {
  return useLive();
}
