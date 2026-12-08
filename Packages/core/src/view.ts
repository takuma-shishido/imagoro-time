// 状態から、メニューバーとポップオーバーに出すものを計算する（純粋な関数）。画面とネイティブはこれを描くだけ。
import { draftCandidates, type AppState, type Draft } from "./app";
import { text } from "./l10n";
import { avatarOf, cityOf, type Avatar, type Person } from "./people";
import { gmtText, offsetMinutes, offsetText, phaseOf, snapshot, type Snapshot } from "./time";

const snap = (state: AppState, zone: string): Snapshot => snapshot(state.now, zone, state.zone, state.locale, state.display.showSeconds);

// ---- メニューバー ----------------------------------------------------------------------------------

/** メニューバーの 1 人分。文字は `small`（10pt）と `mono`（13pt の等幅の数字）の並び。 */
export type StatusSegment = {
  readonly avatar: Avatar;
  readonly runs: readonly { readonly text: string; readonly style: "small" | "mono" }[];
};

/** メニューバーの項目に出すもの。人がいない・people.json を読めないときは記号だけ。 */
export type StatusItemContent =
  | { readonly kind: "segments"; readonly segments: readonly StatusSegment[]; readonly tooltip: string }
  | { readonly kind: "symbol"; readonly symbol: string; readonly tooltip: string };

export function statusItemContent(state: AppState): StatusItemContent {
  if (!state.peopleReadable) return { kind: "symbol", symbol: "exclamationmark.triangle", tooltip: text(state.language, "loadFailed") };
  if (state.people.length === 0) return { kind: "symbol", symbol: "clock.badge.questionmark", tooltip: text(state.language, "emptyTooltip") };
  const { showName, showDate, showWeekday } = state.display;
  const segments = state.people.map((p): StatusSegment => {
    const s = snap(state, p.timeZoneID);
    const runs: StatusSegment["runs"][number][] = [];
    if (showName) runs.push({ text: `${p.name} `, style: "small" });
    runs.push({ text: s.time, style: "mono" });
    const extra = `${showDate ? s.date : ""}${showWeekday ? `(${s.weekday})` : ""}`;
    if (extra !== "") runs.push({ text: ` ${extra}`, style: "small" });
    return { avatar: avatarOf(p), runs };
  });
  const tooltip = state.people
    .map((p) => {
      const s = snap(state, p.timeZoneID);
      return `${p.name}: ${s.time} ${s.date} (${s.weekday}) ${offsetText(s.offsetHours)}`;
    })
    .join("\n");
  return { kind: "segments", segments, tooltip };
}

// ---- ポップオーバー: 一覧 ----------------------------------------------------------------------------

export type PersonRow = {
  readonly id: string;
  readonly avatar: Avatar;
  readonly name: string;
  /** `London · −9h` */
  readonly sub: string;
  readonly time: string;
  /** `9/4 (木) · 翌日` */
  readonly meta: string;
  readonly phaseSymbol: string;
  readonly phaseLabel: string;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
};

export function personRows(state: AppState): readonly PersonRow[] {
  return state.people.map((p, i): PersonRow => {
    const s = snap(state, p.timeZoneID);
    const phase = phaseOf(s.hour);
    const day = s.dayOffset > 0 ? text(state.language, "nextDay") : s.dayOffset < 0 ? text(state.language, "prevDay") : null;
    return {
      id: p.id,
      avatar: avatarOf(p),
      name: p.name,
      sub: `${cityOf(p.timeZoneID)} · ${offsetText(s.offsetHours)}`,
      time: s.time,
      meta: `${s.date} (${s.weekday})${day ? ` · ${day}` : ""}`,
      phaseSymbol: phase.symbol,
      phaseLabel: text(state.language, phase.label),
      canMoveUp: i > 0,
      canMoveDown: i < state.people.length - 1,
    };
  });
}

/** 自分の行: `自分  14:20  12/8 (火)  ·  Asia/Tokyo` */
export function selfRow(state: AppState): string {
  const s = snap(state, state.zone);
  return `${text(state.language, "me")}  ${s.time}  ${s.date} (${s.weekday})  ·  ${state.zone}`;
}

// ---- ポップオーバー: 追加・編集 ------------------------------------------------------------------------

/** 下書きのアイコンの見え方。選んだ画像はまだ icons/ に無いので、元のファイルのパスで出す。 */
export type DraftAvatar = Avatar | { readonly kind: "picked"; readonly path: string };

export type DraftView = {
  readonly title: string;
  readonly avatar: DraftAvatar;
  /** 候補の時間帯の名前。行の文字は描く行だけ `zoneLabel` で作る（全部で 400 を超える）。 */
  readonly candidates: readonly string[];
  readonly highlighted: number;
  /** `Asia/Tokyo  ·  GMT+09:00  ·  14:20  ·  日本標準時` */
  readonly status: string;
  readonly submitTitle: string;
};

/** 候補の行: `America/New York   (GMT−05:00)` */
export function zoneLabel(state: AppState, zone: string): string {
  return `${zone.replace(/_/g, " ")}   (${gmtText(offsetMinutes(state.now, zone))})`;
}

export function draftView(state: AppState, draft: Draft): DraftView {
  const t = (k: Parameters<typeof text>[1], arg?: string): string => text(state.language, k, arg);
  const preview: Pick<Person, "name" | "emoji" | "iconFile"> = {
    name: draft.name === "" ? "?" : draft.name,
    emoji: draft.emoji,
    iconFile: draft.icon.kind === "clear" ? null : draft.iconFile,
  };
  const candidates = draftCandidates(state, draft);
  const current = candidates.find((z) => z.id === draft.selected) ?? candidates[0];
  let status = "";
  if (current) {
    const offset = offsetMinutes(state.now, current.id);
    const s = snapshot(state.now, current.id, state.zone, state.locale, false);
    status = [current.id, gmtText(offset), s.time, current.genericName].filter((x) => x !== "").join("  ·  ");
  }
  return {
    title: draft.personId === null ? t("addPerson") : t("editPerson", draft.originalName),
    avatar: draft.icon.kind === "picked" ? { kind: "picked", path: draft.icon.path } : avatarOf(preview),
    candidates: candidates.map((z) => z.id),
    highlighted: draft.highlighted,
    status,
    submitTitle: draft.personId === null ? t("addButton") : t("saveButton"),
  };
}
