import type { Timers } from "@imagoro/core";

/** 本物のタイマー。掛けるのはスケジューラだけ（docs/DETERMINISM.md）。 */
export const systemTimers: Timers = {
  set: (ms, fire) => setTimeout(fire, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
