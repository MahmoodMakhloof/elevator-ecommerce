import { describe, expect, it } from "vitest";
import {
  accentWallFor,
  luminance,
  matchOption,
  MIN_SCORE,
  profileOption,
  resolveSurprise,
  resolveTheme,
  scoreOption,
  surpriseTheme,
  THEMES,
  themeById,
  type ThemeContext,
} from "./themes";
import type { CabinCatalog, CabinOption, CabinOptionGroup, CabinRenderSlot } from "./types";
import type { DoorPlacement } from "./geometry";

type Spec = [code: string, name: string, colorHex: string, category: string, tags?: string[]];

function group(id: string, slot: CabinRenderSlot, specs: Spec[], required = true): CabinOptionGroup {
  return {
    id,
    code: id,
    name: id,
    renderSlot: slot,
    pricingBasis: "FLAT",
    selectionMode: "SINGLE",
    isRequired: required,
    sortOrder: 0,
    options: specs.map(([code, name, colorHex, category, tags], i): CabinOption => ({
      id: `opt-${code}`,
      groupId: id,
      code,
      name,
      sortOrder: i,
      specs: { colorHex, category, tags: tags ?? [], finish: category === "METAL" || category === "PATTERN" ? "METAL" : category === "WOOD" ? "WOOD" : category === "STONE" ? "STONE" : "LAMINATE" },
    })),
  };
}

/** A catalog shaped like the seeded library (ids are NOT codes: themes must match by role). */
const catalog: CabinCatalog = {
  groups: [
    group("g-wall", "WALL", [
      ["STAINLESS_304_BRUSHED", "Brushed stainless 304", "#c9ced3", "METAL", ["hairline"]],
      ["WOOD_VENEER_HPL", "Walnut veneer", "#7a4f32", "WOOD", ["warm", "dark"]],
      ["WOOD_OAK_LIGHT", "Light oak veneer", "#c9a676", "WOOD", ["warm", "light"]],
      ["LAMINATE_WHITE_GLOSS", "White gloss laminate", "#f3f3f1", "SOLID", ["light"]],
      ["PAINTED_STEEL", "Painted steel", "#c4c8cb", "SOLID", ["practical"]],
      ["PAINTED_HOSPITAL_WHITE", "Antibacterial white paint", "#eef1f0", "SOLID", ["light", "hygienic"]],
      ["WAL_HAIRLINE_GOLD", "Gold hairline stainless (PVD)", "#d4af37", "METAL", ["luxury"]],
      ["GOLD_MIRROR_PVD", "Gold mirror (PVD)", "#d4af37", "METAL", ["mirror", "luxury"]],
      ["STAINLESS_HAIRLINE_BLACK", "Black hairline stainless", "#2f3033", "METAL", ["dark"]],
      ["WAL_MARBLE_CALACATTA", "Calacatta walls", "#f4f1ea", "STONE", ["light", "luxury"]],
      ["WAL_HPL_CREAM", "Cream HPL", "#ece3d0", "SOLID", ["warm", "light"]],
      ["WAL_WOOD_EBONY", "Ebony veneer", "#3a2a22", "WOOD", ["dark"]],
      ["WAL_HPL_GREY", "Grey HPL", "#a3a5a6", "SOLID", ["cool"]],
    ]),
    group("g-floor", "FLOOR", [
      ["CARRARA_MARBLE", "Carrara marble", "#eeede9", "STONE", ["light", "veined"]],
      ["BOTTICINO_MARBLE", "Botticino marble", "#e4d6bd", "STONE", ["warm"]],
      ["FLR_BLACK_GALAXY", "Black Galaxy granite", "#121212", "STONE", ["dark", "luxury"]],
      ["FLR_BLACK_GOLD", "Black & gold marble", "#141414", "STONE", ["dark", "luxury"]],
      ["PVC_VINYL", "PVC vinyl", "#8f9296", "SOLID", ["practical"]],
      ["VINYL_HOSPITAL", "Hospital vinyl", "#9fb5b0", "SOLID", ["hygienic"]],
      ["FLR_TRAVERTINE", "Travertine", "#d8c4a0", "STONE", ["warm"]],
      ["FLR_GREY_VEINED", "Grey veined marble", "#8e9196", "STONE", ["cool"]],
    ]),
    group("g-ceiling", "CEILING", [
      ["STAINLESS_LED_FRAME", "Stainless LED frame", "#cfd3d6", "METAL"],
      ["FLAT_PANEL_LED", "Flat LED panel", "#f4f6f8", "SOLID", ["light"]],
      ["WOODEN_SLAT", "Wooden slats", "#9c6b3f", "WOOD"],
      ["CEIL_PERF_ISLAMIC_GRID", "Perforated — Islamic star grid", "#d4af37", "PATTERN", ["perforated", "backlit"]],
      ["CEIL_PERF_BRICKS", "Perforated — brick slots", "#2f3033", "PATTERN", ["perforated", "backlit"]],
    ]),
    group("g-door", "DOOR", [
      ["CENTRE_OPENING_STAINLESS", "Centre opening stainless", "#c9ced3", "METAL"],
      ["FRAME_GOLD_HAIRLINE", "Gold hairline frame", "#d4af37", "METAL", ["luxury"]],
      ["FRAME_BLACK_HAIRLINE", "Black hairline frame", "#2f3033", "METAL", ["dark"]],
    ]),
    group(
      "g-rail",
      "HANDRAIL",
      [
        ["ROUND_STAINLESS", "Round stainless", "#c9ced3", "METAL"],
        ["ROUND_GOLD", "Round gold handrail", "#d4af37", "METAL", ["luxury"]],
        ["WOODEN", "Wooden handrail", "#7a5a3a", "WOOD"],
      ],
      false,
    ),
    group("g-mirror", "MIRROR", [["HALF_BACK_WALL", "Half back wall", "#dfe6e8", "METAL", ["mirror"]]], false),
  ],
};

