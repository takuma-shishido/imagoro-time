// 実行器（Runner）とスケジューラ（DeadlineScheduler）の中身。React と本物のタイマーに依らず、偽のタイマーと仮想の時計で確かめる。
import { describe, expect, test } from "bun:test";
import { VirtualClock, type Instant } from "../src/foundation/clock";
import { DeadlineScheduler, Runner, type Timers } from "../src/foundation/runner";
import { step, type Step } from "../src/foundation/step";


/** 通したイベントの名前を並べる状態。`effects` の名前ごとに効果を出し、効果の受け手は `<名前>!` の結果のイベントを返す。 */
type Ev = { name: string; effects?: string[]; same?: boolean };
type St = { log: readonly string[] };
const toyUpdate = (s: St, e: Ev): Step<St, string> => step(e.same ? s : { log: [...s.log, e.name] }, e.effects ?? []);
const toyHandle = (effect: string): readonly Ev[] => [{ name: `${effect}!` }];
/** 受け手が投げた効果は `<名前>?<例外の文>` のイベントにする。 */
const toyFailed = (effect: string, error: unknown): readonly Ev[] => [{ name: `${effect}?${error instanceof Error ? error.message : String(error)}` }];

/** 偽のタイマー。掛かっているものを覚え、`fire()` で手で鳴らす。 */
class FakeTimers implements Timers {
  next = 1;
  armed = new Map<number, { ms: number; fire: () => void }>();
  set(ms: number, fire: () => void): unknown {
    const id = this.next++;
    this.armed.set(id, { ms, fire });
    return id;
  }
  clear(handle: unknown): void {
    this.armed.delete(handle as number);
  }
  /** 掛かっている間隔の一覧。 */
  get delays(): number[] {
    return [...this.armed.values()].map((t) => t.ms);
  }
  /** 掛かっているものを 1 つ鳴らす。 */
  fire(): void {
    const [id, timer] = [...this.armed.entries()][0]!;
    this.armed.delete(id);
    timer.fire();
  }
}

describe("Runner", () => {
  test("効果の結果は、次に待っているイベントより先に、同じ send の中で通す", () => {
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, toyHandle, toyFailed);
    runner.send({ name: "a", effects: ["x", "y"] });
    expect(runner.state.log).toEqual(["a", "x!", "y!"]);
  });

  test("busy は通している途中（購読者・効果の受け手の中）だけ true。途中で送ったイベントは send が返った時点ではまだ通っていない", () => {
    const seen: { busy: boolean; log: readonly string[] }[] = [];
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, (effect) => {
      runner.send({ name: "c" });
      seen.push({ busy: runner.busy, log: runner.state.log });
      return toyHandle(effect);
    }, toyFailed);
    expect(runner.busy).toBe(false);
    runner.send({ name: "a", effects: ["x"] });
    expect(seen).toEqual([{ busy: true, log: ["a"] }]);
    expect(runner.busy).toBe(false);
    expect(runner.state.log).toEqual(["a", "x!", "c"]);
  });

  test("通している間に送られたイベント（購読者から）は、今のイベントの効果の結果のあとに通す", () => {
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, toyHandle, toyFailed);
    let sent = false;
    runner.subscribe(() => {
      if (sent) return;
      sent = true;
      runner.send({ name: "c" });
    });
    runner.send({ name: "a", effects: ["x"] });
    expect(runner.state.log).toEqual(["a", "x!", "c"]);
  });

  test("効果の結果がまた効果を出しても、待ち行列の順で通す（再入の順番）", () => {
    const handle = (effect: string): readonly Ev[] => (effect === "x" ? [{ name: "x!", effects: ["z"] }] : [{ name: `${effect}!` }]);
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, handle, toyFailed);
    runner.send({ name: "a", effects: ["x", "y"] });
    expect(runner.state.log).toEqual(["a", "x!", "z!", "y!"]);
  });

  test("購読者には状態が変わるたびに 1 回知らせる。変わらないイベントでは知らせない", () => {
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, toyHandle, toyFailed);
    let calls = 0;
    const stop = runner.subscribe(() => calls++);
    runner.send({ name: "a", effects: ["x"] });
    runner.send({ name: "b", same: true });
    expect(calls).toBe(2);
    stop();
    runner.send({ name: "c" });
    expect(calls).toBe(2);
  });

  test("効果の受け手が投げたら失敗のイベントにして通す。先に動いた効果の結果は失わず、あとの効果も動かす", () => {
    const handle = (effect: string): readonly Ev[] => {
      if (effect === "y") throw new Error("壊れた");
      return [{ name: `${effect}!` }];
    };
    const runner = new Runner<St, Ev, string>({ log: [] }, toyUpdate, handle, toyFailed);
    expect(() => runner.send({ name: "a", effects: ["x", "y", "z"] })).not.toThrow();
    expect(runner.state.log).toEqual(["a", "x!", "y?壊れた", "z!"]);
    runner.send({ name: "b" });
    expect(runner.state.log.at(-1)).toBe("b");
  });

  test("update・購読者が投げても待ち行列は流しきり、流し終えてから最初の例外を投げ直す。次の send も動く", () => {
    const update = (s: St, e: Ev): Step<St, string> => {
      if (e.name === "bad") throw new Error("update が壊れた");
      return toyUpdate(s, e);
    };
    const runner = new Runner<St, Ev, string>({ log: [] }, update, toyHandle, toyFailed);
    let once = true;
    runner.subscribe(() => {
      if (!once) return;
      once = false;
      runner.send({ name: "bad" });
      runner.send({ name: "c" });
      throw new Error("購読者が壊れた");
    });
    expect(() => runner.send({ name: "a", effects: ["x"] })).toThrow("購読者が壊れた");
    expect(runner.state.log).toEqual(["a", "x!", "c"]);
    runner.send({ name: "d" });
    expect(runner.state.log.at(-1)).toBe("d");
  });
});

