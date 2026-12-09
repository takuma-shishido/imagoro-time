// アプリの状態・イベント・update・効果（docs/DETERMINISM.md）。画面とメニューバーは状態から描き、操作と OS からの入力は
// イベントで受け取る。保存・アイコンの書き出し・ログイン時に起動などの副作用は効果で返し、実行器（apps/desktop/src/runtime）が動かす。
import type { Clock, Instant } from "./foundation/clock";
import type { IdSource, UUID } from "./foundation/id";
import { step, type Step } from "./foundation/step";
import { chooseLocale, text, type Language, type TextKey } from "./l10n";
import { isTimeZone, parsePeople, PeopleFileError, serializePeople, type DisplayOptions, type Person } from "./people";
import { nextDisplayChange } from "./time";
import { exactZone, filterZones, type ZoneInfo } from "./zones";

/** ログイン時に起動の状態（SMAppService.mainApp.status。未登録の `.notFound` は `disabled`）。 */
export type LoginItemStatus = "enabled" | "disabled" | "requiresApproval";

/** 起動時に OS から読むもの（組み立ての根が読んで渡す）。 */
export type LaunchInfo = {
  readonly now: Instant;
  /** 自分の時間帯（TimeZone.current）。 */
  readonly zone: string;
  /** 端末の優先言語（Locale.preferredLanguages）。 */
  readonly preferredLanguages: readonly string[];
  /** 日付・曜日の書式のロケール（Locale.current、BCP 47）。 */
  readonly deviceLocale: string;
  /** 環境変数 IMAGORO_LANG。 */
  readonly languageOverride: string | null;
  readonly zones: readonly ZoneInfo[];
  /** people.json の中身。ファイルが無ければ null。 */
  readonly peopleJson: string | null;
  readonly display: DisplayOptions;
  readonly loginItem: LoginItemStatus;
  /** アイコンの画像を置くフォルダの絶対パス。 */
  readonly iconsDir: string;
};

/** アイコンをどうするか（編集中）。 */
export type IconChoice = { readonly kind: "keep" } | { readonly kind: "clear" } | { readonly kind: "picked"; readonly path: string };

/** 追加・編集のページの下書き。 */
export type Draft = {
  /** 編集する人。新しく追加するなら null。 */
  readonly personId: UUID | null;
  /** 編集を始めたときの名前（見出し）。 */
  readonly originalName: string;
  readonly name: string;
  readonly emoji: string;
  /** 保存済みのアイコン。 */
  readonly iconFile: string | null;
  readonly icon: IconChoice;
  /** タイムゾーン欄の文字。 */
  readonly query: string;
  /** 確定した時間帯（候補から選んだ・名前が完全に同じ）。 */
  readonly selected: string | null;
  /** 候補の中で選んでいる行（↑↓）。 */
  readonly highlighted: number;
  readonly invalid: boolean;
};

export type Screen = { readonly kind: "list" } | { readonly kind: "edit"; readonly draft: Draft };

/** 画面の上に出す知らせ。 */
export type Notice = { readonly key: TextKey; readonly detail: string | null };

export type AppState = {
  readonly now: Instant;
  readonly zone: string;
  readonly language: Language;
  readonly locale: string;
  readonly languageOverride: string | null;
  readonly zones: readonly ZoneInfo[];
  readonly people: readonly Person[];
  /** people.json を読めたか。読めなければ人を変える操作を受け付けず、ファイルを上書きしない。 */
  readonly peopleReadable: boolean;
  readonly display: DisplayOptions;
  readonly loginItem: LoginItemStatus;
  readonly iconsDir: string;
  readonly screen: Screen;
  readonly notice: Notice | null;
};

export type AppEffect =
  | { readonly type: "savePeople"; readonly json: string }
  | { readonly type: "saveDisplay"; readonly key: keyof DisplayOptions; readonly value: boolean }
  /** 画像 `source` を 128px の PNG にして `icons/<file>` に書く。 */
  | { readonly type: "importIcon"; readonly personId: UUID; readonly source: string; readonly file: string }
  | { readonly type: "removeIcon"; readonly file: string }
  /** 画像を選ぶパネルを開く。選んだら `iconPicked`。 */
  | { readonly type: "chooseIcon"; readonly message: string }
  | { readonly type: "setLoginItem"; readonly enabled: boolean }
  /** Finder で people.json を選んで開く。 */
  | { readonly type: "revealPeopleFile" }
  | { readonly type: "quit" };

