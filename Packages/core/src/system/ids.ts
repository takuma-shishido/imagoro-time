import type { IdSource, UUID } from "../foundation/id";

/** UUID v4（大文字）。Hermes には `crypto` が無いので `Math.random` で作る（人の ID に使うだけで、秘密には使わない）。 */
function newUUID(): UUID {
  const hex = "0123456789ABCDEF";
  let out = "";
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += "-";
    else if (i === 14) out += "4";
    else if (i === 19) out += hex[8 + Math.floor(Math.random() * 4)];
    else out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

/** 端末の乱数で作る UUID。アプリの組み立ての根（apps/desktop/src/runtime）で渡す。 */
export const systemIds: IdSource = { next: newUUID };