describe("DeadlineScheduler", () => {
  type DS = { deadline: Instant | null; fired: Instant[] };
  const update = (s: DS, e: { at: Instant } | { set: Instant | null }): Step<DS, never> =>
    "set" in e ? step({ ...s, deadline: e.set }) : step({ deadline: null, fired: [...s.fired, e.at] });

  test("期限にタイマーを 1 つ掛け、来たら仮想の時計の時刻でイベントを送る。期限が変われば掛け直す", () => {
    const clock = new VirtualClock(1000);
    const timers = new FakeTimers();
    const runner = new Runner<DS, { at: Instant } | { set: Instant | null }, never>({ deadline: 1500, fired: [] }, update, () => [], () => []);
    const scheduler = new DeadlineScheduler(runner, (s) => s.deadline, (at) => ({ at }), clock, timers);
    scheduler.start();
    expect(timers.delays).toEqual([500]);
    runner.send({ set: 1800 });
    expect(timers.delays).toEqual([800]);
    clock.advance(800);
    timers.fire();
    expect(runner.state.fired).toEqual([1800]);
    expect(timers.delays).toEqual([]);
    runner.send({ set: 1700 });
    expect(timers.delays).toEqual([0]);
    scheduler.stop();
    expect(timers.delays).toEqual([]);
  });

  test("状態が変わっても期限が同じなら掛け直さない。期限が無くなったら外し、もう過ぎた期限は 0ms で掛けてすぐ送る", () => {
    const clock = new VirtualClock(1000);
    const timers = new FakeTimers();
    const runner = new Runner<DS, { at: Instant } | { set: Instant | null }, never>({ deadline: 1500, fired: [] }, update, () => [], () => []);
    new DeadlineScheduler(runner, (s) => s.deadline, (at) => ({ at }), clock, timers).start();
    const first = [...timers.armed.keys()];
    runner.send({ set: 1500 });
    expect([...timers.armed.keys()]).toEqual(first);
    runner.send({ set: null });
    expect(timers.delays).toEqual([]);
    clock.advance(2000);
    runner.send({ set: 1200 });
    expect(timers.delays).toEqual([0]);
    timers.fire();
    expect(runner.state.fired).toEqual([3000]);
    expect(timers.delays).toEqual([]);
  });

  test("送った先が投げても、次の期限を掛け直して止まらない", () => {
    const clock = new VirtualClock(1000);
    const timers = new FakeTimers();
    let deadline = 1500;
    const source = {
      get state() {
        return deadline;
      },
      subscribe: () => () => {},
      send: () => {
        deadline = 2500;
        throw new Error("壊れた");
      },
    };
    new DeadlineScheduler<number, Instant>(source, (d) => d, (at) => at, clock, timers).start();
    clock.advance(500);
    expect(() => timers.fire()).toThrow("壊れた");
    expect(timers.delays).toEqual([1000]);
  });
});