export type AppEvent =
  /** 次に表示が変わる時刻が来た。 */
  | { readonly type: "deadlineReached"; readonly at: Instant }
  /** 時計・時間帯が変わった、スリープから戻った。 */
  | { readonly type: "systemTimeChanged"; readonly at: Instant; readonly zone: string }
  | { readonly type: "localeChanged"; readonly preferredLanguages: readonly string[]; readonly deviceLocale: string; readonly zones: readonly ZoneInfo[] }
  | { readonly type: "displayToggled"; readonly key: keyof DisplayOptions }
  | { readonly type: "personMoved"; readonly id: UUID; readonly by: -1 | 1 }
  | { readonly type: "addRequested" }
  | { readonly type: "editRequested"; readonly id: UUID }
  | { readonly type: "draftNameChanged"; readonly value: string }
  | { readonly type: "draftEmojiChanged"; readonly value: string }
  | { readonly type: "zoneQueryChanged"; readonly query: string }
  | { readonly type: "zoneHighlightMoved"; readonly by: -1 | 1 }
  | { readonly type: "zonePicked"; readonly index: number }
  /** タイムゾーン欄で Enter。未確定なら選んでいる候補を確定し、確定済みなら保存する。 */
  | { readonly type: "zoneEntered"; readonly id: UUID; readonly at: Instant }
  | { readonly type: "chooseIconRequested" }
  | { readonly type: "iconPicked"; readonly path: string }
  | { readonly type: "iconCleared" }
  | { readonly type: "draftCancelled" }
  /** 保存。新しい人の ID と、アイコンのファイル名に使う時刻を運ぶ。 */
  | { readonly type: "draftSubmitted"; readonly id: UUID; readonly at: Instant }
  | { readonly type: "removeRequested"; readonly id: UUID }
  | { readonly type: "loginItemToggled" }
  | { readonly type: "loginItemChanged"; readonly status: LoginItemStatus }
  | { readonly type: "openConfigRequested" }
  | { readonly type: "quitRequested" }
  | { readonly type: "noticeDismissed" }
  /** 効果が失敗した。 */
  | { readonly type: "effectFailed"; readonly effect: AppEffect; readonly message: string };

/** 画面から送るもの（OS・効果の結果から来るイベントは除く）。新しい ID と時刻が要るものは、実行器が `stampIntent` で付ける。 */
export type AppIntent =
  | Exclude<
      AppEvent,
      {
        readonly type: "draftSubmitted" | "zoneEntered" | "deadlineReached" | "systemTimeChanged" | "localeChanged" | "loginItemChanged" | "effectFailed";
      }
    >
  | { readonly type: "draftSubmitted" }
  | { readonly type: "zoneEntered" };

/** 画面からの操作をイベントにする。1 つの操作で時計を読むのは 1 回。 */
export function stampIntent(intent: AppIntent, clock: Clock, ids: IdSource): AppEvent {
  switch (intent.type) {
    case "draftSubmitted":
    case "zoneEntered":
      return { type: intent.type, id: ids.next(), at: clock.now() };
    default:
      return intent;
  }
}

export function initialAppState(info: LaunchInfo): AppState {
  const { language, locale } = chooseLocale(info.preferredLanguages, info.deviceLocale, info.languageOverride);
  let people: readonly Person[] = [];
  let notice: Notice | null = null;
  let peopleReadable = true;
  if (info.peopleJson !== null) {
    try {
      people = parsePeople(info.peopleJson);
    } catch (e) {
      if (!(e instanceof PeopleFileError)) throw e;
      peopleReadable = false;
      notice = { key: "loadFailed", detail: e.message };
    }
  }
  return {
    now: info.now,
    zone: info.zone,
    language,
    locale,
    languageOverride: info.languageOverride,
    zones: info.zones,
    people,
    peopleReadable,
    display: info.display,
    loginItem: info.loginItem,
    iconsDir: info.iconsDir,
    screen: { kind: "list" },
    notice,
  };
}

/** 次に `deadlineReached` を送る時刻。 */
export function appDeadline(state: AppState): Instant {
  return nextDisplayChange(state.now, state.display.showSeconds);
}

/** 下書きのタイムゾーンの候補。 */
export function draftCandidates(state: AppState, draft: Draft): readonly ZoneInfo[] {
  return filterZones(draft.query, state.zones);
}

