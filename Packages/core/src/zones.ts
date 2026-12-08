// 時間帯の一覧と絞り込み（Swift 版の AddPersonPanel.filterZones）。

/** OS の時間帯の 1 つ（起動時に OS のアダプタが読む）。 */
export type ZoneInfo = {
  /** IANA の名前（`Asia/Tokyo`）。 */
  readonly id: string;
  /** 略称（`JST`・`GMT+9`）。小文字にして完全一致で探す。 */
  readonly abbreviation: string;
  /** 表示の言語での一般的な名前（`日本標準時`）。 */
  readonly genericName: string;
};

const normalized = (s: string): string => s.toLowerCase().replace(/_/g, " ");
const cityKey = (id: string): string => normalized(id).split("/").pop() ?? "";

/**
 * `query` に合う時間帯。空なら全部（名前順）。空白で区切った語がすべて名前に含まれるか、どれかの語が略称と同じものを残し、
 * 都市名が `query` で始まるものを先に、あとは名前順に並べる（`tokyo` → `Asia/Tokyo` が先頭）。
 */
export function filterZones(query: string, zones: readonly ZoneInfo[]): readonly ZoneInfo[] {
  const q = normalized(query.trim());
  const all = [...zones].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (q === "") return all;
  const words = q.split(" ").filter((w) => w !== "");
  const hits = all.filter((z) => {
    const n = normalized(z.id);
    const abbr = z.abbreviation.toLowerCase();
    return words.every((w) => n.includes(w) || abbr === w);
  });
  const starts = (z: ZoneInfo): boolean => cityKey(z.id).startsWith(q);
  // Array.prototype.sort は安定なので、名前順のまま都市名の先頭一致を前に出す。
  return hits.sort((a, b) => Number(starts(b)) - Number(starts(a)));
}

/** `query` と名前が完全に同じ時間帯（`asia/tokyo`・`America/New York` も）。 */
export function exactZone(query: string, zones: readonly ZoneInfo[]): ZoneInfo | null {
  const q = normalized(query.trim());
  return zones.find((z) => normalized(z.id) === q) ?? null;
}
