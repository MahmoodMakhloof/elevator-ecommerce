import { describe, expect, it } from "vitest";
import {
  PRINT_STORAGE_KEY,
  buildPrintPayload,
  checkRows,
  designRows,
  drawingInputOf,
  isoDate,
  printHref,
  readPrintPayload,
  specRows,
  storePrintPayload,
  type PrintSource,
  type Seg,
} from "./print-payload";
import { studioText } from "../studio-i18n";
import { FALLBACK_PROFILE } from "@/lib/store/cabinDesign.store";
import type { CabinCatalog, CabinOptionGroup } from "../types";

const group = (id: string, code: string, sortOrder: number, extra: Partial<CabinOptionGroup> = {}): CabinOptionGroup => ({
  id,
  code,
  name: `${code} en`,
  nameAr: `${code} ar`,
  pricingBasis: "FLAT",
  selectionMode: "SINGLE",
  isRequired: true,
  sortOrder,
  options: [
    { id: `${id}-1`, groupId: id, code: "A", name: `${code} option`, nameAr: `${code} خيار`, sortOrder: 0 },
  ],
  ...extra,
});

const catalog: CabinCatalog = {
  groups: [group("g-wall", "WALL_MATERIAL", 2, { renderSlot: "WALL" }), group("g-cop", "CONTROL_PANEL", 1)],
};

const source = (over: Partial<PrintSource> = {}): PrintSource => ({
  designName: "  Tower A car  ",
  elevatorType: "PASSENGER",
  ratedLoadKg: 630,
  dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
  doors: [{ wall: "FRONT", offsetMm: 150, widthMm: 800 }],
  cop: { wall: "FRONT", offsetMm: 980 },
  selections: { "g-wall": ["g-wall-1"], "g-cop": ["g-cop-1"], "g-gone": ["x"] },
  catalog,
  profile: FALLBACK_PROFILE,
  quote: {
    currency: "EGP",
    total: 250000,
    baseAmount: 200000,
    lines: [{ optionId: "g-wall-1", groupCode: "WALL_MATERIAL", groupName: "Walls", optionName: "Steel", amount: 50000 }],
    estimatedLeadTimeDays: 30,
    dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
    doorCount: 1,
  },
  quoteStale: false,
  sharedPreview: false,
  ...over,
});

const text = (segs: Seg[]) => segs.map((s) => (typeof s === "string" ? s : s.n)).join("");

