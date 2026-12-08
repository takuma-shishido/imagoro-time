// 決定論の規則（docs/DETERMINISM.md）。eslint.config.mjs が読み込む。dotoday の eslint.determinism.mjs から写し、
// imagoro-time（Mac だけ・reanimated を使わない）に要る規則に絞った。
//
// - 規則は determinism/* の 9。apps・Packages/core の *.ts・*.tsx（テストを含む）にかかる。
// - 許可した場所（allowed）は docs/DETERMINISM.md「置き場」のフォルダ・ファイルと 1 対 1。
// - 今ある違反は例外のリスト（exceptions）に「ファイル × 規則 × 課題」で持つ。直したら、その行を消す。
//   もう違反の無い行は eslint.determinism.test.mjs が見つけて落ちる（`bun run lint` の中で動く）。
// - `bun run lint:exceptions` で例外のリストを課題ごとに表示する。

const DOC = "docs/DETERMINISM.md";

// ---- 許可した場所 ------------------------------------------------------------------------------

/** 規則ごとに、その規則を外すフォルダ。docs/DETERMINISM.md「置き場」の表と同じ。 */
export const allowed = {
  "no-effect-hook": ["apps/desktop/src/runtime/**", "apps/desktop/src/adapters/**"],
  "no-timer": ["apps/desktop/src/runtime/timers.ts"],
  "no-ambient-time": ["Packages/core/src/system/**"],
  "no-ambient-random": ["Packages/core/src/system/**"],
  "no-system-source": ["Packages/core/src/system/**", "Packages/core/src/index.ts", "apps/desktop/src/runtime/**"],
  "no-native-module": ["apps/desktop/src/runtime/**", "apps/desktop/src/adapters/**"],
  "no-imperative-scroll": ["apps/desktop/src/adapters/**"],
  "no-external-input": ["apps/desktop/src/adapters/**"],
  "no-disable-directive": [],
};

/** 例外の行に書いてよい課題。 */
export const issues = [];

// ---- 例外のリスト（今ある違反） ----------------------------------------------------------------

/**
 * [ファイル, 規則, 課題]。課題は空白で区切って複数書ける。
 * 直したら行を消す。新しい行は足さない（新しいコードは許可した場所に置く）。
 */
export const exceptions = [];

// ---- 規則 ----------------------------------------------------------------------------------------

