// 決定論の規則（eslint.determinism.mjs）のテスト。`bun run lint` の中で動く（docs/DETERMINISM.md）。
//
// 1. 規則ごとに、禁止する書き方がエラーになり、許可した場所と例外のリストでは通り、似た別物は通ること。
// 2. コメント（eslint-disable など）を読まずに lint しても、許可した場所と例外のリストの外に違反が無いこと。
//    名指しの無い eslint-disable は determinism/no-disable-directive の報告そのものも消すので、ここで見つける。
// 3. 例外のリストの各行（ファイル × 規則）に、まだ違反があること（直したのに行が残っていれば落ちる）。
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { ignores } from "./eslint.config.mjs";
import { allowed, determinismConfigs, exceptions, issues, plugin, ruleNames } from "./eslint.determinism.mjs";

const root = import.meta.dir;
const parser = { files: ["**/*.{ts,tsx}"], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } };
const linter = new Linter({ cwd: root });

/** `file`（リポジトリからの相対パス）に `code` を置いたときに出る determinism の規則の名前。 */
function lint(code, file = "apps/desktop/src/screens/Example.tsx", allowInlineConfig = true, list = exceptions) {
  const messages = linter.verify(code, [parser, ...determinismConfigs(list)], { filename: join(root, file), allowInlineConfig });
  const fatal = messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return messages.map((m) => m.ruleId?.replace("determinism/", ""));
}