describe("buildPrintPayload", () => {
  it("resolves door defaults, trims the name and orders options by catalog order", () => {
    const p = buildPrintPayload(source(), { locale: "en", snapshot: "data:image/png;base64,xx", now: new Date(2026, 8, 27) });
    expect(p.name).toBe("Tower A car");
    expect(p.doors[0]).toEqual({
      wall: "FRONT",
      offsetMm: 150,
      widthMm: 800,
      heightMm: FALLBACK_PROFILE.defaults.doorHeightMm,
      opening: FALLBACK_PROFILE.defaults.opening,
    });
    expect(p.optionIds).toEqual(["g-cop-1", "g-wall-1"]); // unknown group dropped
    expect(p.options.map((o) => o.group)).toEqual(["CONTROL_PANEL en", "WALL_MATERIAL en"]);
    expect(p.options[0].isCop).toBe(true);
    expect(p.options[1].isCop).toBe(false);
    expect(p.typeNameEn).toBe(FALLBACK_PROFILE.name);
    expect(p.snapshot).toContain("data:image/png");
  });

  it("names groups and options in Arabic for an Arabic export", () => {
    const p = buildPrintPayload(source(), { locale: "ar", snapshot: null });
    expect(p.options[0]).toMatchObject({ group: "CONTROL_PANEL ar", option: "CONTROL_PANEL خيار" });
    expect(p.typeName).toBe(FALLBACK_PROFILE.nameAr);
  });

  it("labels the door group the door frame finish except on a HOME car", () => {
    const withDoor: CabinCatalog = { groups: [group("g-door", "DOOR_STYLE", 0)] };
    const src = (elevatorType: PrintSource["elevatorType"]) =>
      source({ elevatorType, catalog: withDoor, selections: { "g-door": ["g-door-1"] } });
    expect(buildPrintPayload(src("PASSENGER"), { locale: "en", snapshot: null }).options[0].group).toBe("Door frame finish");
    expect(buildPrintPayload(src("FREIGHT"), { locale: "ar", snapshot: null }).options[0].group).toBe("تشطيب حلق الباب");
    expect(buildPrintPayload(src("HOME"), { locale: "ar", snapshot: null }).options[0].group).toBe("DOOR_STYLE ar");
  });

  it("carries only the total and currency of the quote — never its lines", () => {
    const p = buildPrintPayload(source(), { locale: "en", snapshot: null });
    expect(p.quote).toEqual({ total: 250000, currency: "EGP" });
    expect(Object.keys(p.quote!)).toEqual(["total", "currency"]);
    expect(JSON.stringify(p)).not.toContain("\"lines\"");
  });

  it("has no price for a shared preview or a stale quote", () => {
    expect(buildPrintPayload(source({ sharedPreview: true }), { locale: "en", snapshot: null }).quote).toBeNull();
    expect(buildPrintPayload(source({ quoteStale: true }), { locale: "en", snapshot: null }).quote).toBeNull();
    expect(buildPrintPayload(source({ quote: null }), { locale: "en", snapshot: null }).quote).toBeNull();
  });

  it("evaluates the engineering checks for the design", () => {
    const p = buildPrintPayload(source({ doors: [{ wall: "FRONT", offsetMm: 0, widthMm: 800, heightMm: 2290 }] }), {
      locale: "en",
      snapshot: null,
    });
    expect(p.engineering.checks.some((c) => c.code === "DOOR_HEIGHT")).toBe(true);
    expect(checkRows(p).find((c) => c.level === "error")?.text).toMatch(/too tall/);
  });
});

describe("storage round trip", () => {
  const memory = (limit = Infinity) => {
    const map = new Map<string, string>();
    return {
      map,
      removeItem: (k: string) => void map.delete(k),
      setItem(k: string, v: string) {
        if (v.length > limit) throw new DOMException("full", "QuotaExceededError");
        map.set(k, v);
      },
      getItem: (k: string) => map.get(k) ?? null,
    };
  };

  it("stores and reads back the payload", () => {
    const s = memory();
    const p = buildPrintPayload(source(), { locale: "en", snapshot: "data:image/png;base64,AAAA" });
    expect(storePrintPayload(s, p)).toBe(p);
    expect(readPrintPayload(s)).toEqual(p);
  });

  it("drops the image when the payload does not fit", () => {
    const big = "data:image/png;base64," + "A".repeat(20000);
    const s = memory(10000);
    const stored = storePrintPayload(s, buildPrintPayload(source(), { locale: "en", snapshot: big }));
    expect(stored?.snapshot).toBeNull();
    expect(readPrintPayload(s)?.snapshot).toBeNull();
  });

  it("drops the inside view before the outside one when space is short", () => {
    const img = "data:image/png;base64," + "A".repeat(6000);
    const s = memory(10000);
    const stored = storePrintPayload(s, buildPrintPayload(source(), { locale: "en", snapshot: img, interior: img }));
    expect(stored?.interior).toBeNull();
    expect(stored?.snapshot).toBe(img);
    expect(readPrintPayload(s)?.snapshot).toBe(img);
  });

  it("returns null when storage refuses even the lean payload", () => {
    const s = memory(10);
    expect(storePrintPayload(s, buildPrintPayload(source(), { locale: "en", snapshot: null }))).toBeNull();
  });

  it("rejects malformed or foreign data", () => {
    const s = memory();
    expect(readPrintPayload(s)).toBeNull();
    s.map.set(PRINT_STORAGE_KEY, "{not json");
    expect(readPrintPayload(s)).toBeNull();
    s.map.set(PRINT_STORAGE_KEY, JSON.stringify({ v: 2 }));
    expect(readPrintPayload(s)).toBeNull();
    expect(readPrintPayload(null)).toBeNull();
  });
});