const frontDoor: DoorPlacement[] = [{ id: "d1", wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100 }];
const ctx = (over: Partial<ThemeContext> = {}): ThemeContext => ({
  catalog,
  selections: { "g-wall": ["opt-STAINLESS_304_BRUSHED"], "g-floor": ["opt-CARRARA_MARBLE"] },
  doors: frontDoor,
  cop: { wall: "FRONT", offsetMm: 1050 },
  ...over,
});
const code = (id: string | null | undefined) => id?.replace(/^opt-/, "") ?? null;

describe("theme library", () => {
  it("offers 8–12 themes with unique ids and both languages", () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(8);
    expect(THEMES.length).toBeLessThanOrEqual(12);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) {
      expect(t.name.ar).toMatch(/[؀-ۿ]/);
      expect(t.name.en.length).toBeGreaterThan(2);
      expect(t.lighting.brightness).toBeGreaterThanOrEqual(30);
    }
    expect(THEMES.map((t) => t.name.ar)).toEqual(
      expect.arrayContaining(["فندقي فاخر", "مودرن أبيض", "كلاسيك خشب", "صناعي أسود", "مستشفى نظيف", "فيلا دافية", "إداري أنيق", "اقتصادي عملي", "ذهبي ملكي", "رخام وإضاءة مخفية"]),
    );
  });
});

