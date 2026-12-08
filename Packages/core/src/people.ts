// 表示する人と、その保存の形（~/Library/Application Support/imagoro-time/people.json。Swift 版と同じ）。
import type { UUID } from "./foundation/id";
import { wallClock } from "./time";

export type Person = {
  readonly id: UUID;
  readonly name: string;
  /** IANA の時間帯の名前（`Europe/London`）。 */
  readonly timeZoneID: string;
  /** 絵文字のマーク（国旗など）。画像のアイコンが無いときに使う。 */
  readonly emoji: string;
  /** `icons/` に置いた画像のファイル名。 */
  readonly iconFile: string | null;
};

/** 表示する項目（Swift 版の UserDefaults の showName・showDate・showWeekday・showSeconds）。 */
export type DisplayOptions = {
  readonly showName: boolean;
  readonly showDate: boolean;
  readonly showWeekday: boolean;
  readonly showSeconds: boolean;
};

export const displayKeys = ["showName", "showDate", "showWeekday", "showSeconds"] as const satisfies readonly (keyof DisplayOptions)[];

/** 読めなかった理由。 */
export class PeopleFileError extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * people.json の中身を読む。形が違う・時間帯が無いなどは PeopleFileError（読めないファイルを空として扱って上書きしない）。
 * Swift 版の書いたもの（`iconFile` は無いときに省く、`/` は `\/`）も読む。
 */
export function parsePeople(json: string): Person[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new PeopleFileError(`JSON として読めない: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!Array.isArray(raw)) throw new PeopleFileError("配列ではない");
  return raw.map((item, i) => {
    if (!isRecord(item)) throw new PeopleFileError(`${i} 番目がオブジェクトではない`);
    const { id, name, timeZoneID, emoji, iconFile } = item;
    if (typeof id !== "string" || typeof name !== "string" || typeof timeZoneID !== "string" || typeof emoji !== "string") {
      throw new PeopleFileError(`${i} 番目の id・name・timeZoneID・emoji が文字列ではない`);
    }
    if (iconFile !== undefined && iconFile !== null && typeof iconFile !== "string") throw new PeopleFileError(`${i} 番目の iconFile が文字列ではない`);
    if (!isTimeZone(timeZoneID)) throw new PeopleFileError(`${i} 番目の時間帯 ${timeZoneID} が無い`);
    return { id, name, timeZoneID, emoji, iconFile: iconFile ?? null };
  });
}

/** people.json に書く中身（キーは名前順、`iconFile` は無ければ省く。Swift 版の `sortedKeys` と同じ並び）。 */
export function serializePeople(people: readonly Person[]): string {
  const rows = people.map((p) => {
    const row: Record<string, string> = { emoji: p.emoji };
    if (p.iconFile !== null) row.iconFile = p.iconFile;
    row.id = p.id;
    row.name = p.name;
    row.timeZoneID = p.timeZoneID;
    return row;
  });
  return `${JSON.stringify(rows, null, 2)}\n`;
}

export function isTimeZone(zone: string): boolean {
  if (zone === "") return false;
  try {
    wallClock(0, zone);
    return true;
  } catch {
    return false;
  }
}

/** 文字列を Unicode のスカラー値の列にする。 */
const scalars = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0)!);

/** 画像が無いときの文字のマーク: 絵文字 → 名前の頭文字（大文字）。 */
export function textMark(person: Pick<Person, "name" | "emoji">): string {
  const e = person.emoji.trim();
  if (e !== "") return e;
  const first = Array.from(person.name)[0] ?? "";
  return first.toUpperCase();
}

/** マークが絵文字か（背景の丸を描かずにそのまま出す）。国旗・顔などの絵文字の範囲と、絵文字の見た目を選ぶ U+FE0F を見る。 */
export function isEmojiMark(mark: string): boolean {
  return scalars(mark).some((c) => c >= 0x1f000 || c === 0xfe0f || (c >= 0x2300 && c <= 0x23ff) || (c >= 0x2600 && c <= 0x27bf) || (c >= 0x2b00 && c <= 0x2bff));
}

/** 頭文字のアバターの背景色（macOS のシステムの色の名前）。名前から Swift 版と同じ計算で決める。 */
export const accentColors = ["systemBlue", "systemPurple", "systemPink", "systemOrange", "systemTeal", "systemGreen", "systemIndigo", "systemRed"] as const;
export type AccentColor = (typeof accentColors)[number];

export function accentColor(name: string): AccentColor {
  let h = 7;
  for (const c of scalars(name)) h = (h * 31 + c) & 0x7fffffff;
  return accentColors[h % accentColors.length]!;
}

/** アバターの描き方。 */
export type Avatar =
  | { readonly kind: "image"; readonly file: string }
  | { readonly kind: "emoji"; readonly text: string }
  | { readonly kind: "initial"; readonly text: string; readonly color: AccentColor };

export function avatarOf(person: Pick<Person, "name" | "emoji" | "iconFile">): Avatar {
  if (person.iconFile !== null) return { kind: "image", file: person.iconFile };
  const mark = textMark(person);
  return isEmojiMark(mark) ? { kind: "emoji", text: mark } : { kind: "initial", text: mark, color: accentColor(person.name) };
}

/** 時間帯の名前の最後の部分を都市名にする（`America/New_York` → `New York`）。 */
export function cityOf(zone: string): string {
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}