const cases = {
  "no-effect-hook": {
    bad: [
      `import { useEffect } from "react"; useEffect(() => {}, []);`,
      `import { useLayoutEffect as later } from "react"; later(() => {});`,
      `import React from "react"; React.useEffect(() => {});`,
      `import * as R from "react"; R.useLayoutEffect(() => {});`,
      `import React from "react"; React["useEffect"](() => {});`,
      `export { useEffect } from "react";`,
    ],
    good: [`import { useMemo, useState, useSyncExternalStore } from "react"; useMemo(() => 1, []); useState(0);`],
    allowedFile: "apps/desktop/src/runtime/live.tsx",
  },
  "no-timer": {
    bad: [
      `setTimeout(() => {}, 10);`,
      `const id = setInterval(() => {}, 10);`,
      `requestAnimationFrame(() => {});`,
      `globalThis.setTimeout(() => {}, 0);`,
      `window.requestAnimationFrame(() => {});`,
      `queueMicrotask(() => {});`,
      `requestIdleCallback(() => {});`,
      `InteractionManager.runAfterInteractions(() => {});`,
      `import { Animated } from "react-native"; Animated.sequence([Animated.delay(100)]);`,
      `const signal = AbortSignal.timeout(1000);`,
      `const signal = globalThis.AbortSignal.timeout(1000);`,
    ],
    good: [
      `let t: ReturnType<typeof setTimeout> | undefined; clearTimeout(t);`,
      `const setTimeout = (f: () => void) => f(); setTimeout(() => {});`,
      `scheduler.setTimeout(() => {});`,
      `const d = this.delay(); const t = config.timeout; const s = AbortSignal.any([a]);`,
    ],
    allowedFile: "apps/desktop/src/runtime/timers.ts",
  },
  "no-ambient-time": {
    bad: [
      `const t = Date.now();`,
      `const f = Date.now;`,
      `const d = new Date();`,
      `const s = Date();`,
      `const p = performance.now();`,
      `const t = Date["now"]();`,
      `const t = globalThis.Date.now();`,
      `const d = new globalThis.Date();`,
      `const p = window.performance.now();`,
      `import { Temporal } from "temporal-polyfill"; const t = Temporal.Now.instant();`,
      `const z = Intl.DateTimeFormat().resolvedOptions().timeZone;`,
      `const z = new Intl.DateTimeFormat("ja").resolvedOptions().timeZone;`,
      `const f = new Intl.DateTimeFormat();`,
      `const f = new Intl.DateTimeFormat(undefined, { timeZone: zone });`,
      `const f = Intl.NumberFormat();`,
      `const f = new globalThis.Intl.DateTimeFormat();`,
      `const h = new Date(t).getHours();`,
      `const o = new Date(t).getTimezoneOffset();`,
      `d.setDate(1);`,
      `const s = new Date(t).toLocaleTimeString();`,
      `const s = n.toLocaleString(undefined, { maximumFractionDigits: 1 });`,
    ],
    good: [
      `const d = new Date(0);`,
      `const t = clock.now();`,
      `const Date = { now: () => 0 }; Date.now();`,
      `import { Temporal } from "temporal-polyfill"; const t = Temporal.Instant.fromEpochMilliseconds(0);`,
      `const s = new Intl.DateTimeFormat("ja", { timeZone: zone }).format(0);`,
      `const s = new Intl.DateTimeFormat(locale, { timeZone: zone }).formatToParts(t);`,
      `const h = new Date(t).getUTCHours(); const y = d.getUTCFullYear(); d.setUTCDate(1);`,
      `const s = new Date(t).toLocaleTimeString("en-US", { timeZone: zone }); const iso = d.toISOString();`,
    ],
    allowedFile: "Packages/core/src/system/clock.ts",
  },
  "no-ambient-random": {
    bad: [
      `const r = Math.random();`,
      `const id = crypto.randomUUID();`,
      `const c = globalThis.crypto; if (c?.randomUUID) c.randomUUID();`,
      `crypto.getRandomValues(new Uint8Array(4));`,
      `import { randomUUID } from "node:crypto";`,
      `const r = globalThis.Math.random();`,
      `const r = Math["random"]();`,
    ],
    good: [`const r = random.next(); const id = ids.next();`, `type C = { randomUUID?: () => string };`],
    allowedFile: "Packages/core/src/system/random.ts",
  },
  "no-system-source": {
    bad: [
      `import { systemClock } from "@imagoro/core";`,
      `import { systemIds as ids, systemRandom } from "@imagoro/core";`,
      `import * as core from "@imagoro/core"; const c = core.systemClock;`,
      `import { systemRandom } from "../system/random";`,
      `import type { Clock } from "../../src/system/clock";`,
      `import "./system";`,
      `export * from "./system/clock";`,
      `const m = await import("../system/ids");`,
    ],
    good: [
      `import { fixedClock, sequentialIds } from "@imagoro/core";`,
      `import { systemFont } from "./theme";`,
      `import { x } from "./systemSettings";`,
      `const clock = env.clock;`,
    ],
    allowedFile: "apps/desktop/src/runtime/live.tsx",
  },
  "no-native-module": {
    bad: [
      `import { NativeModules } from "react-native"; NativeModules.ImagoroStatusItem.setItems([]);`,
      `import { NativeModules as N } from "react-native"; N.ImagoroFiles.write("a", "b");`,
      `import * as RN from "react-native"; RN.NativeModules.ImagoroFiles.write("a", "b");`,
      `import { TurboModuleRegistry } from "react-native"; const m = TurboModuleRegistry.getEnforcing("ImagoroFiles");`,
    ],
    good: [
      `import { View, Text } from "react-native";`,
      `dispatch({ type: "personAdded", person });`,
      `const modules = { NativeModules: 1 }; const n = modules.NativeModules;`,
    ],
    allowedFile: "apps/desktop/src/runtime/effects.ts",
  },
  "no-imperative-scroll": {
    bad: [
      `ref.current?.scrollTo({ y: 0 });`,
      `list.current?.scrollToOffset({ offset: 0 });`,
      `list.scrollToIndex({ index: 1 });`,
      `list.scrollToEnd();`,
      `ref.current?.["scrollTo"]({ y: 0 });`,
    ],
    good: [`const top = plan.scrollTop(1, []);`, `const handle = { scrollTo: (y: number) => y };`],
    allowedFile: "apps/desktop/src/adapters/ScrollTarget.tsx",
  },
  "no-external-input": {
    bad: [
      `AccessibilityInfo.addEventListener("reduceMotionChanged", f);`,
      `AppState.addEventListener("change", f);`,
      `const e = new NativeEventEmitter(m);`,
      `const s = Appearance.getColorScheme();`,
      `const off = Appearance.addChangeListener(f);`,
      `const active = AppState.currentState === "active";`,
      `import { PixelRatio } from "react-native"; const s = PixelRatio.getFontScale();`,
      `import { Appearance as A } from "react-native"; const s = A.getColorScheme();`,
      `import * as RN from "react-native"; const s = RN.Appearance.getColorScheme();`,
      `import { useColorScheme as ucs } from "react-native"; const s = ucs();`,
      `import { useColorScheme } from "react-native"; const s = useColorScheme();`,
      `emitter.addListener("clockChanged", f);`,
    ],
    good: [
      `store.subscribe(f);`,
      `import { useWindowDimensions } from "react-native"; const { width } = useWindowDimensions();`,
      `import { PixelRatio } from "react-native"; const r = PixelRatio.get();`,
      `const s = state.colorScheme; const { appearance } = values;`,
      `import * as RN from "react-native"; const v = RN.View;`,
    ],
    allowedFile: "apps/desktop/src/adapters/SystemInputAdapter.ts",
  },
  "no-disable-directive": {
    bad: [
      `// eslint-disable-next-line react-hooks/exhaustive-deps\nconst a = 1;`,
      `/* eslint-disable determinism/no-timer */\nconst a = 1;`,
      `// eslint-disable-next-line\nconst a = 1;`,
      `/* eslint determinism/no-timer: "off" */\nconst a = 1;`,
      `/* eslint "react-hooks/exhaustive-deps": "off" */\nconst a = 1;`,
      `/* eslint 'determinism/no-timer': 0, "no-console": "off" */\nconst a = 1;`,
      `// eslint-disable-next-line @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps -- 理由\nconst a = 1;`,
    ],
    good: [
      `// eslint-disable-next-line @typescript-eslint/no-explicit-any\nconst a: any = 1;`,
      `// eslint の話\nconst a = 1;`,
      `/* eslint "no-console": "off" */\nconst a = 1;`,
    ],
    allowedFile: null,
  },
};

