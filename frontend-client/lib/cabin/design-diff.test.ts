import { describe, expect, it } from "vitest";
import { diffDesigns, type DiffDesign } from "./design-diff";
import type { CabinCatalog } from "./types";

const catalog: CabinCatalog = {
  groups: [
    {
      id: "g-wall",
      code: "WALL_MATERIAL",
      name: "Walls",
      nameAr: "الحيطان",
      pricingBasis: "FLAT",
      selectionMode: "SINGLE",
      isRequired: true,
      sortOrder: 0,
      options: [
        { id: "steel", groupId: "g-wall", code: "S", name: "Brushed steel", nameAr: "ستانلس", sortOrder: 0 },
        { id: "oak", groupId: "g-wall", code: "O", name: "Oak", nameAr: "بلوط", sortOrder: 1 },
      ],
    },
  ],
};

const base: DiffDesign = {
  name: "Lobby",
  elevatorType: "PASSENGER",
  ratedLoadKg: null,
  widthMm: 1100,
  depthMm: 1400,
  heightMm: 2300,
  doorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 800 }],
  copPlacement: { wall: "FRONT", offsetMm: 1050 },
  layout: null,
  optionIds: ["steel"],
};

describe("diffDesigns", () => {
  it("no differences for the same design", () => {
    expect(diffDesigns(base, structuredClone(base), catalog)).toEqual([]);
  });

  it("lists size, load, finish, doors and name changes with readable values", () => {
    const current: DiffDesign = {
      ...base,
      name: "Lobby v2",
      widthMm: 1200,
      ratedLoadKg: 800,
      optionIds: ["oak"],
      doorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 900 }],
    };
    const diff = diffDesigns(base, current, catalog);
    const byKey = Object.fromEntries(diff.map((d) => [d.key, d]));
    expect(Object.keys(byKey)).toEqual(["name", "size", "load", "doors", "group:g-wall"]);
    expect(byKey.size.before.en).toBe("1100 × 1400 × 2300");
    expect(byKey.size.after.en).toBe("1200 × 1400 × 2300");
    expect(byKey.load.before.ar).toBe("تلقائي");
    expect(byKey["group:g-wall"].label.ar).toBe("الحيطان");
    expect(byKey["group:g-wall"].before.ar).toBe("ستانلس");
    expect(byKey["group:g-wall"].after.en).toBe("Oak");
    expect(byKey.doors.after.en).toContain("900 mm");
  });

  it("reports per-wall treatments, lighting, panel details and fixtures", () => {
    const current: DiffDesign = {
      ...base,
      layout: {
        handrail: { walls: ["LEFT"], heightMm: 900 },
        mirror: { wall: "BACK", offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
        featurePanel: null,
        skirtingMm: 100,
        walls: { BACK: { optionId: "oak", split: { heightMm: 1000, lowerOptionId: "steel" }, glass: false }, LEFT: { optionId: null, split: null, glass: true } },
        lighting: { temperature: "WARM", brightness: 70, cove: true },
        cop: { buttons: "SQUARE", display: "TFT", braille: true },
      },
    };
    const diff = diffDesigns(base, current, catalog);
    const byKey = Object.fromEntries(diff.map((d) => [d.key, d]));
    expect(byKey["wall:BACK"].after.en).toBe("Oak over Brushed steel (1000 mm)");
    expect(byKey["wall:LEFT"].after.ar).toBe("زجاج بانورامي");
    expect(byKey.lighting.after.en).toBe("3000K · 70% · cove");
    expect(byKey.copDetails.after.en).toBe("SQUARE · TFT · Braille");
    expect(byKey.handrail.after.en).toBe("left · 900 mm");
    expect(byKey.mirror.after.en).toBe("back 700 mm");
    expect(byKey.skirting.before.en).toBe("—");
  });

  it("an unknown option id still shows (as its id)", () => {
    const diff = diffDesigns(base, { ...base, layout: { handrail: { walls: [], heightMm: 900 }, mirror: null, featurePanel: null, skirtingMm: 100, doorFinishOptionId: "gone" } }, catalog);
    expect(diff.find((d) => d.key === "doorFinish")?.after.en).toBe("gone");
  });
});
