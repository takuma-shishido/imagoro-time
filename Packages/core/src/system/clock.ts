import type { Clock } from "../foundation/clock";

/** 端末の時計。アプリの組み立ての根（apps/desktop/src/runtime）で渡す。 */
export const systemClock: Clock = { now: () => Date.now() };