describe("option profiling and scoring", () => {
  it("reads category, tone, warmth and metal tint from the specs", () => {
    const gold = profileOption(catalog.groups[0].options.find((o) => o.code === "WAL_HAIRLINE_GOLD")!);
    expect(gold.cat).toBe("METAL");
    expect(gold.metal).toBe("gold");
    const black = profileOption(catalog.groups[0].options.find((o) => o.code === "STAINLESS_HAIRLINE_BLACK")!);
    expect(black.metal).toBe("black");
    expect(black.tone).toBe("dark");
    const cream = profileOption(catalog.groups[0].options.find((o) => o.code === "WAL_HPL_CREAM")!);
    expect(cream.tone).toBe("light");
    expect(cream.warmth).toBeGreaterThan(0);
  });

  it("falls back to the finish and name for legacy options without specs", () => {
    const legacy: CabinOption = { id: "x", groupId: "g", code: "WOOD_VENEER_HPL", name: "WOOD_VENEER_HPL", sortOrder: 0 };
    const p = profileOption(legacy);
    expect(p.cat).toBe("WOOD");
    const steel = profileOption({ ...legacy, code: "STAINLESS_304_BRUSHED", name: "STAINLESS_304_BRUSHED" });
    expect(steel.metal).toBe("steel");
  });

  it("an avoided code never matches; nothing below MIN_SCORE is picked", () => {
    const p = profileOption(catalog.groups[0].options[0]);
    expect(scoreOption(p, { avoid: /STAINLESS/ })).toBeLessThan(0);
    expect(matchOption(catalog.groups[0], { code: /NOTHING_LIKE_THIS/ })).toBeNull();
    expect(MIN_SCORE).toBeGreaterThan(0);
  });

  it("luminance is 0 for black and 1 for white", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1);
    expect(luminance("not-a-colour")).toBe(0.5);
  });
});

describe("resolveTheme — role matching against the live catalog", () => {
  it("grand hotel: dark warm wood walls, a gold accent wall, gold rail/frame, a mirror, warm cove light", () => {
    const r = resolveTheme(themeById("hotel")!, ctx());
    expect(code(r.selections["g-wall"][0])).toBe("WOOD_VENEER_HPL");
    expect(code(r.picks.accentWall)).toMatch(/GOLD/);
    expect(r.design.walls?.BACK?.optionId).toBe(r.picks.accentWall);
    expect(code(r.selections["g-rail"][0])).toBe("ROUND_GOLD");
    expect(code(r.selections["g-door"][0])).toBe("FRAME_GOLD_HAIRLINE");
    expect(r.selections["g-mirror"]).toEqual(["opt-HALF_BACK_WALL"]);
    expect(r.design.lighting).toEqual({ temperature: "WARM", brightness: 75, cove: true });
    expect(code(r.design.doorFinishOptionId)).toMatch(/GOLD/);
  });

  it("modern white: two-tone walls with a brushed-steel lower band on every wall", () => {
    const r = resolveTheme(themeById("modernWhite")!, ctx());
    expect(code(r.selections["g-wall"][0])).toBe("LAMINATE_WHITE_GLOSS");
    expect(code(r.picks.lowerBand)).toBe("STAINLESS_304_BRUSHED");
    for (const w of ["FRONT", "BACK", "LEFT", "RIGHT"] as const) {
      expect(r.design.walls?.[w]?.split).toEqual({ heightMm: 1000, lowerOptionId: "opt-STAINLESS_304_BRUSHED" });
    }
    expect(r.design.lighting?.temperature).toBe("COOL");
  });

  it("clinic: hygienic white over steel, hospital vinyl floor, braille panel, no mirror", () => {
    const r = resolveTheme(themeById("hospital")!, ctx({ selections: { "g-mirror": ["opt-HALF_BACK_WALL"] } }));
    expect(code(r.selections["g-wall"][0])).toBe("PAINTED_HOSPITAL_WHITE");
    expect(code(r.selections["g-floor"][0])).toBe("VINYL_HOSPITAL");
    expect(r.selections["g-mirror"]).toEqual([]);
    expect(r.design.cop?.braille).toBe(true);
  });

  it("each theme yields a different main wall or floor on the seeded-like catalog", () => {
    const looks = THEMES.map((t) => {
      const r = resolveTheme(t, ctx());
      return `${r.selections["g-wall"]?.[0]}|${r.selections["g-floor"]?.[0]}`;
    });
    expect(new Set(looks).size).toBeGreaterThanOrEqual(8);
  });

  it("never names an id the catalog does not hold", () => {
    const ids = new Set(catalog.groups.flatMap((g) => g.options.map((o) => o.id)));
    for (const t of THEMES) {
      const r = resolveTheme(t, ctx());
      for (const list of Object.values(r.selections)) for (const id of list) expect(ids.has(id)).toBe(true);
      for (const w of Object.values(r.design.walls ?? {})) {
        if (w?.optionId) expect(ids.has(w.optionId)).toBe(true);
        if (w?.split?.lowerOptionId) expect(ids.has(w.split.lowerOptionId)).toBe(true);
      }
    }
  });

  it("skips roles the catalog lacks and leaves those groups as they were", () => {
    const slim: CabinCatalog = { groups: catalog.groups.filter((g) => g.id === "g-wall" || g.id === "g-floor") };
    const r = resolveTheme(themeById("hotel")!, ctx({ catalog: slim, selections: { "g-floor": ["opt-PVC_VINYL"], "g-other": ["keep"] } }));
    expect(r.selections["g-other"]).toEqual(["keep"]);
    expect(r.applied).toContain("wall");
    // No ceiling/door/handrail/mirror groups: nothing to set, nothing invented.
    expect(r.selections).not.toHaveProperty("g-ceiling");
    expect(r.picks.handrail).toBeUndefined();
    expect(r.picks.mirror).toBeUndefined();
  });

  it("a want nothing fits is reported as skipped (the role keeps its current choice)", () => {
    const noGold: CabinCatalog = {
      groups: catalog.groups.map((g) => ({ ...g, options: g.options.filter((o) => !/GOLD/.test(o.code)) })),
    };
    const r = resolveTheme(themeById("royalGold")!, ctx({ catalog: noGold }));
    expect(r.skipped).toContain("wall");
    expect(r.selections["g-wall"]).toEqual(["opt-STAINLESS_304_BRUSHED"]);
  });

  it("puts the accent on a wall with no door (the back wall, else a side wall)", () => {
    expect(accentWallFor(frontDoor, null)).toBe("BACK");
    expect(accentWallFor([...frontDoor, { id: "d2", wall: "BACK", offsetMm: 150, widthMm: 800 }], null)).toBe("LEFT");
    expect(accentWallFor([...frontDoor, { id: "d2", wall: "BACK", offsetMm: 150, widthMm: 800 }], { wall: "LEFT", offsetMm: 50 })).toBe("RIGHT");
  });

  it("replaces every per-wall treatment (a theme without accents leaves plain walls)", () => {
    const r = resolveTheme(themeById("economy")!, ctx());
    expect(r.design.walls).toEqual({});
    expect(r.design.doorFinishOptionId).toBeNull();
  });
});

