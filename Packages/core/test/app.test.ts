// アプリの update をイベントの列で確かめる（docs/DETERMINISM.md「テストの書き方」）。
import { describe, expect, test } from "bun:test";
import { appDeadline, initialAppState, stampIntent, updateApp, type AppEffect, type AppEvent, type AppState, type LaunchInfo } from "../src/app";
import { foldEvents } from "../src/foundation/step";
import { sequentialIds } from "../src/foundation/id";
import { fixedClock } from "../src/foundation/clock";
import { draftView, personRows, selfRow, statusItemContent, zoneLabel } from "../src/view";
import type { ZoneInfo } from "../src/zones";

/** 2026-12-08 09:30:15 JST（火） */
const now = Date.UTC(2026, 11, 8, 0, 30, 15);
const zones: ZoneInfo[] = [
  { id: "Asia/Tokyo", abbreviation: "JST", genericName: "日本標準時" },
  { id: "Europe/London", abbreviation: "GMT", genericName: "イギリス時間" },
  { id: "America/New_York", abbreviation: "EST", genericName: "アメリカ東部時間" },
  { id: "Asia/Tokyo_Like", abbreviation: "XST", genericName: "" },
];
const alice = { id: "A", name: "Alice", timeZoneID: "Europe/London", emoji: "🇬🇧", iconFile: null };
const bob = { id: "B", name: "Bob", timeZoneID: "America/New_York", emoji: "", iconFile: "B.png" };

function launch(over: Partial<LaunchInfo> = {}): AppState {
  return initialAppState({
    now,
    zone: "Asia/Tokyo",
    preferredLanguages: ["ja-JP"],
    deviceLocale: "ja-JP",
    languageOverride: null,
    zones,
    peopleJson: JSON.stringify([alice, bob]),
    display: { showName: false, showDate: true, showWeekday: true, showSeconds: false },
    loginItem: "disabled",
    iconsDir: "/icons",
    ...over,
  });
}

const run = (events: AppEvent[], state = launch()) => foldEvents(updateApp, state, events);
const saved = (effects: readonly AppEffect[]) => effects.filter((e) => e.type === "savePeople").map((e) => (e.type === "savePeople" ? JSON.parse(e.json) : null));
const draftOf = (s: AppState) => {
  if (s.screen.kind !== "edit") throw new Error("編集のページではない");
  return s.screen.draft;
};

describe("起動", () => {
  test("people.json が無ければ空、あれば読む", () => {
    expect(launch({ peopleJson: null }).people).toEqual([]);
    expect(launch().people.map((p) => p.name)).toEqual(["Alice", "Bob"]);
  });

  test("読めない people.json は知らせ、人を変える操作を受け付けず、上書きしない", () => {
    const state = launch({ peopleJson: "{" });
    expect(state.peopleReadable).toBe(false);
    expect(state.notice?.key).toBe("loadFailed");
    const r = run([{ type: "addRequested" }, { type: "draftSubmitted", id: "N", at: now }, { type: "noticeDismissed" }], state);
    expect(r.state.screen.kind).toBe("list");
    expect(r.effects).toEqual([]);
    expect(r.state.notice?.key).toBe("loadFailed");
    expect(statusItemContent(r.state)).toMatchObject({ kind: "symbol", symbol: "exclamationmark.triangle" });
  });
});

