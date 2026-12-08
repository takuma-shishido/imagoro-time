/**
 * 実行器とスケジューラの中身（docs/DETERMINISM.md「実行器」）。React と本物のタイマーに依らず、受け取った update・効果の
 * 受け手・時計・タイマーを当てるだけにする。アプリの `runtime/` が本物を渡して組み立てる。テストは偽物を渡す。
 */
import type { Clock, Instant } from "./clock";
import type { Step } from "./step";

/** 効果 1 つを動かし、結果のイベントを返す（同期）。結果が無ければ空。 */
export type EffectHandler<Effect, Event> = (effect: Effect) => readonly Event[];

/** 効果の受け手が例外を投げたときに、update に戻すイベントを作る（例外を投げない関数にする）。 */
export type EffectFailure<Effect, Event> = (effect: Effect, error: unknown) => readonly Event[];

/**
 * 状態を 1 か所に持ち、イベントを update に通し、返った効果を動かす。
 *
 * - `send` したイベントは待ち行列の後ろに入り、順に 1 つずつ通す。通している間に `send` されたもの（購読者や効果の受け手から
 *   送られたもの）も後ろに入り、今のイベントが済んでから通す。
 * - 1 つのイベントの効果は出た順に 1 つずつ動かす。効果の結果のイベントは、出た順のまま待ち行列の先頭に入れ、次に待っている
 *   イベントより先に通す（保存先を変えた結果を、同じ処理の中で状態に入れる）。
 * - 効果の受け手が例外を投げたら、その効果は `failed(effect, error)` のイベントにして同じく先頭に入れる。先に動いた効果の
 *   結果は失わない。
 * - 購読者には、状態が変わるたびに 1 回知らせる（変わらなかったイベントでは知らせない）。知らせるのは効果を動かす前。
 * - update・購読者が例外を投げても待ち行列は最後まで流し、流し終えてから最初の例外を投げ直す（詰まらせない）。
 */
export class Runner<State, Event, Effect> {
  private current: State;
  private readonly queue: Event[] = [];
  private running = false;
  private readonly listeners = new Set<() => void>();

  constructor(
    initial: State,
    private readonly update: (state: State, event: Event) => Step<State, Effect>,
    private readonly handle: EffectHandler<Effect, Event>,
    private readonly failed: EffectFailure<Effect, Event>,
  ) {
    this.current = initial;
  }

  get state(): State {
    return this.current;
  }

  /**
   * イベントを通している途中か（購読者・効果の受け手の中から呼ばれたとき true）。途中で `send` したイベントは後ろに並ぶだけで、
   * `send` が返った時点ではまだ通っていない（その直後に読む `state` は送る前のもの）。
   */
  get busy(): boolean {
    return this.running;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  send = (event: Event): void => {
    this.queue.push(event);
    if (this.running) return;
    this.running = true;
    const errors: unknown[] = [];
    try {
      while (this.queue.length > 0) {
        let next: Step<State, Effect>;
        try {
          next = this.update(this.current, this.queue.shift()!);
        } catch (e) {
          errors.push(e);
          continue;
        }
        if (next.state !== this.current) {
          this.current = next.state;
          for (const listener of [...this.listeners]) {
            try {
              listener();
            } catch (e) {
              errors.push(e);
            }
          }
        }
        const results: Event[] = [];
        for (const effect of next.effects) results.push(...this.run(effect));
        this.queue.unshift(...results);
      }
    } finally {
      this.running = false;
    }
    if (errors.length > 0) throw errors[0];
  };

  private run(effect: Effect): readonly Event[] {
    try {
      return this.handle(effect);
    } catch (e) {
      return this.failed(effect, e);
    }
  }
}

/** タイマー（本物は `setTimeout`。実行器の組み立ての根が渡す）。 */
export interface Timers {
  set(ms: number, fire: () => void): unknown;
  clear(handle: unknown): void;
}

/** 状態を持つもの（`Runner`）のうち、スケジューラが使う分。 */
export type Schedulable<State, Event> = {
  readonly state: State;
  subscribe(listener: () => void): () => void;
  send(event: Event): void;
};

/**
 * 状態の一番早い期限（`deadline(state)`）にタイマーを 1 つだけ掛け、来たら `event(今の時刻)` を送る。期限が変わったら
 * 掛け直し、期限が無ければ外す。判断は update に書き、ここは当てるだけ。
 */
export class DeadlineScheduler<State, Event> {
  private armedAt: Instant | null = null;
  private handle: unknown = null;
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly source: Schedulable<State, Event>,
    private readonly deadline: (state: State) => Instant | null,
    private readonly event: (at: Instant) => Event,
    private readonly clock: Clock,
    private readonly timers: Timers,
  ) {}

  /** 購読して掛け始める。戻り値で止める。 */
  start(): () => void {
    this.unsubscribe ??= this.source.subscribe(this.arm);
    this.arm();
    return () => this.stop();
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.disarm();
  }

  private disarm(): void {
    if (this.handle !== null) this.timers.clear(this.handle);
    this.handle = null;
    this.armedAt = null;
  }

  private readonly arm = (): void => {
    const at = this.deadline(this.source.state);
    if (at === this.armedAt && (at === null || this.handle !== null)) return;
    this.disarm();
    if (at === null) return;
    this.armedAt = at;
    this.handle = this.timers.set(Math.max(0, at - this.clock.now()), this.fire);
  };

  private readonly fire = (): void => {
    this.handle = null;
    this.armedAt = null;
    try {
      this.source.send(this.event(this.clock.now()));
    } finally {
      // 送った先が投げても、次の期限を掛け直す（止まらない）。
      if (this.unsubscribe) this.arm();
    }
  };
}