const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);
const TIMERS = new Set(["setTimeout", "setInterval", "setImmediate", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask"]);
const TIMER_METHODS = new Set(["runAfterInteractions"]);
/** オブジェクトの時間で待つメンバー（`Animated.delay`・`AbortSignal.timeout`）。参照するだけで当たる。 */
const TIMER_MEMBERS = { Animated: ["delay"], AbortSignal: ["timeout"] };
const GLOBAL_OBJECTS = new Set(["globalThis", "window", "global", "self"]);
/** 端末の時間帯で読み書きする Date のメンバー（UTC の版は通す）。 */
const DATE_LOCAL_MEMBERS = new Set(
  ["FullYear", "Month", "Date", "Day", "Hours", "Minutes", "Seconds", "Milliseconds"].flatMap((p) => [`get${p}`, `set${p}`]).concat("getTimezoneOffset"),
);
/** 引数を省くと端末のロケールと時間帯で書く `toLocale…String`。 */
const LOCALE_STRING_METHODS = new Set(["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]);
const RANDOM_MEMBERS = new Set(["randomUUID", "getRandomValues"]);
const RANDOM_MODULES = new Set(["crypto", "node:crypto"]);
/** 本物の時計・ID・乱数（Packages/core/src/system）。 */
const SYSTEM_SOURCES = new Set(["systemClock", "systemIds", "systemRandom"]);
/** Packages/core/src/system を指す相対の import（`./system/clock`・`../system`）。 */
const SYSTEM_PATH = /^\.{1,2}\/(?:.*\/)?system(?:\/|$)/;
/** ネイティブのモジュールの入口（react-native）。 */
const NATIVE_ENTRIES = new Set(["NativeModules", "TurboModuleRegistry"]);
const SCROLL_METHODS = new Set([
  "scrollTo",
  "scrollToOffset",
  "scrollToIndex",
  "scrollToItem",
  "scrollToEnd",
  "scrollToLocation",
  "scrollResponderScrollTo",
]);
const LISTENER = /^add\w*Listener$/;
/** OS の値を読むフック。描画時に読むレイアウトの値（useWindowDimensions）は含めない。 */
const OS_HOOKS = new Set(["useColorScheme"]);
const OS_MODULES = new Set(["AccessibilityInfo", "Appearance", "AppState"]);
/** OS の値を読むオブジェクトのメンバー（参照するだけで当たる）。 */
const OS_MEMBERS = { PixelRatio: ["getFontScale"] };
/** 別名の読み込みを追う名前（`import { Appearance as A }`）。 */
const OS_IMPORTS = new Set([...OS_HOOKS, ...OS_MODULES, ...Object.keys(OS_MEMBERS), ...NATIVE_ENTRIES]);

const nameOf = (node) => (node?.type === "Identifier" ? node.name : node?.type === "Literal" ? String(node.value) : null);
/** `a.b` と `a["b"]` の b。 */
const memberName = (node) =>
  node?.type === "MemberExpression" && (!node.computed || node.property.type === "Literal") ? nameOf(node.property) : null;

/**
 * 大域の名前（同じ名前をファイルの中で宣言していないもの）への参照を集める。`globalThis.Date` のように大域のオブジェクト経由の
 * 参照も、その MemberExpression を名前の参照として返す。型の位置（typeof）は除く。
 */
function globalReferences(sourceCode, program, names) {
  const scope = sourceCode.getScope(program);
  const refs = [...scope.through];
  for (const v of scope.variables) if (v.defs.length === 0) refs.push(...v.references);
  const out = [];
  for (const { identifier: id } of refs) {
    if (id.parent?.type === "TSTypeQuery") continue;
    if (names.has(id.name)) out.push({ node: id, name: id.name });
    else if (GLOBAL_OBJECTS.has(id.name) && id.parent?.object === id) {
      const name = memberName(id.parent);
      if (names.has(name)) out.push({ node: id.parent, name, via: id.name });
    }
  }
  return out;
}

const isObjectOf = (node) => node.parent?.type === "MemberExpression" && node.parent.object === node;
const isCalleeOf = (node, type) => node.parent?.type === type && node.parent.callee === node;
/** 引数を省いたか、最初の引数が `undefined`（ロケールを端末に任せる）。 */
const omitsLocale = (args) => args.length === 0 || (args[0].type === "Identifier" && args[0].name === "undefined");

/**
 * `import * as RN from "react-native"` と別名の読み込みを追い、読み込んだ名前に戻す（`RN.NativeModules`・`A` → `Appearance`）。
 * 返すオブジェクトの `visitImport` を ImportDeclaration に、`canonical(node)` を名前の判定に使う。
 */
function reactNativeImports() {
  const aliases = new Map();
  const namespaces = new Set();
  return {
    visitImport(node) {
      for (const s of node.specifiers) {
        if (s.type === "ImportNamespaceSpecifier" || s.type === "ImportDefaultSpecifier") {
          if (node.source.value === "react-native") namespaces.add(s.local.name);
          continue;
        }
        const imported = nameOf(s.imported);
        if (OS_IMPORTS.has(imported) && imported !== s.local.name) aliases.set(s.local.name, imported);
      }
    },
    canonical(node) {
      if (node?.type === "Identifier") return aliases.get(node.name) ?? node.name;
      if (node?.type === "MemberExpression" && node.object.type === "Identifier" && namespaces.has(node.object.name)) return memberName(node);
      return null;
    },
  };
}

const rule = (description, message, create) => ({
  meta: { type: "problem", docs: { description, url: DOC }, messages: { forbidden: `${message}（${DOC}）` }, schema: [] },
  create,
});

const rules = {
  "no-effect-hook": rule(
    "useEffect・useLayoutEffect・useInsertionEffect は実行器・アダプタの中だけで使う",
    "{{name}} は実行器（apps/desktop/src/runtime）とアダプタ（apps/desktop/src/adapters）の中だけで使う",
    (context) => {
      const locals = new Set();
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      const fromModule = (node) => {
        if (node.source?.value !== "react") return;
        for (const s of node.specifiers ?? []) {
          if (s.type === "ImportNamespaceSpecifier" || s.type === "ImportDefaultSpecifier") continue;
          const imported = nameOf(s.imported ?? s.local);
          if (EFFECT_HOOKS.has(imported)) {
            if (s.local) locals.add(s.local.name);
            report(s, imported);
          }
        }
      };
      return {
        ImportDeclaration: fromModule,
        ExportNamedDeclaration: fromModule,
        CallExpression(node) {
          if (node.callee.type === "Identifier" && locals.has(node.callee.name)) report(node.callee, node.callee.name);
        },
        MemberExpression(node) {
          const name = memberName(node);
          if (EFFECT_HOOKS.has(name)) report(node, name);
        },
      };
    },
  ),

  "no-timer": rule(
    "タイマー・時間で待つもの（setTimeout・queueMicrotask・runAfterInteractions・Animated.delay・AbortSignal.timeout など）は本物のタイマー（apps/desktop/src/runtime/timers.ts）の中だけで使う",
    "{{name}} は本物のタイマー（apps/desktop/src/runtime/timers.ts）の中だけで使う。時間の経過は期限を状態に持ち、スケジューラが送るイベントで受け取る",
    (context) => {
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      return {
        "Program:exit"(program) {
          for (const r of globalReferences(context.sourceCode, program, TIMERS)) report(r.node, r.via ? `${r.via}.${r.name}` : r.name);
        },
        CallExpression(node) {
          const name = memberName(node.callee);
          if (TIMER_METHODS.has(name)) report(node.callee, `.${name}()`);
        },
        MemberExpression(node) {
          // `Animated.delay`・`AbortSignal.timeout`・`globalThis.AbortSignal.timeout`
          const owner = node.object.type === "MemberExpression" && GLOBAL_OBJECTS.has(nameOf(node.object.object)) ? memberName(node.object) : nameOf(node.object);
          const name = memberName(node);
          if (Object.hasOwn(TIMER_MEMBERS, owner) && TIMER_MEMBERS[owner].includes(name)) report(node, `${owner}.${name}`);
        },
      };
    },
  ),

  "no-ambient-time": rule(
    "今の時刻と、端末の時間帯・ロケールを暗に読むもの（Date.now・new Date()・performance.now・Temporal.Now・引数を省いた Intl の書式・toLocale…String()・Date の getHours などの端末の時間帯での読み書き）は Packages/core/src/system の中だけで使う",
    "{{name}} は Packages/core/src/system の中だけで使う。時刻は Clock で、時間帯とロケールは値で受け取る",
    (context) => {
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      return {
        "Program:exit"(program) {
          for (const { node, name } of globalReferences(context.sourceCode, program, new Set(["Date", "performance", "Intl"]))) {
            if (name === "Intl") {
              // `new Intl.DateTimeFormat()`・`Intl.NumberFormat(undefined, …)`: 端末のロケール（DateTimeFormat は時間帯も）で書く。
              const made = isObjectOf(node) ? node.parent : null;
              const call = made && (isCalleeOf(made, "NewExpression") || isCalleeOf(made, "CallExpression")) ? made.parent : null;
              if (call && omitsLocale(call.arguments)) report(call, `Intl.${memberName(made)}() のロケールの省略`);
            } else if (isObjectOf(node) && memberName(node.parent) === "now") report(node.parent, `${name}.now`);
            else if (name === "Date" && isCalleeOf(node, "NewExpression") && node.parent.arguments.length === 0) report(node.parent, "new Date()");
            else if (name === "Date" && isCalleeOf(node, "CallExpression")) report(node.parent, "Date()");
          }
        },
        MemberExpression(node) {
          const object = node.object.type === "MemberExpression" ? memberName(node.object) : nameOf(node.object);
          if (object === "Temporal" && memberName(node) === "Now") report(node, "Temporal.Now");
        },
        CallExpression(node) {
          const name = memberName(node.callee);
          if (name === "resolvedOptions") {
            const made = node.callee.object;
            if ((made.type === "CallExpression" || made.type === "NewExpression") && memberName(made.callee) === "DateTimeFormat") {
              report(node, "Intl.DateTimeFormat().resolvedOptions()");
            }
          } else if (DATE_LOCAL_MEMBERS.has(name)) report(node.callee, `.${name}()（端末の時間帯）`);
          else if (LOCALE_STRING_METHODS.has(name) && omitsLocale(node.arguments)) report(node.callee, `.${name}() のロケールの省略`);
        },
      };
    },
  ),

  "no-ambient-random": rule(
    "Math.random・randomUUID・getRandomValues・crypto のモジュールは Packages/core/src/system の中だけで使う",
    "{{name}} は Packages/core/src/system の中だけで使う。乱数と ID は注入して受け取る",
    (context) => ({
      ImportDeclaration(node) {
        if (RANDOM_MODULES.has(node.source.value)) context.report({ node, messageId: "forbidden", data: { name: `${node.source.value} の読み込み` } });
      },
      MemberExpression(node) {
        const name = memberName(node);
        if (RANDOM_MEMBERS.has(name)) context.report({ node, messageId: "forbidden", data: { name } });
      },
      "Program:exit"(program) {
        for (const { node } of globalReferences(context.sourceCode, program, new Set(["Math"]))) {
          if (isObjectOf(node) && memberName(node.parent) === "random") {
            context.report({ node: node.parent, messageId: "forbidden", data: { name: "Math.random" } });
          }
        }
      },
    }),
  ),

  "no-system-source": rule(
    "本物の時計・ID・乱数（systemClock・systemIds・systemRandom、Packages/core/src/system）は組み立ての根の中だけで使う",
    "{{name}} は組み立ての根（apps/desktop/src/runtime）の中だけで使う。ほかは Clock・IdSource・Random を受け取る",
    (context) => {
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      return {
        ImportDeclaration(node) {
          if (SYSTEM_PATH.test(node.source.value)) report(node, `${node.source.value} の読み込み`);
          for (const s of node.specifiers) if (SYSTEM_SOURCES.has(nameOf(s.imported))) report(s, nameOf(s.imported));
        },
        ExportNamedDeclaration(node) {
          if (node.source && SYSTEM_PATH.test(node.source.value)) report(node, `${node.source.value} の書き出し`);
        },
        ExportAllDeclaration(node) {
          if (SYSTEM_PATH.test(node.source.value)) report(node, `${node.source.value} の書き出し`);
        },
        ImportExpression(node) {
          if (node.source.type === "Literal" && SYSTEM_PATH.test(String(node.source.value))) report(node, `${node.source.value} の読み込み`);
        },
        MemberExpression(node) {
          const name = memberName(node);
          if (SYSTEM_SOURCES.has(name)) report(node, name);
        },
      };
    },
  ),

  "no-native-module": rule(
    "ネイティブのモジュール（NativeModules・TurboModuleRegistry）は実行器・アダプタの中だけで使う",
    "{{name}} は実行器（apps/desktop/src/runtime）と OS のアダプタ（apps/desktop/src/adapters）の中だけで使う。OS への書き込みは update から効果で頼み、OS からの値はイベントで受け取る",
    (context) => {
      const imports = reactNativeImports();
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      return {
        ImportDeclaration(node) {
          imports.visitImport(node);
          if (node.source.value !== "react-native") return;
          for (const s of node.specifiers) if (NATIVE_ENTRIES.has(nameOf(s.imported))) report(s, nameOf(s.imported));
        },
        MemberExpression(node) {
          const object = imports.canonical(node.object);
          if (NATIVE_ENTRIES.has(object)) report(node, `${object}.${memberName(node) ?? "…"}`);
        },
      };
    },
  ),

  "no-imperative-scroll": rule(
    "scrollTo などの命令的なスクロールは UI のアダプタの中だけで使う",
    "{{name}} は アダプタ（apps/desktop/src/adapters）の中だけで使う。画面は状態から導いた目標を渡す",
    (context) => ({
      CallExpression(node) {
        const name = memberName(node.callee);
        if (SCROLL_METHODS.has(name)) context.report({ node: node.callee, messageId: "forbidden", data: { name: `.${name}()` } });
      },
    }),
  ),

  "no-external-input": rule(
    "外からの入力（useColorScheme・AccessibilityInfo・Appearance・AppState・PixelRatio.getFontScale・add…Listener での購読・NativeEventEmitter。別名・名前空間の読み込みも追う）は OS のアダプタの中だけで使う",
    "{{name}} は OS のアダプタ（apps/desktop/src/adapters）の中だけで使う。OS や外のオブジェクトからの入力はイベントにして送る",
    (context) => {
      const imports = reactNativeImports();
      const report = (node, name) => context.report({ node, messageId: "forbidden", data: { name } });
      return {
        ImportDeclaration: imports.visitImport,
        CallExpression(node) {
          const member = memberName(node.callee);
          if (member && LISTENER.test(member)) report(node.callee, `.${member}()`);
          const name = imports.canonical(node.callee) ?? member;
          if (OS_HOOKS.has(name)) report(node.callee, name);
        },
        MemberExpression(node) {
          const object = imports.canonical(node.object);
          const name = memberName(node);
          if (OS_MODULES.has(object)) report(node, `${object}.${name ?? "…"}`);
          else if (Object.hasOwn(OS_MEMBERS, object) && OS_MEMBERS[object].includes(name)) report(node, `${object}.${name}`);
        },
        NewExpression(node) {
          if (nameOf(node.callee) === "NativeEventEmitter") report(node, "new NativeEventEmitter()");
        },
      };
    },
  ),

  "no-disable-directive": rule(
    "react-hooks/exhaustive-deps と determinism/* をコメントで外さない・規則を名指ししない eslint-disable を書かない",
    "{{name}} をコメントで書かない。依存は状態と効果で表す",
    (context) => ({
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const text = comment.value.trim().split(/\s--\s/)[0].trim();
          const m = /^(eslint-disable(?:-next-line|-line)?|eslint-enable|eslint)(?:\s+([\s\S]*))?$/.exec(text);
          if (!m || m[1] === "eslint-enable") continue;
          const report = (name) => context.report({ loc: comment.loc, messageId: "forbidden", data: { name } });
          const body = m[2] ?? "";
          if (m[1] !== "eslint" && body.trim() === "") report(`規則を名指ししない ${m[1]}`);
          // eslint-disable は「a, b」、eslint は「"a": "off", b: 0」。引用符を外して規則の名前だけを見る。
          const ids = m[1] === "eslint" ? [...body.matchAll(/["']?([@\w/-]+)["']?\s*:/g)].map((x) => x[1]) : body.split(/[,\s]+/).filter(Boolean);
          for (const id of ids) {
            if (id === "react-hooks/exhaustive-deps" || id.startsWith("determinism/")) report(`${m[1]} ${id}`);
          }
        }
      },
    }),
  ),
};

export const ruleNames = Object.keys(rules);
export const plugin = { meta: { name: "determinism" }, rules };

// ---- 設定 ----------------------------------------------------------------------------------------

/** 決定論の規則を、許可した場所と例外のリスト（`list`。既定は `exceptions`）を外してかける設定。 */
export function determinismConfigs(list = exceptions) {
  const configs = [
    {
      files: ["**/*.{ts,tsx}"],
      plugins: { determinism: plugin },
      rules: Object.fromEntries(ruleNames.map((r) => [`determinism/${r}`, "error"])),
    },
  ];
  for (const [r, globs] of Object.entries(allowed)) {
    if (globs.length > 0) configs.push({ files: globs, rules: { [`determinism/${r}`]: "off" } });
  }
  const byFile = new Map();
  for (const [file, r] of list) byFile.set(file, { ...byFile.get(file), [`determinism/${r}`]: "off" });
  for (const [file, offRules] of byFile) configs.push({ files: [file], rules: offRules });
  return configs;
}

// `bun eslint.determinism.mjs`: 例外のリストを課題ごとに表示する。
if (import.meta.main) {
  const byIssue = new Map();
  for (const [file, r, list] of exceptions) {
    for (const issue of list.split(/\s+/)) byIssue.set(issue, [...(byIssue.get(issue) ?? []), `${r}\t${file}`]);
  }
  for (const issue of [...byIssue.keys()].sort()) {
    console.log(`${issue}（${byIssue.get(issue).length} 行）`);
    for (const row of byIssue.get(issue)) console.log(`  ${row}`);
  }
  console.log(`計 ${exceptions.length} 行（ファイル × 規則）`);
}