describe("追加", () => {
  test("「tokyo」と打って Enter で候補を確定し、もう一度 Enter で保存する", () => {
    const ids = sequentialIds();
    const r = run([
      { type: "addRequested" },
      { type: "draftNameChanged", value: "  Carol " },
      { type: "draftEmojiChanged", value: "🐱" },
      { type: "zoneQueryChanged", query: "tokyo" },
      { type: "zoneEntered", id: ids.next(), at: now },
      { type: "zoneEntered", id: ids.next(), at: now },
    ]);
    const steps = r.trace.map((t) => t.state);
    expect(draftOf(steps[3]!)).toMatchObject({ query: "tokyo", selected: null, highlighted: 0 });
    expect(draftOf(steps[4]!)).toMatchObject({ query: "Asia/Tokyo", selected: "Asia/Tokyo" });
    expect(r.state.screen.kind).toBe("list");
    const carol = { emoji: "🐱", id: "00000000-0000-4000-8000-000000000002", name: "Carol", timeZoneID: "Asia/Tokyo" };
    expect(saved(r.effects)).toEqual([[...launch().people.map(({ iconFile, ...p }) => (iconFile ? { ...p, iconFile } : p)), carol]]);
  });

  test("未確定でも保存すれば候補の先頭を使う", () => {
    const r = run([
      { type: "addRequested" },
      { type: "draftNameChanged", value: "Carol" },
      { type: "zoneQueryChanged", query: "york" },
      { type: "draftSubmitted", id: "C", at: now },
    ]);
    expect(r.state.people.at(-1)).toEqual({ id: "C", name: "Carol", timeZoneID: "America/New_York", emoji: "", iconFile: null });
  });

  test("名前が空・候補が無いなら invalid で留まり、保存しない。直すと invalid は消える", () => {
    const empty = run([{ type: "addRequested" }, { type: "zoneQueryChanged", query: "tokyo" }, { type: "draftSubmitted", id: "C", at: now }]);
    expect(draftOf(empty.state).invalid).toBe(true);
    expect(empty.effects).toEqual([]);
    const noZone = run([{ type: "addRequested" }, { type: "draftNameChanged", value: "C" }, { type: "zoneQueryChanged", query: "zzz" }, { type: "draftSubmitted", id: "C", at: now }]);
    expect(draftOf(noZone.state).invalid).toBe(true);
    expect(draftOf(updateApp(noZone.state, { type: "draftNameChanged", value: "Cx" }).state).invalid).toBe(false);
  });

  test("↑↓ で候補を選ぶと確定扱い（端で止まる）。Enter で欄に入れる", () => {
    const r = run([
      { type: "addRequested" },
      { type: "zoneQueryChanged", query: "tokyo" },
      { type: "zoneHighlightMoved", by: 1 },
      { type: "zoneHighlightMoved", by: 1 },
      { type: "zoneHighlightMoved", by: -1 },
      { type: "zoneHighlightMoved", by: -1 },
      { type: "zoneHighlightMoved", by: 1 },
    ]);
    expect(r.trace.map((t) => draftOf(t.state).highlighted)).toEqual([0, 0, 1, 1, 0, 0, 1]);
    expect(draftOf(r.state).selected).toBe("Asia/Tokyo_Like");
    const entered = updateApp(r.state, { type: "zoneEntered", id: "C", at: now }).state;
    expect(draftOf(entered)).toMatchObject({ query: "Asia/Tokyo_Like", selected: "Asia/Tokyo_Like" });
  });

  test("候補を押すと確定する。名前と同じ文字を打っても確定する", () => {
    const picked = run([{ type: "addRequested" }, { type: "zoneQueryChanged", query: "o" }, { type: "zonePicked", index: 1 }]);
    expect(draftOf(picked.state).selected).toBe(draftView(picked.trace[1]!.state, draftOf(picked.trace[1]!.state)).candidates[1]!);
    const typed = run([{ type: "addRequested" }, { type: "zoneQueryChanged", query: "europe/london" }]);
    expect(draftOf(typed.state).selected).toBe("Europe/London");
  });

  test("取り消すと一覧に戻り、何も保存しない", () => {
    const r = run([{ type: "addRequested" }, { type: "draftNameChanged", value: "x" }, { type: "draftCancelled" }]);
    expect(r.state.screen.kind).toBe("list");
    expect(r.state.people).toEqual(launch().people);
    expect(r.effects).toEqual([]);
  });
});

describe("編集", () => {
  test("開くと今の値が入り、時間帯は確定している", () => {
    const s = updateApp(launch(), { type: "editRequested", id: "B" }).state;
    expect(draftOf(s)).toMatchObject({ personId: "B", name: "Bob", query: "America/New_York", selected: "America/New_York", iconFile: "B.png" });
    expect(draftView(s, draftOf(s)).title).toBe("Bob を編集");
  });

  test("画像を選んで保存すると、新しい名前で書き出し、前の画像を消して保存する", () => {
    const at = now + 5;
    const r = run([{ type: "editRequested", id: "B" }, { type: "iconPicked", path: "/tmp/cat.jpg" }, { type: "draftSubmitted", id: "unused", at }]);
    const file = `B-${at}.png`;
    expect(r.effects).toEqual([
      { type: "importIcon", personId: "B", source: "/tmp/cat.jpg", file },
      { type: "removeIcon", file: "B.png" },
      { type: "savePeople", json: expect.any(String) },
    ]);
    expect(r.state.people[1]!.iconFile).toBe(file);
  });

  test("画像の書き出しに失敗したら、画像を外して保存し直して知らせる", () => {
    const r = run([{ type: "editRequested", id: "A" }, { type: "iconPicked", path: "/x.heic" }, { type: "draftSubmitted", id: "u", at: 7 }]);
    const failed = r.effects[0]!;
    const after = updateApp(r.state, { type: "effectFailed", effect: failed, message: "読めない" });
    expect(after.state.people[0]!.iconFile).toBeNull();
    expect(saved(after.effects)[0][0]).not.toHaveProperty("iconFile");
    expect(after.state.notice).toEqual({ key: "iconFailed", detail: "読めない" });
  });

  test("画像を消して保存すると、ファイルも消す", () => {
    const r = run([{ type: "editRequested", id: "B" }, { type: "iconCleared" }, { type: "draftSubmitted", id: "u", at: now }]);
    expect(r.effects.slice(0, 1)).toEqual([{ type: "removeIcon", file: "B.png" }]);
    expect(r.state.people[1]!.iconFile).toBeNull();
  });

  test("削除は画像も消して保存する", () => {
    const r = run([{ type: "editRequested", id: "B" }, { type: "removeRequested", id: "B" }]);
    expect(r.state.people.map((p) => p.id)).toEqual(["A"]);
    expect(r.effects.map((e) => e.type)).toEqual(["removeIcon", "savePeople"]);
    expect(r.state.screen.kind).toBe("list");
  });
});