describe("規則", () => {
  test("すべての規則にテストと許可した場所の行がある", () => {
    expect(Object.keys(cases).sort()).toEqual([...ruleNames].sort());
    expect(Object.keys(allowed).sort()).toEqual([...ruleNames].sort());
    expect(Object.keys(plugin.rules).sort()).toEqual([...ruleNames].sort());
  });

  for (const [name, c] of Object.entries(cases)) {
    describe(name, () => {
      test.each(c.bad)("禁止: %s", (code) => {
        expect(lint(code)).toContain(name);
      });
      test.each(c.good)("通る: %s", (code) => {
        expect(lint(code)).not.toContain(name);
      });
      test("テストの中でも禁止", () => {
        expect(lint(c.bad[0], "Packages/core/test/example.test.ts")).toContain(name);
      });
      if (c.allowedFile) {
        test(`許可した場所では通る: ${c.allowedFile}`, () => {
          for (const code of c.bad) expect(lint(code, c.allowedFile)).not.toContain(name);
        });
      }
    });
  }

  test("例外のリストは名指しした規則だけを外す", () => {
    const file = "apps/desktop/src/screens/Example.tsx";
    const list = [[file, "no-timer", "HID-49"]];
    expect(lint(`setTimeout(() => {}, 1);`, file, true, list)).not.toContain("no-timer");
    expect(lint(`const t = Date.now();`, file, true, list)).toContain("no-ambient-time");
    expect(lint(`setTimeout(() => {}, 1);`, "apps/desktop/src/screens/Other.tsx", true, list)).toContain("no-timer");
    expect(lint(`setTimeout(() => {}, 1);`, file)).toContain("no-timer");
  });

  test("タイマーは runtime の中でも timers.ts の外では禁止", () => {
    expect(lint(`setTimeout(() => {}, 1);`, "apps/desktop/src/runtime/live.tsx")).toContain("no-timer");
  });

  test("OS の入力は組み立ての根（runtime）でも禁止し、アダプタでだけ読む", () => {
    expect(lint(cases["no-external-input"].bad[0], "apps/desktop/src/runtime/live.tsx")).toContain("no-external-input");
  });
});

/** lint の対象（package.json の lint と同じ場所）。 */
const scope = ["apps", "Packages/core"];
const strictRules = Object.fromEntries(ruleNames.map((r) => [`determinism/${r}`, "error"]));
const relative = (path) => path.slice(root.length + 1);

describe("コメントで外せない", () => {
  test("名指しの無い eslint-disable でも、コメントを読まなければ違反が出る", () => {
    const code = `/* eslint-disable */\nconst t = Date.now();\nsetTimeout(() => {}, 1); // eslint-disable-line`;
    expect(lint(code)).toEqual([]);
    expect(lint(code, undefined, false).sort()).toEqual(["no-ambient-time", "no-disable-directive", "no-disable-directive", "no-timer"]);
  });

  test("コメントを読まずに lint しても、許可した場所と例外のリストの外に違反が無い", async () => {
    const eslint = new ESLint({ cwd: root, overrideConfigFile: true, allowInlineConfig: false, overrideConfig: [{ ignores }, parser, ...determinismConfigs()] });
    const results = await eslint.lintFiles(scope);
    const problems = results.flatMap((r) => r.messages.map((m) => `${relative(r.filePath)}:${m.line} ${m.ruleId} ${m.message}`));
    expect(problems).toEqual([]);
  });
});

describe("例外のリスト", () => {
  test("行は ファイル × 規則 × 課題 で、重ならない", () => {
    const seen = new Set();
    for (const [file, rule, list] of exceptions) {
      expect(existsSync(join(root, file))).toBe(true);
      expect(ruleNames).toContain(rule);
      const ids = list.split(" ");
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(issues).toContain(id);
      const key = `${file} ${rule}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  test("どの行にもまだ違反がある（直したら行を消す）", async () => {
    // 許可した場所と例外を外さずに、例外のファイルだけを lint する。
    const eslint = new ESLint({
      cwd: root,
      overrideConfigFile: true,
      allowInlineConfig: false,
      overrideConfig: [parser, { files: ["**/*.{ts,tsx}"], plugins: { determinism: plugin }, rules: strictRules }],
    });
    const files = [...new Set(exceptions.map(([file]) => file))];
    const results = files.length === 0 ? [] : await eslint.lintFiles(files);
    const found = new Set();
    for (const r of results) {
      for (const m of r.messages) found.add(`${relative(r.filePath)} ${m.ruleId?.replace("determinism/", "")}`);
    }
    const stale = exceptions.map(([file, rule]) => `${file} ${rule}`).filter((key) => !found.has(key));
    expect(stale).toEqual([]);
  });
});
