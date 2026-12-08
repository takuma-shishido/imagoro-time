// people.json の読み書き・マーク・時間帯の絞り込み・文言。
import { describe, expect, test } from "bun:test";
import { chooseLocale, languages, text } from "../src/l10n";
import { avatarOf, cityOf, parsePeople, PeopleFileError, serializePeople, textMark } from "../src/people";
import { exactZone, filterZones, type ZoneInfo } from "../src/zones";

/** Swift 版（JSONEncoder の prettyPrinted・sortedKeys）が書いた people.json。 */
const swiftFile = `[
  {
    "emoji" : "🇬🇧",
    "id" : "6B0F8E4C-1D2A-4C3B-9E8F-0A1B2C3D4E5F",
    "name" : "Alice",
    "timeZoneID" : "Europe\\/London"
  },
  {
    "emoji" : "",
    "iconFile" : "0C1D2E3F-4A5B-4C6D-8E7F-901A2B3C4D5E.png",
    "id" : "0C1D2E3F-4A5B-4C6D-8E7F-901A2B3C4D5E",
    "name" : "Bob",
    "timeZoneID" : "America\\/New_York"
  }
]`;

describe("people.json", () => {
  test("Swift 版の書いたファイルを読む（iconFile の省略・\\/）", () => {
    expect(parsePeople(swiftFile)).toEqual([
      { id: "6B0F8E4C-1D2A-4C3B-9E8F-0A1B2C3D4E5F", name: "Alice", timeZoneID: "Europe/London", emoji: "🇬🇧", iconFile: null },
      {
        id: "0C1D2E3F-4A5B-4C6D-8E7F-901A2B3C4D5E",
        name: "Bob",
        timeZoneID: "America/New_York",
        emoji: "",
        iconFile: "0C1D2E3F-4A5B-4C6D-8E7F-901A2B3C4D5E.png",
      },
    ]);
  });

  test("書いて読み直すと同じ。キーは名前順で iconFile は無ければ省く", () => {
    const people = parsePeople(swiftFile);
    const json = serializePeople(people);
    expect(parsePeople(json)).toEqual(people);
    expect(Object.keys(JSON.parse(json)[0])).toEqual(["emoji", "id", "name", "timeZoneID"]);
    expect(Object.keys(JSON.parse(json)[1])).toEqual(["emoji", "iconFile", "id", "name", "timeZoneID"]);
  });

  test.each([
    ["JSON でない", "{"],
    ["配列でない", "{}"],
    ["id が無い", `[{"name":"A","timeZoneID":"UTC","emoji":""}]`],
    ["emoji が無い（Swift 版も読めない）", `[{"id":"X","name":"A","timeZoneID":"UTC"}]`],
    ["知らない時間帯", `[{"id":"X","name":"A","timeZoneID":"Mars/Olympus","emoji":""}]`],
    ["iconFile が数", `[{"id":"X","name":"A","timeZoneID":"UTC","emoji":"","iconFile":1}]`],
  ])("読めないもの: %s", (_, json) => {
    expect(() => parsePeople(json)).toThrow(PeopleFileError);
  });
});

describe("マーク", () => {
  test("絵文字 → 名前の頭文字（大文字）", () => {
    expect(textMark({ name: "alice", emoji: " " })).toBe("A");
    expect(textMark({ name: "alice", emoji: "🇬🇧" })).toBe("🇬🇧");
    expect(textMark({ name: "", emoji: "" })).toBe("");
  });

  test("画像 → 絵文字（丸なし）→ 頭文字（色の丸）", () => {
    expect(avatarOf({ name: "A", emoji: "🐱", iconFile: "x.png" })).toEqual({ kind: "image", file: "x.png" });
    expect(avatarOf({ name: "A", emoji: "🐱", iconFile: null })).toEqual({ kind: "emoji", text: "🐱" });
    expect(avatarOf({ name: "A", emoji: "☀️", iconFile: null })).toEqual({ kind: "emoji", text: "☀️" });
    expect(avatarOf({ name: "Bob", emoji: "", iconFile: null })).toEqual({ kind: "initial", text: "B", color: "systemIndigo" });
    expect(avatarOf({ name: "Bob", emoji: "X", iconFile: null }).kind).toBe("initial");
  });

  test("都市名", () => {
    expect(cityOf("America/New_York")).toBe("New York");
    expect(cityOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(cityOf("UTC")).toBe("UTC");
  });
});

const zones: ZoneInfo[] = [
  { id: "Europe/London", abbreviation: "GMT", genericName: "" },
  { id: "Asia/Tokyo", abbreviation: "JST", genericName: "" },
  { id: "America/New_York", abbreviation: "EST", genericName: "" },
  { id: "Africa/Dakar", abbreviation: "GMT", genericName: "" },
  { id: "Asia/Tokyo_Like", abbreviation: "GMT+9", genericName: "" },
  { id: "America/Tortola", abbreviation: "AST", genericName: "" },
];
const ids = (q: string): string[] => filterZones(q, zones).map((z) => z.id);

describe("時間帯の絞り込み（Swift 版の filterZones）", () => {
  test("空なら全部を名前順", () => {
    expect(ids("  ")).toEqual(["Africa/Dakar", "America/New_York", "America/Tortola", "Asia/Tokyo", "Asia/Tokyo_Like", "Europe/London"]);
  });

  test("大文字小文字と _ を区別せず部分一致、都市名の先頭一致を先に", () => {
    expect(ids("to")).toEqual(["America/Tortola", "Asia/Tokyo", "Asia/Tokyo_Like"]);
    expect(ids("new york")).toEqual(["America/New_York"]);
    expect(ids("TOKYO")).toEqual(["Asia/Tokyo", "Asia/Tokyo_Like"]);
  });

  test("略称は完全一致", () => {
    expect(ids("gmt")).toEqual(["Africa/Dakar", "Europe/London"]);
    expect(ids("js")).toEqual([]);
  });

  test("名前が完全に同じなら確定に使う", () => {
    expect(exactZone("asia/tokyo", zones)?.id).toBe("Asia/Tokyo");
    expect(exactZone("america/new york", zones)?.id).toBe("America/New_York");
    expect(exactZone("tokyo", zones)).toBeNull();
  });
});

describe("文言", () => {
  test("どの言語もすべてのキーを持つ", () => {
    for (const l of languages) expect(text(l, "addPerson").length).toBeGreaterThan(0);
  });

  test("言語は優先言語の先頭から表にあるもの。書式は端末のロケール", () => {
    expect(chooseLocale(["fr-FR", "ja-JP"], "fr-FR", null)).toEqual({ language: "ja", locale: "fr-FR" });
    expect(chooseLocale(["zh-Hant-TW"], "zh-Hant-TW", null).language).toBe("zh-Hant");
    expect(chooseLocale(["zh-HK"], "zh-HK", null).language).toBe("zh-Hant");
    expect(chooseLocale(["zh-Hans-CN"], "zh-Hans-CN", null).language).toBe("zh-Hans");
    expect(chooseLocale(["fr"], "fr-FR", null)).toEqual({ language: "en", locale: "fr-FR" });
  });

  test("IMAGORO_LANG は言語も書式も上書きする", () => {
    expect(chooseLocale(["ja-JP"], "ja-JP", "ko")).toEqual({ language: "ko", locale: "ko" });
    expect(chooseLocale(["ja-JP"], "ja-JP", "de_DE")).toEqual({ language: "en", locale: "de-DE" });
  });

  test("%@ を置き換える", () => {
    expect(text("ja", "editPerson", "Alice")).toBe("Alice を編集");
  });
});
