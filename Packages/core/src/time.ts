// 時間帯ごとの壁時計と、相手の今の時刻の表示（Swift 版の Snapshot）。時刻・時間帯・ロケールはすべて引数で受け取る。
import type { Instant } from "./foundation/clock";
import type { TextKey } from "./l10n";

/** ある時間帯での暦の日付と時刻。 */
export type WallClock = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
};

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

/** `zone` での壁時計。`zone` が IANA の名前でなければ RangeError。 */
export function wallClock(at: Instant, zone: string): WallClock {
  let f = partsFormatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    partsFormatters.set(zone, f);
  }
  const value: Record<string, number> = {};
  for (const p of f.formatToParts(at)) {
    if (p.type === "dayPeriod") throw new Error(`Intl が 24 時間制で書かない（${zone}）`);
    if (p.type !== "literal") value[p.type] = Number(p.value);
  }
  const need = (k: string): number => {
    const v = value[k];
    if (v === undefined || !Number.isInteger(v)) throw new Error(`Intl の ${k} が読めない（${zone}）`);
    return v;
  };
  // h23 を知らない実装は真夜中を 24 と書く。
  return { year: need("year"), month: need("month"), day: need("day"), hour: need("hour") % 24, minute: need("minute"), second: need("second") };
}

/** `zone` の UTC からのずれ（分）。 */
export function offsetMinutes(at: Instant, zone: string): number {
  const w = wallClock(at, zone);
  const local = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((local - Math.floor(at / 1000) * 1000) / 60_000);
}

/** 暦の日付の通し番号（1970-01-01 が 0）。 */
function dayNumber(w: WallClock): number {
  return Date.UTC(w.year, w.month - 1, w.day) / 86_400_000;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** `GMT+09:00`・`GMT−03:30`（負は U+2212）。 */
export function gmtText(offset: number): string {
  const a = Math.abs(offset);
  return `GMT${offset >= 0 ? "+" : "−"}${pad2(Math.floor(a / 60))}:${pad2(a % 60)}`;
}

/** 時差の短い書き方: `±0h`・`+9h`・`−3.5h`・`+5.75h`。 */
export function offsetText(hours: number): string {
  if (hours === 0) return "±0h";
  return `${hours > 0 ? "+" : "−"}${Math.abs(hours)}h`;
}

/** 生活の時間帯。記号は SF Symbols の名前。 */
export type Phase = { readonly symbol: string; readonly label: TextKey };

export function phaseOf(hour: number): Phase {
  if (hour < 5) return { symbol: "moon.zzz.fill", label: "phaseLateNight" };
  if (hour < 8) return { symbol: "sunrise.fill", label: "phaseEarlyMorning" };
  if (hour < 12) return { symbol: "sun.max.fill", label: "phaseMorning" };
  if (hour < 17) return { symbol: "sun.max.fill", label: "phaseAfternoon" };
  if (hour < 20) return { symbol: "sunset.fill", label: "phaseEvening" };
  if (hour < 23) return { symbol: "moon.stars.fill", label: "phaseNight" };
  return { symbol: "moon.zzz.fill", label: "phaseLateNight" };
}

/** 相手の今の時刻の表示。 */
export type Snapshot = {
  /** `09:14`・`09:14:05` */
  readonly time: string;
  /** ロケールの月日（`9/4`・`9. 4.`） */
  readonly date: string;
  /** ロケールの短い曜日（`木`・`Thu`） */
  readonly weekday: string;
  /** 自分の暦日との差（翌日なら 1） */
  readonly dayOffset: number;
  /** 自分との時差（時） */
  readonly offsetHours: number;
  readonly hour: number;
};

const localeFormatters = new Map<string, Intl.DateTimeFormat>();
function localeFormat(locale: string, zone: string, kind: "date" | "weekday"): Intl.DateTimeFormat {
  const key = `${locale}|${zone}|${kind}`;
  let f = localeFormatters.get(key);
  if (!f) {
    const options: Intl.DateTimeFormatOptions = kind === "date" ? { month: "numeric", day: "numeric" } : { weekday: "short" };
    f = new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
    localeFormatters.set(key, f);
  }
  return f;
}

/** `zone` の人の、`at` の時点の表示。`myZone` は自分の時間帯、`locale` は日付・曜日の書式（BCP 47）。 */
export function snapshot(at: Instant, zone: string, myZone: string, locale: string, showSeconds: boolean): Snapshot {
  const theirs = wallClock(at, zone);
  const mine = wallClock(at, myZone);
  const time = `${pad2(theirs.hour)}:${pad2(theirs.minute)}${showSeconds ? `:${pad2(theirs.second)}` : ""}`;
  return {
    time,
    date: localeFormat(locale, zone, "date").format(at),
    weekday: localeFormat(locale, zone, "weekday").format(at),
    dayOffset: dayNumber(theirs) - dayNumber(mine),
    offsetHours: (offsetMinutes(at, zone) - offsetMinutes(at, myZone)) / 60,
    hour: theirs.hour,
  };
}

/** 次に表示が変わる時刻（秒を出すなら次の秒の頭、出さないなら次の分の頭）。 */
export function nextDisplayChange(at: Instant, showSeconds: boolean): Instant {
  const unit = showSeconds ? 1_000 : 60_000;
  return Math.floor(at / unit) * unit + unit;
}
