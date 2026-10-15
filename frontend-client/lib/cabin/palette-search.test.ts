import { describe, expect, it } from "vitest";
import { normalizeSearch, searchPalette, type PaletteEntry } from "./palette-search";

const entries: Array<PaletteEntry<string>> = [
  { id: "t-walls", haystack: "Walls الحيطان tool", rank: 0, data: "tool" },
  { id: "o-walnut", haystack: "Walnut veneer قشرة جوز WALL_MATERIAL الحيطان", rank: 2, data: "option" },
  { id: "o-marble", haystack: "Carrara marble رخام كرارة FLOOR الأرضية veined", rank: 2, data: "option" },
  { id: "s-gold", haystack: "Royal gold ذهبي ملكي style", rank: 1, data: "style" },
];

describe("palette search", () => {
  it("normalises Arabic variants, case and separators", () => {
    expect(normalizeSearch("إضاءة")).toBe("اضاءه");
    expect(normalizeSearch("WALL_MATERIAL")).toBe("wall material");
    expect(normalizeSearch("  Gold  ")).toBe("gold");
    expect(normalizeSearch("مُوصَى")).toBe("موصي");
  });

  it("every word must match; word starts rank higher", () => {
    expect(searchPalette(entries, "wal").map((e) => e.id)).toEqual(["t-walls", "o-walnut"]);
    expect(searchPalette(entries, "marble floor").map((e) => e.id)).toEqual(["o-marble"]);
    expect(searchPalette(entries, "rose")).toEqual([]);
  });

  it("finds Arabic names with or without hamza", () => {
    expect(searchPalette(entries, "ذهبي").map((e) => e.id)).toEqual(["s-gold"]);
    expect(searchPalette(entries, "الارضيه").map((e) => e.id)).toEqual(["o-marble"]);
  });

  it("an empty query lists by rank, up to the limit", () => {
    expect(searchPalette(entries, "", 3).map((e) => e.id)).toEqual(["t-walls", "s-gold", "o-walnut"]);
  });
});