describe("specRows", () => {
  it("lists type, size, area, load, persons, each door and the COP (with its type)", () => {
    const p = buildPrintPayload(source(), { locale: "en", snapshot: null });
    const rows = specRows(p, studioText("en"));
    const byLabel = Object.fromEntries(rows.map((r) => [r.label, text(r.value)]));
    expect(byLabel["Car size (W × D × H)"]).toBe("1100 × 1400 × 2300 mm");
    expect(byLabel["Floor area"]).toBe("1.54 m²");
    expect(byLabel["Rated load"]).toBe("630 kg");
    expect(byLabel["Persons"]).toBe("8");
    expect(byLabel["Door 1"]).toBe(
      `Front wall · Landing door: Centre opening · 800 × ${FALLBACK_PROFILE.defaults.doorHeightMm} mm · offset 150 mm`,
    );
    expect(byLabel["Car operating panel"]).toBe("Front wall · offset 980 mm · CONTROL_PANEL option");
  });

  it("a HOME car's door is its own: the opening reads without the landing-door prefix", () => {
    const home = buildPrintPayload(source({ elevatorType: "HOME", doors: [{ wall: "FRONT", offsetMm: 150, widthMm: 800, opening: "SWING" }] }), {
      locale: "en",
      snapshot: null,
    });
    const door = specRows(home, studioText("en")).find((r) => r.label === "Door 1")!;
    expect(text(door.value)).toMatch(/^Front wall · Swing door · /);
    const ar = buildPrintPayload(source(), { locale: "ar", snapshot: null });
    const arDoor = specRows(ar, studioText("ar")).find((r) => r.label === studioText("ar")("sheet.door").replace("{n}", "1"))!;
    expect(text(arDoor.value)).toContain("باب الدور: فتح من المنتصف");
  });

  it("marks numbers as left-to-right runs and labels a recommended load", () => {
    const p = buildPrintPayload(source({ ratedLoadKg: null }), { locale: "ar", snapshot: null });
    const rows = specRows(p, studioText("ar"));
    const size = rows.find((r) => r.label === studioText("ar")("sheet.size"))!;
    expect(size.value[0]).toEqual({ n: "1100 × 1400 × 2300" });
    const load = rows.find((r) => r.label === studioText("ar")("sheet.load"))!;
    expect(text(load.value)).toContain("مقترحة");
  });

  it("says the COP is not placed when there is none", () => {
    const p = buildPrintPayload(source({ cop: null }), { locale: "en", snapshot: null });
    expect(text(specRows(p, studioText("en")).at(-1)!.value)).toMatch(/^Not placed/);
  });
});

describe("helpers", () => {
  it("rebuilds the drawing input with ids", () => {
    const p = buildPrintPayload(source(), { locale: "en", snapshot: null });
    const i = drawingInputOf(p);
    expect(i.doors[0].id).toBe("d0");
    expect(i.elevatorType).toBe("PASSENGER");
    expect(i.cop).toEqual({ wall: "FRONT", offsetMm: 980 });
  });

  it("formats the local export date", () => {
    expect(isoDate(new Date(2026, 8, 7, 10).toISOString())).toBe("2026-09-07");
  });
});

