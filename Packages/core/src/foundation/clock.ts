/** 時刻。1970-01-01T00:00:00Z からのミリ秒。 */
export type Instant = number;

/** 今の時刻。本物は `systemClock`（`system/clock.ts`）、テストは `fixedClock`・`VirtualClock`・`steppingClock`。 */
export interface Clock {
  now(): Instant;
}

/** いつも `at` を返す時計。 */
export function fixedClock(at: Instant): Clock {
  return { now: () => at };
}

/** `advance(ms)` で進める（`set(at)` で合わせ直す）まで止まっている時計。時間の経過を待たずに確かめる。 */
export class VirtualClock implements Clock {
  constructor(private current: Instant) {}

  now(): Instant {
    return this.current;
  }

  /** `ms` ミリ秒進める（負の値は受け付けない）。 */
  advance(ms: number): void {
    if (!(ms >= 0)) throw new RangeError(`VirtualClock は戻せない（${ms}）`);
    this.current += ms;
  }

  /** 端末の時刻を合わせ直したときのように、`at` にする（戻してもよい）。 */
  set(at: Instant): void {
    this.current = at;
  }
}

/** 読むたびに `step` ミリ秒進む時計。1 つの操作で時計を 1 回だけ読むことを確かめる。1 回目は `start`。 */
export function steppingClock(start: Instant, step = 1): Clock {
  let next = start;
  return {
    now: () => {
      const value = next;
      next += step;
      return value;
    },
  };
}
