import { describe, expect, it } from "vitest";
import { studioText } from "../studio-i18n";
import type { CabinLayout } from "../layout";
import { buildPrintPayload, designRows, type PrintSource } from "./print-payload";
import { proOptionIds } from "./pro-rows";

const group = (id: string, slot: string, options: Array<[string, string, string]>) => ({
  id,
  code: id,
  name: id,
  renderSlot: slot,
  selectionMode: "SINGLE",
  isRequired: true,
  pricingBasis: "FLAT",
  sortOrder: 0,
  options: options.map(([oid, name, nameAr], i) => ({ id: oid, groupId: id, code: oid.toUpperCase(), name, nameAr, sortOrder: i })),
});

const layout: CabinLayout = {
  handrail: { walls: ["BACK"], heightMm: 900 },
  mirror: { wall: "BACK", offsetMm: 200, widthMm: 600, bottomMm: 1000, heightMm: 1000 },
  featurePanel: null,
  skirtingMm: 100,
  walls: { BACK: { optionId: null, split: null, glass: false, panels: { count: 4, widthMm: null, joint: "STEEL_STRIP", jointOptionId: "gold" }, rail: { heightMm: 1000, sizeMm: 80, optionId: null } } },
  featurePanels: [{ wall: "LEFT", offsetMm: 100, widthMm: 300, optionId: "gold", led: true, bottomMm: 900, heightMm: 600, ledEdges: { top: true, bottom: false, sides: true } }],
  extraMirrors: [{ wall: "LEFT", offsetMm: 600, widthMm: 500, bottomMm: 1000, heightMm: 1000 }],
  mirrorStyle: { shape: "ROUNDED", radiusMm: 120, frame: "BRONZE", tint: "GREY" },
  handrailStyle: { profile: "OVAL", diameterMm: 40, optionId: "gold", ends: "ROUNDED", wrapCorners: true },
  ceiling: { lights: { layout: "SPOTS", rows: 3, cols: 2, count: 2, direction: "ALONG_DEPTH", spotDiameterMm: 90 }, frameOptionId: "gold", dropMm: 120 },
  floor: { borderMm: 120, borderOptionId: "granite", pattern: "CHECKER", sillOptionId: "gold" },
  carDoor: { style: "HAIRLINE_ETCHED", vision: { widthMm: 150, heightMm: 600, bottomMm: 1000 }, frameOptionId: null },
  corners: { profile: "STEEL_ANGLE", optionId: "gold" },
  landing: { frame: "PORTAL", frameOptionId: "gold", lop: { style: "TOUCH", side: "LEFT", heightMm: 1000 }, indicator: "DISPLAY", wallOptionId: "oak" },
};

const src = (l: CabinLayout | null): PrintSource => ({
  designName: "Lobby",
  elevatorType: "PASSENGER",
  ratedLoadKg: null,
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ wall: "FRONT", offsetMm: 150, widthMm: 800 }],
  cop: null,
  selections: { w: ["oak"], f: ["marble"] },
  catalog: {
    groups: [
      group("w", "WALL", [["oak", "Oak", "بلوط"], ["gold", "Gold PVD", "ذهبي"]]),
      group("f", "FLOOR", [["marble", "Marble", "رخام"], ["granite", "Black granite", "جرانيت أسود"]]),
    ],
  } as never,
  profile: { name: "Passenger", nameAr: "ركاب", defaults: { doorHeightMm: 2100, opening: "CENTER" }, limits: {} } as never,
  quote: null,
  quoteStale: false,
  sharedPreview: false,
  layout: l,
});

describe("spec sheet: design control v2 rows", () => {
  it("collects every v2 finish id, wall and floor", () => {
    expect(proOptionIds(layout).sort()).toEqual(["gold", "granite", "oak"]);
    expect(proOptionIds(null)).toEqual([]);
  });

  it("names every v2 choice in English, with the finishes by name (the floor border from the floor group)", () => {
    const p = buildPrintPayload(src(layout), { locale: "en", snapshot: null, now: new Date("2026-10-15T10:00:00Z") });
    expect(p.finishNames).toMatchObject({ gold: "Gold PVD", granite: "Black granite", oak: "Oak" });
    const rows = designRows(p, studioText("en"));
    const text = (label: string) => {
      const row = rows.find((r) => r.label === label);
      return row?.value.map((s) => (typeof s === "string" ? s : s.n)).join("");
    };
    expect(text("Back wall · Panels & joints")).toBe("4 panels (275 mm) · Steel strip · Gold PVD");
    expect(text("Back wall · Mid-rail / bumper")).toBe("Centre at 1000 mm · 80 mm · Brushed steel");
    expect(text("Feature panel 1")).toBe("Left · offset 100 · 300 × 600 mm · From floor 900 · Gold PVD · LED: Sides, Top");
    expect(text("Mirror 2")).toBe("Left · 500 × 1000 mm · From floor 1000");
    expect(text("Mirror frame & tint")).toBe("Rounded · R 120 mm · Bronze · Grey");
    expect(text("Handrail style")).toBe("Oval · Ø 40 mm · Rounded · Wrap the corners · Gold PVD");
    expect(text("Light layout")).toBe("Spots 3 × 2 · Ø 90 mm");
    expect(text("Suspended ceiling drop")).toBe("120 mm · clear height 2180 mm");
    expect(text("Border & pattern")).toBe("Border width 120 mm · Checker · Black granite");
    expect(text("Door sill")).toBe("Gold PVD");
    expect(text("Car door")).toBe("Hairline etched · Vision panel 150 × 600 mm · From floor 1000");
    expect(text("Corners")).toBe("Steel angle · Gold PVD");
    expect(text("Door frame at the landing")).toBe("Portal · Gold PVD");
    expect(text("Call buttons (LOP)")).toBe("Touch · Left of the door · 1000 mm");
    expect(text("Above the door")).toBe("Floor display");
    expect(text("Landing wall (preview)")).toBe("Oak (preview — by the building)");
  });

  it("has Arabic rows too, and none for an older layout", () => {
    const p = buildPrintPayload(src(layout), { locale: "ar", snapshot: null });
    const rows = designRows(p, studioText("ar"));
    expect(rows.find((r) => r.label === "إطار الباب من الخارج")?.value.join("")).toContain("ذهبي");
    const older = buildPrintPayload(src({ handrail: { walls: [], heightMm: 900 }, mirror: null, featurePanel: null, skirtingMm: 100 }), { locale: "en", snapshot: null });
    expect(designRows(older, studioText("en"))).toEqual([]);
  });
});