describe("export identity (?e=)", () => {
  const store = () => {
    const map = new Map<string, string>();
    return {
      map,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      getItem: (k: string) => map.get(k) ?? null,
    };
  };

  it("builds the print URL with the export's createdAt", () => {
    expect(printHref("2026-09-27T02:22:55.087Z")).toBe("/studio/print?e=2026-09-27T02%3A22%3A55.087Z");
  });

  it("rejects a payload from another export when a createdAt is expected", () => {
    const s = store();
    const p = buildPrintPayload(source(), { locale: "en", snapshot: null, now: new Date(2026, 8, 27, 10) });
    storePrintPayload(s, p);
    expect(readPrintPayload(s, p.createdAt)).toEqual(p);
    expect(readPrintPayload(s, "2020-01-01T00:00:00.000Z")).toBeNull();
    expect(readPrintPayload(s, null)).toEqual(p); // no ?e= → any payload
  });

  it("removes the previous payload before writing, so a failed write leaves none", () => {
    const s = store();
    storePrintPayload(s, buildPrintPayload(source(), { locale: "en", snapshot: null }));
    const failing = {
      ...s,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(storePrintPayload(failing, buildPrintPayload(source(), { locale: "en", snapshot: null }))).toBeNull();
    expect(readPrintPayload(s)).toBeNull();
  });
});

describe("design details on the spec sheet", () => {
  const wallCatalog: CabinCatalog = {
    groups: [
      {
        ...group("g-wall", "WALL_MATERIAL", 0, { renderSlot: "WALL" }),
        options: [
          { id: "steel", groupId: "g-wall", code: "STEEL", name: "Steel", nameAr: "ستانلس", sortOrder: 0 },
          { id: "wood", groupId: "g-wall", code: "WOOD", name: "Walnut", nameAr: "جوز", sortOrder: 1 },
          { id: "stone", groupId: "g-wall", code: "STONE", name: "Marble", nameAr: "رخام", sortOrder: 2 },
        ],
      },
    ],
  };
  const layout = {
    handrail: { walls: [], heightMm: 900 },
    mirror: null,
    featurePanel: null,
    skirtingMm: 120,
    walls: {
      BACK: { optionId: "wood", split: { heightMm: 1000, lowerOptionId: "stone" }, glass: false },
      LEFT: { optionId: null, split: null, glass: true },
      RIGHT: { optionId: "wood", split: null, glass: false },
    },
    lighting: { temperature: "WARM" as const, brightness: 70, cove: true },
    cop: { buttons: "ROUND" as const, display: "TFT" as const, braille: true },
    doorFinishOptionId: "wood",
    skirtingOptionId: "stone",
  };
  const text = (segs: Seg[]) => segs.map((x) => (typeof x === "string" ? x : x.n)).join("");

  it("lists every wall, the lighting, the panel details and the door and skirting finishes", () => {
    const p = buildPrintPayload(
      source({ catalog: wallCatalog, selections: { "g-wall": ["steel"] }, layout }),
      { locale: "en", snapshot: null },
    );
    expect(p.finishNames).toMatchObject({ main: "Steel", wood: "Walnut", stone: "Marble" });
    const rows = designRows(p, studioText("en"));
    const byLabel = Object.fromEntries(rows.map((r) => [r.label, text(r.value)]));
    expect(byLabel["Front wall"]).toBe("Steel");
    expect(byLabel["Back wall"]).toBe("lower band: Marble up to 1000 mm · upper: Walnut");
    expect(byLabel["Left wall"]).toBe("Panoramic glass");
    expect(byLabel["Right wall"]).toBe("Walnut");
    expect(byLabel["Lighting"]).toBe("Warm (3000 K) · 70% · cove light");
    expect(byLabel["Control panel details"]).toBe("Buttons: Round · Display: TFT colour · Braille");
    expect(byLabel["Door inside finish"]).toBe("Walnut");
    expect(byLabel["Skirting finish"]).toBe("Marble · 120 mm");
  });

  it("names finishes in Arabic for an Arabic export, and keeps numbers apart", () => {
    const p = buildPrintPayload(
      source({ catalog: wallCatalog, selections: { "g-wall": ["steel"] }, layout }),
      { locale: "ar", snapshot: null },
    );
    const rows = designRows(p, studioText("ar"));
    const back = rows.find((r) => r.label === "الجدار الخلفي")!;
    expect(text(back.value)).toContain("رخام");
    expect(back.value.some((x) => typeof x !== "string" && x.n === "1000")).toBe(true);
  });

  it("adds nothing for a layout without design choices (or an older payload)", () => {
    const p = buildPrintPayload(source({ layout: { ...layout, walls: undefined, lighting: null, cop: null, doorFinishOptionId: null, skirtingOptionId: null } }), { locale: "en", snapshot: null });
    expect(designRows(p, studioText("en"))).toEqual([]);
    expect(designRows({ ...p, layout: undefined }, studioText("en"))).toEqual([]);
  });
});