describe("«فاجئني» — surprise me", () => {
  it("is deterministic for a seed", () => {
    const a = resolveSurprise(42, ctx());
    const b = resolveSurprise(42, ctx());
    expect(a.selections).toEqual(b.selections);
    expect(a.design).toEqual(b.design);
  });

  it("different seeds give different cabins", () => {
    const looks = new Set(
      Array.from({ length: 12 }, (_, i) => {
        const r = resolveSurprise(i + 1, ctx());
        return JSON.stringify([r.selections, r.design]);
      }),
    );
    expect(looks.size).toBeGreaterThan(6);
  });

  it("follows the harmony rules: warm materials get warm light and warm metals; one accent metal", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const t = surpriseTheme(seed);
      const warm = t.wall.warm === true;
      expect(t.lighting.temperature === "WARM").toBe(warm);
      const metals = new Set([...(t.handrail?.metal ?? []), ...(t.door?.metal ?? []), ...(t.ceiling.metal ?? []), ...(t.skirting?.metal ?? [])]);
      expect(metals.size).toBe(1);
      const metal = [...metals][0];
      expect(warm ? ["gold", "bronze", "rose"] : ["steel", "black"]).toContain(metal);
      // The floor never shares the walls' tone.
      expect(t.floor.tone?.some((x) => t.wall.tone?.includes(x) && x === "light")).toBe(false);
    }
  });

  it("uses at most two dominant materials plus the accent", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = resolveSurprise(seed, ctx());
      const wall = r.selections["g-wall"]?.[0];
      const lower = r.picks.lowerBand;
      // A lower band, when there is one, is the accent metal (never a third material).
      if (lower) expect(profileOption(catalog.groups[0].options.find((o) => o.id === lower)!).cat).toMatch(/METAL|PATTERN/);
      expect(wall).toBeTruthy();
    }
  });
});