const savePeople = (people: readonly Person[]): AppEffect => ({ type: "savePeople", json: serializePeople(people) });

const withScreen = (state: AppState, screen: Screen): AppState => ({ ...state, screen });

/** 下書きのタイムゾーン欄を `query` にする。名前が完全に同じなら確定し、確定していた時間帯と違えば外す。 */
function setQuery(state: AppState, draft: Draft, query: string): Draft {
  const exact = exactZone(query, state.zones);
  const norm = (s: string): string => s.trim().toLowerCase().replace(/_/g, " ");
  const selected = exact ? exact.id : draft.selected !== null && norm(draft.selected) === norm(query) ? draft.selected : null;
  const next = { ...draft, query, selected };
  const index = selected === null ? -1 : draftCandidates(state, next).findIndex((z) => z.id === selected);
  return { ...next, highlighted: Math.max(0, index) };
}

function newDraft(state: AppState, person: Person | null): Draft {
  const blank: Draft = {
    personId: person?.id ?? null,
    originalName: person?.name ?? "",
    name: person?.name ?? "",
    emoji: person?.emoji ?? "",
    iconFile: person?.iconFile ?? null,
    icon: { kind: "keep" },
    query: "",
    selected: null,
    highlighted: 0,
    invalid: false,
  };
  return person ? setQuery(state, { ...blank, selected: person.timeZoneID }, person.timeZoneID) : blank;
}

/** 候補の `index` 行を確定する（タイムゾーン欄もその名前にする）。 */
function pick(state: AppState, draft: Draft, index: number): Draft {
  const zone = draftCandidates(state, draft)[index];
  return zone ? setQuery(state, { ...draft, selected: zone.id }, zone.id) : draft;
}

/** 下書きを保存する。名前が空・時間帯が無いなら `invalid` にして留まる。 */
function submit(state: AppState, draft: Draft, newId: UUID, at: Instant): Step<AppState, AppEffect> {
  const name = draft.name.trim();
  // 未確定でも候補があれば先頭を使う（「tokyo」+ Enter で通る）。
  const zone = draft.selected ?? draftCandidates(state, draft)[0]?.id ?? "";
  if (name === "" || !isTimeZone(zone)) return step(withScreen(state, { kind: "edit", draft: { ...draft, invalid: true } }));

  const id = draft.personId ?? newId;
  const effects: AppEffect[] = [];
  let iconFile = draft.iconFile;
  if (draft.icon.kind === "clear" && draft.iconFile !== null) {
    effects.push({ type: "removeIcon", file: draft.iconFile });
    iconFile = null;
  } else if (draft.icon.kind === "picked") {
    // 前と違う名前にする（画像の表示が古いものを使い回さない）。
    iconFile = `${id}-${at}.png`;
    effects.push({ type: "importIcon", personId: id, source: draft.icon.path, file: iconFile });
    if (draft.iconFile !== null) effects.push({ type: "removeIcon", file: draft.iconFile });
  }
  const person: Person = { id, name, timeZoneID: zone, emoji: draft.emoji, iconFile };
  const people = draft.personId === null ? [...state.people, person] : state.people.map((p) => (p.id === id ? person : p));
  effects.push(savePeople(people));
  return step({ ...state, people, screen: { kind: "list" } }, effects);
}

const failureKey: { readonly [T in AppEffect["type"]]: TextKey } = {
  savePeople: "saveFailed",
  saveDisplay: "saveFailed",
  importIcon: "iconFailed",
  removeIcon: "saveFailed",
  chooseIcon: "iconFailed",
  setLoginItem: "loginItemFailed",
  revealPeopleFile: "saveFailed",
  quit: "saveFailed",
};

/** 人を変えるイベント（people.json を読めないときは受け付けない）。 */
const peopleEvents = new Set<AppEvent["type"]>(["personMoved", "addRequested", "editRequested", "draftSubmitted", "zoneEntered", "removeRequested"]);

