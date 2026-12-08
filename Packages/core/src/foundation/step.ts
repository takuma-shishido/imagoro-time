/**
 * update の戻り値（docs/DETERMINISM.md「名前」）。次の状態と、実行器に動かしてもらう効果の列。
 * 状態・イベント・効果はどれも JSON にできる値（クラスのインスタンスや関数を持たない）。
 */
export type Step<State, Effect> = {
  readonly state: State;
  readonly effects: readonly Effect[];
};

/** `Step` を作る（効果なしなら `effects` を省く）。 */
export function step<State, Effect>(state: State, effects: readonly Effect[] = []): Step<State, Effect> {
  return { state, effects };
}

/** イベントの列を 1 つずつ update に通した記録の 1 段。 */
export type Trace<State, Event, Effect> = {
  readonly event: Event;
  readonly state: State;
  readonly effects: readonly Effect[];
};

/** `foldEvents` の結果。最後の状態、全部の効果（出た順）、段ごとの記録。 */
export type Folded<State, Event, Effect> = {
  readonly state: State;
  readonly effects: readonly Effect[];
  readonly trace: readonly Trace<State, Event, Effect>[];
};

/** 初期状態にイベントの列を順に通す（効果は動かさずに集める）。同じ初期状態とイベントの列からは、いつも同じ結果になる。 */
export function foldEvents<State, Event, Effect>(
  update: (state: State, event: Event) => Step<State, Effect>,
  initial: State,
  events: readonly Event[],
): Folded<State, Event, Effect> {
  let state = initial;
  const effects: Effect[] = [];
  const trace: Trace<State, Event, Effect>[] = [];
  for (const event of events) {
    const next = update(state, event);
    state = next.state;
    effects.push(...next.effects);
    trace.push({ event, state, effects: next.effects });
  }
  return { state, effects, trace };
}