describe("一覧の操作", () => {
  test("並べ替えは端で止まり、動いたときだけ保存する", () => {
    const r = run([
      { type: "personMoved", id: "A", by: -1 },
      { type: "personMoved", id: "A", by: 1 },
      { type: "personMoved", id: "A", by: 1 },
    ]);
    expect(r.state.people.map((p) => p.id)).toEqual(["B", "A"]);
    expect(r.trace.map((t) => t.effects.length)).toEqual([0, 1, 0]);
  });

  test("表示の切り替えは保存し、秒を出すと次の期限が次の秒になる", () => {
    const r = run([{ type: "displayToggled", key: "showSeconds" }]);
    expect(r.effects).toEqual([{ type: "saveDisplay", key: "showSeconds", value: true }]);
    expect(appDeadline(launch())).toBe(Date.UTC(2026, 11, 8, 0, 31));
    expect(appDeadline(r.state)).toBe(Date.UTC(2026, 11, 8, 0, 30, 16));
  });

  test("ログイン時に起動: 切り替えを頼み、承認が要るなら知らせる", () => {
    const r = run([{ type: "loginItemToggled" }, { type: "loginItemChanged", status: "requiresApproval" }]);
    expect(r.effects).toEqual([{ type: "setLoginItem", enabled: true }]);
    expect(r.state.notice?.key).toBe("loginItemApproval");
    expect(run([{ type: "noticeDismissed" }], r.state).state.notice).toBeNull();
  });

  test("時刻・時間帯の変更で表示が追いつく", () => {
    const r = run([{ type: "systemTimeChanged", at: now + 3_600_000, zone: "Europe/London" }]);
    expect(selfRow(r.state)).toBe("自分  01:30  12/8 (火)  ·  Europe/London");
  });
});

describe("表示", () => {
  test("メニューバー: 名前・時刻・日付（曜日）の並びと、ツールチップ", () => {
    const s = run([{ type: "displayToggled", key: "showName" }]).state;
    expect(statusItemContent(s)).toEqual({
      kind: "segments",
      segments: [
        {
          avatar: { kind: "emoji", text: "🇬🇧" },
          runs: [
            { text: "Alice ", style: "small" },
            { text: "00:30", style: "mono" },
            { text: " 12/8(火)", style: "small" },
          ],
        },
        {
          avatar: { kind: "image", file: "B.png" },
          runs: [
            { text: "Bob ", style: "small" },
            { text: "19:30", style: "mono" },
            { text: " 12/7(月)", style: "small" },
          ],
        },
      ],
      tooltip: "Alice: 00:30 12/8 (火) −9h\nBob: 19:30 12/7 (月) −14h",
    });
    expect(statusItemContent(launch({ peopleJson: null }))).toEqual({ kind: "symbol", symbol: "clock.badge.questionmark", tooltip: "「人を追加…」から登録してください" });
  });

  test("一覧の行: 都市・時差・前日／翌日・時間帯", () => {
    expect(personRows(launch())).toEqual([
      expect.objectContaining({ name: "Alice", sub: "London · −9h", time: "00:30", meta: "12/8 (火)", phaseLabel: "深夜", canMoveUp: false, canMoveDown: true }),
      expect.objectContaining({ name: "Bob", sub: "New York · −14h", time: "19:30", meta: "12/7 (月) · 前日", phaseLabel: "夕方", canMoveUp: true, canMoveDown: false }),
    ]);
  });

  test("追加のページ: 候補の行と、選んでいる時間帯の説明", () => {
    const s = run([{ type: "addRequested" }, { type: "zoneQueryChanged", query: "london" }]).state;
    const v = draftView(s, draftOf(s));
    expect(v.candidates).toEqual(["Europe/London"]);
    expect(zoneLabel(s, "America/New_York")).toBe("America/New York   (GMT−05:00)");
    expect(v.status).toBe("Europe/London  ·  GMT+00:00  ·  00:30  ·  イギリス時間");
    expect(v.avatar).toEqual({ kind: "initial", text: "?", color: expect.any(String) });
  });
});

describe("画面の操作をイベントにする", () => {
  test("保存と Enter にだけ、新しい ID と今の時刻を付ける", () => {
    const ids = sequentialIds();
    const clock = fixedClock(now);
    expect(stampIntent({ type: "draftSubmitted" }, clock, ids)).toEqual({ type: "draftSubmitted", id: "00000000-0000-4000-8000-000000000001", at: now });
    expect(stampIntent({ type: "zoneEntered" }, clock, ids)).toEqual({ type: "zoneEntered", id: "00000000-0000-4000-8000-000000000002", at: now });
    expect(stampIntent({ type: "addRequested" }, clock, ids)).toEqual({ type: "addRequested" });
  });
});