export function updateApp(state: AppState, event: AppEvent): Step<AppState, AppEffect> {
  if (!state.peopleReadable && peopleEvents.has(event.type)) return step(state);
  const draft = state.screen.kind === "edit" ? state.screen.draft : null;
  const edit = (d: Draft): Step<AppState, AppEffect> => step(withScreen(state, { kind: "edit", draft: d }));

  switch (event.type) {
    case "deadlineReached":
      return step({ ...state, now: event.at });
    case "systemTimeChanged":
      return step({ ...state, now: event.at, zone: event.zone });
    case "localeChanged": {
      const { language, locale } = chooseLocale(event.preferredLanguages, event.deviceLocale, state.languageOverride);
      return step({ ...state, language, locale, zones: event.zones });
    }
    case "displayToggled": {
      const value = !state.display[event.key];
      return step({ ...state, display: { ...state.display, [event.key]: value } }, [{ type: "saveDisplay", key: event.key, value }]);
    }
    case "personMoved": {
      const i = state.people.findIndex((p) => p.id === event.id);
      const j = i + event.by;
      if (i < 0 || j < 0 || j >= state.people.length) return step(state);
      const people = [...state.people];
      [people[i], people[j]] = [people[j]!, people[i]!];
      return step({ ...state, people }, [savePeople(people)]);
    }
    case "addRequested":
      return edit(newDraft(state, null));
    case "editRequested": {
      const person = state.people.find((p) => p.id === event.id);
      return person ? edit(newDraft(state, person)) : step(state);
    }
    case "removeRequested": {
      const person = state.people.find((p) => p.id === event.id);
      if (!person) return step(state);
      const people = state.people.filter((p) => p.id !== event.id);
      const effects: AppEffect[] = person.iconFile === null ? [] : [{ type: "removeIcon", file: person.iconFile }];
      return step({ ...state, people, screen: { kind: "list" } }, [...effects, savePeople(people)]);
    }
    case "loginItemToggled":
      return step(state, [{ type: "setLoginItem", enabled: state.loginItem !== "enabled" }]);
    case "loginItemChanged":
      return step({ ...state, loginItem: event.status, notice: event.status === "requiresApproval" ? { key: "loginItemApproval", detail: null } : state.notice });
    case "openConfigRequested":
      return step(state, [{ type: "revealPeopleFile" }]);
    case "quitRequested":
      return step(state, [{ type: "quit" }]);
    case "noticeDismissed":
      // 読めない people.json の知らせは消さない（直すまで人を変えられないことを示し続ける）。
      return step({ ...state, notice: state.peopleReadable ? null : state.notice });
    case "effectFailed": {
      let next: AppState = { ...state, notice: { key: failureKey[event.effect.type], detail: event.message } };
      const effects: AppEffect[] = [];
      // 書けなかったアイコンは外して保存し直す（無いファイルを指さない）。
      const failed = event.effect;
      if (failed.type === "importIcon") {
        const people = next.people.map((p) => (p.id === failed.personId && p.iconFile === failed.file ? { ...p, iconFile: null } : p));
        next = { ...next, people };
        effects.push(savePeople(people));
      }
      return step(next, effects);
    }
    case "iconPicked":
      return draft ? edit({ ...draft, icon: { kind: "picked", path: event.path } }) : step(state);
  }

  // ここから下は追加・編集のページの中の操作。
  if (!draft) return step(state);
  switch (event.type) {
    case "draftNameChanged":
      return edit({ ...draft, name: event.value, invalid: false });
    case "draftEmojiChanged":
      return edit({ ...draft, emoji: event.value, invalid: false });
    case "zoneQueryChanged":
      return edit({ ...setQuery(state, draft, event.query), invalid: false });
    case "zoneHighlightMoved": {
      const candidates = draftCandidates(state, draft);
      if (candidates.length === 0) return step(state);
      const highlighted = Math.min(Math.max(draft.highlighted + event.by, 0), candidates.length - 1);
      // ↑↓ で選んだ候補は確定扱いにする（欄の文字は Enter で入れる）。
      return edit({ ...draft, highlighted, selected: candidates[highlighted]!.id });
    }
    case "zonePicked":
      return edit({ ...pick(state, draft, event.index), invalid: false });
    case "zoneEntered":
      if (draft.selected === null || draft.query !== draft.selected) return edit({ ...pick(state, draft, draft.highlighted), invalid: false });
      return submit(state, draft, event.id, event.at);
    case "chooseIconRequested":
      return step(state, [{ type: "chooseIcon", message: text(state.language, "chooseImageMessage") }]);
    case "iconCleared":
      return edit({ ...draft, icon: { kind: "clear" } });
    case "draftCancelled":
      return step(withScreen(state, { kind: "list" }));
    case "draftSubmitted":
      return submit(state, draft, event.id, event.at);
  }
}
