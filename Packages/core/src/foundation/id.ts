/** UUID（v4、大文字。Swift 版の `UUID().uuidString` と同じ形。people.json の `id`）。 */
export type UUID = string;

/** 新しい ID。本物は組み立ての根が渡し、テストは `sequentialIds()`。 */
export interface IdSource {
  next(): UUID;
}

/** 1 から数える連番の ID。形は UUID のまま（`00000000-0000-4000-8000-000000000001`）。 */
export function sequentialIds(start = 1): IdSource {
  let n = start;
  return {
    next: () => `00000000-0000-4000-8000-${(n++).toString(16).toUpperCase().padStart(12, "0")}`,
  };
}
