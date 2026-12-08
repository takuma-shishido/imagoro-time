// 時刻の計算。期待値は Swift 版の Snapshot.make と同じ計算を Swift で動かした値（fixtures/swift-snapshots.swift で作る）。
import { describe, expect, test } from "bun:test";
import { accentColor, accentColors } from "../src/people";
import { gmtText, nextDisplayChange, offsetMinutes, offsetText, phaseOf, snapshot, wallClock } from "../src/time";
import fixture from "./fixtures/swift-snapshots.json";

type Case = {
  at: number;
  zone: string;
  mine: string;
  locale: string;
  seconds: boolean;
  expected: { time: string; date: string; weekday: string; dayOffset: number; offsetHours: number; hour: number };
};

describe("Swift 版と同じ答え", () => {
  const cases = fixture.snapshots as Case[];

  test("夏時間の切り替わり・30 分と 45 分の時差・日付変更線の両側・年末を含む", () => {
    expect(cases.length).toBe(1080);
    expect(new Set(cases.map((c) => c.zone))).toContain("Pacific/Chatham");
  });

  test.each(cases.map((c) => [`${c.zone} ← ${c.mine} ${c.locale} ${new Date(c.at).toISOString()}`, c] as const))("%s", (_, c) => {
    expect(snapshot(c.at, c.zone, c.mine, c.locale, c.seconds)).toEqual(c.expected);
  });

  test.each(fixture.accent)("頭文字のアバターの色: $name", ({ name, index }) => {
    expect(accentColor(name)).toBe(accentColors[index]!);
  });
});

describe("壁時計と時差", () => {
  test("真夜中は 0 時（24 時にしない）", () => {
    expect(wallClock(Date.UTC(2026, 11, 7, 15, 0, 0), "Asia/Tokyo")).toEqual({ year: 2026, month: 12, day: 8, hour: 0, minute: 0, second: 0 });
  });

  test("時差は分で、夏時間で変わる", () => {
    expect(offsetMinutes(Date.UTC(2026, 0, 1), "Asia/Kathmandu")).toBe(345);
    expect(offsetMinutes(Date.UTC(2026, 0, 1), "America/St_Johns")).toBe(-210);
    expect(offsetMinutes(Date.UTC(2026, 2, 8, 6, 59, 59), "America/New_York")).toBe(-300);
    expect(offsetMinutes(Date.UTC(2026, 2, 8, 7), "America/New_York")).toBe(-240);
  });

  test("知らない時間帯は RangeError", () => {
    expect(() => wallClock(0, "Mars/Olympus")).toThrow(RangeError);
  });

  test("書き方", () => {
    expect(gmtText(540)).toBe("GMT+09:00");
    expect(gmtText(-210)).toBe("GMT−03:30");
    expect(gmtText(0)).toBe("GMT+00:00");
    expect([offsetText(0), offsetText(9), offsetText(-3.5), offsetText(5.75)]).toEqual(["±0h", "+9h", "−3.5h", "+5.75h"]);
  });

  test("時間帯の区切り（Swift 版と同じ）", () => {
    expect([0, 4, 5, 7, 8, 11, 12, 16, 17, 19, 20, 22, 23].map((h) => phaseOf(h).label)).toEqual([
      "phaseLateNight",
      "phaseLateNight",
      "phaseEarlyMorning",
      "phaseEarlyMorning",
      "phaseMorning",
      "phaseMorning",
      "phaseAfternoon",
      "phaseAfternoon",
      "phaseEvening",
      "phaseEvening",
      "phaseNight",
      "phaseNight",
      "phaseLateNight",
    ]);
  });

  test("次に表示が変わる時刻は次の秒・次の分の頭", () => {
    const at = Date.UTC(2026, 11, 8, 9, 30, 15, 400);
    expect(nextDisplayChange(at, true)).toBe(Date.UTC(2026, 11, 8, 9, 30, 16));
    expect(nextDisplayChange(at, false)).toBe(Date.UTC(2026, 11, 8, 9, 31));
    expect(nextDisplayChange(Date.UTC(2026, 11, 8, 9, 31), false)).toBe(Date.UTC(2026, 11, 8, 9, 32));
  });
});
