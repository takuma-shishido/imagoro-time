// 時計・ID・イベントの畳み込み（foundation）。
import { describe, expect, test } from "bun:test";
import { fixedClock, steppingClock, VirtualClock } from "../src/foundation/clock";
import { sequentialIds } from "../src/foundation/id";
import { foldEvents, step } from "../src/foundation/step";

describe("時計", () => {
  test("固定の時計はいつも同じ時刻を返す", () => {
    const clock = fixedClock(1_000);
    expect([clock.now(), clock.now()]).toEqual([1_000, 1_000]);
  });

  test("仮想の時計は advance で進めた分だけ進み、advance では戻せない。set では戻せる", () => {
    const clock = new VirtualClock(0);
    clock.advance(250);
    expect(clock.now()).toBe(250);
    expect(() => clock.advance(-1)).toThrow(RangeError);
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError);
    clock.set(100);
    expect(clock.now()).toBe(100);
  });

  test("読むたびに進む時計は 1 回目が start、読むごとに step 進む", () => {
    const clock = steppingClock(10, 5);
    expect([clock.now(), clock.now(), clock.now()]).toEqual([10, 15, 20]);
  });
});

describe("連番の ID", () => {
  test("1 から数え、UUID の形（大文字）のまま", () => {
    const ids = sequentialIds();
    expect([ids.next(), ids.next()]).toEqual(["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"]);
    expect(sequentialIds(0xabc).next()).toBe("00000000-0000-4000-8000-000000000ABC");
  });
});

describe("foldEvents", () => {
  test("同じ初期状態とイベントの列からは同じ状態と効果の列になる", () => {
    const update = (s: number, e: number) => step(s + e, e > 1 ? [`big ${e}`] : []);
    const a = foldEvents(update, 0, [1, 2, 3]);
    expect(a.state).toBe(6);
    expect(a.effects).toEqual(["big 2", "big 3"]);
    expect(a.trace.map((t) => t.state)).toEqual([1, 3, 6]);
    expect(foldEvents(update, 0, [1, 2, 3])).toEqual(a);
  });
});
