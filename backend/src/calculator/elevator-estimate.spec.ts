import {
  calculatorOptions,
  clampFloors,
  computeElevatorEstimate,
  computeMaintenanceEstimate,
  maintenanceBand,
  parseEstimateQuery,
  parsePriceTableQuery,
  pricedOptions,
  publicCalculatorConfig,
  publicEstimate,
  publicPriceTable,
  stopsForFloors,
  type ElevatorEstimateInput,
} from "./elevator-estimate";
import { emptyElevatorRateCard, type ElevatorRateCard, type PriceItem } from "./elevator-rates";

function item(patch: Partial<PriceItem> & Pick<PriceItem, "id">): PriceItem {
  return { labelAr: patch.id, basis: "FIXED", appliesWhen: "ALWAYS", price: null, byTier: false, byCapacity: false, ...patch };
}

/**
 * Test fixture only — never real prices. Only STANDARD (×1) and 630 kg (×1)
 * have factors, so: machine 60k (geared) / 80k (gearless), cabin 30k,
 * supervision 10k, doors 2k per stop (semi) / 4k (automatic), labour 1k per stop.
 */
function card(): ElevatorRateCard {
  const c = emptyElevatorRateCard();
  c.spreadPercent = 10;
  c.tierFactors.STANDARD = 1;
  c.capacityFactors["630"] = 1;
  c.tiers.STANDARD.maintenance = { upTo5: 1_000, from6To10: 1_500, from11: 2_500 };
  c.items = [
    item({ id: "machine-geared", appliesWhen: "GEARED", price: 60_000, byTier: true, byCapacity: true }),
    item({ id: "machine-gearless", appliesWhen: "GEARLESS", price: 80_000, byTier: true, byCapacity: true }),
    item({ id: "cabin", price: 30_000, byCapacity: true }),
    item({ id: "supervision", price: 10_000 }),
    item({ id: "doors-semi", basis: "PER_STOP", appliesWhen: "SEMI_AUTOMATIC_DOORS", price: 2_000, byTier: true }),
    item({ id: "doors-auto", basis: "PER_STOP", appliesWhen: "AUTOMATIC_DOORS", price: 4_000, byTier: true }),
    item({ id: "labor", basis: "PER_STOP", price: 1_000 }),
  ];
  return c;
}

const input = (patch: Partial<ElevatorEstimateInput> = {}): ElevatorEstimateInput => ({
  buildingType: "RESIDENTIAL",
  floors: 4,
  capacity: "630",
  tier: "STANDARD",
  doorType: "SEMI_AUTOMATIC",
  machineType: "GEARED",
  ...patch,
});

describe("floors → stops", () => {
  it("counts the ground floor, clamps buildings to 2–40 floors and lets a villa start at 1", () => {
    expect(stopsForFloors(4, "RESIDENTIAL")).toBe(5);
    expect(clampFloors(0, "RESIDENTIAL")).toBe(2);
    expect(clampFloors(99, "RESIDENTIAL")).toBe(40);
    expect(clampFloors(Number.NaN, "RESIDENTIAL")).toBe(2);
    expect(clampFloors(3.6, "RESIDENTIAL")).toBe(4);
    expect(clampFloors(1, "VILLA")).toBe(1);
    expect(clampFloors(0, "VILLA")).toBe(1);
  });
});

describe("computeElevatorEstimate", () => {
  it("adds fixed items once and per-stop items for every stop, rounded outward", () => {
    // 4 floors → 5 stops: 100k fixed + 5 × 3k = 115k, ×1.1 = 126.5k → 127k
    expect(computeElevatorEstimate(input(), card())).toEqual({ stops: 5, low: 115_000, high: 127_000 });
  });

  it("works for any number of floors", () => {
    const at = (floors: number) => computeElevatorEstimate(input({ floors }), card())!.low;
    expect(at(2)).toBe(100_000 + 3 * 3_000);
    expect(at(25)).toBe(100_000 + 26 * 3_000);
    expect(computeElevatorEstimate(input({ floors: 500 }), card())!.stops).toBe(41);
  });

  it("swaps the items that depend on doors and machine", () => {
    const e = computeElevatorEstimate(input({ doorType: "AUTOMATIC", machineType: "GEARLESS" }), card())!;
    expect(e.low).toBe(80_000 + 30_000 + 10_000 + 5 * 4_000 + 5 * 1_000);
  });

  it("multiplies items by the tier and capacity factors they depend on", () => {
    const c = card();
    c.tierFactors.PREMIUM = 2;
    c.capacityFactors["1000"] = 1.5;
    c.spreadPercent = 0;
    const e = computeElevatorEstimate(input({ tier: "PREMIUM", capacity: "1000" }), c)!;
    expect(e.low).toBe(60_000 * 2 * 1.5 + 30_000 * 1.5 + 10_000 + 5 * 2_000 * 2 + 5 * 1_000);
    expect(e.high).toBe(e.low);
  });

  it("returns null for any missing amount, never a partial number", () => {
    expect(computeElevatorEstimate(input({ tier: "ECONOMY" }), card())).toBeNull();
    expect(computeElevatorEstimate(input({ capacity: "1000" }), card())).toBeNull();
    const noLabor = card();
    noLabor.items.find((i) => i.id === "labor")!.price = null;
    expect(computeElevatorEstimate(input(), noLabor)).toBeNull();
    expect(computeElevatorEstimate(input(), null)).toBeNull();
  });

  it("does not price a door or machine type no item covers", () => {
    const c = card();
    c.items = c.items.filter((i) => i.id !== "doors-auto" && i.id !== "machine-gearless");
    expect(computeElevatorEstimate(input({ doorType: "AUTOMATIC" }), c)).toBeNull();
    expect(computeElevatorEstimate(input({ machineType: "GEARLESS" }), c)).toBeNull();
    expect(pricedOptions(c, "STANDARD", "630")).toEqual({ doors: ["SEMI_AUTOMATIC"], machines: ["GEARED"] });
  });
});

describe("computeMaintenanceEstimate", () => {
  it("picks the stops band and prices it with the spread", () => {
    expect([2, 5, 6, 10, 11].map(maintenanceBand)).toEqual(["upTo5", "upTo5", "from6To10", "from6To10", "from11"]);
    expect(computeMaintenanceEstimate({ buildingType: "RESIDENTIAL", floors: 6, tier: "STANDARD" }, card())).toEqual({
      stops: 7,
      band: "from6To10",
      low: 1_500,
      high: 1_650,
    });
    expect(computeMaintenanceEstimate({ buildingType: "RESIDENTIAL", floors: 4, tier: "ECONOMY" }, card())).toBeNull();
  });
});

describe("public payloads", () => {
  it("config is disabled with no card, an empty card, or garbage", () => {
    expect(publicCalculatorConfig(null)).toEqual({ enabled: false });
    expect(publicCalculatorConfig(JSON.stringify(emptyElevatorRateCard()))).toEqual({ enabled: false });
    expect(publicCalculatorConfig("not json")).toEqual({ enabled: false });
  });

  it("config says which choices are priced and carries no amount, factor or item", () => {
    const cfg = publicCalculatorConfig(JSON.stringify(card()));
    expect(cfg).toEqual({
      enabled: true,
      elevatorEnabled: true,
      maintenanceEnabled: true,
      options: calculatorOptions(card()),
    });
    if (!cfg.enabled) throw new Error("expected enabled");
    expect(cfg.options.STANDARD["630"]).toEqual({ doors: ["SEMI_AUTOMATIC", "AUTOMATIC"], machines: ["GEARED", "GEARLESS"] });
    expect(cfg.options.ECONOMY["630"]).toEqual({ doors: [], machines: [] });
    const json = JSON.stringify(cfg);
    expect(json).not.toMatch(/:-?\d/); // no number as a value anywhere
    expect(json).not.toMatch(/items|price|labelAr|Factor|spread/i);
  });

  it("estimate returns only the total range", () => {
    const q = parseEstimateQuery({ mode: "installation", ...input(), floors: "4" });
    expect(publicEstimate(q, card())).toEqual({ priced: true, stops: 5, low: 115_000, high: 127_000 });
    expect(publicEstimate({ ...q, tier: "ECONOMY" }, card())).toEqual({ priced: false });
    const m = parseEstimateQuery({ mode: "maintenance", buildingType: "VILLA", floors: "1", tier: "STANDARD" });
    expect(publicEstimate(m, card())).toEqual({ priced: true, stops: 2, band: "upTo5", low: 1_000, high: 1_100 });
  });

  it("rejects unknown choices", () => {
    const ok = { mode: "installation", ...input(), floors: "4" };
    expect(() => parseEstimateQuery({ ...ok, tier: "GOLD" })).toThrow(/tier/);
    expect(() => parseEstimateQuery({ ...ok, capacity: "999" })).toThrow(/capacity/);
    expect(() => parseEstimateQuery({ ...ok, floors: "abc" })).toThrow(/floors/);
    expect(() => parseEstimateQuery({ ...ok, mode: "x" })).toThrow(/mode/);
  });
});

describe("price table", () => {
  const q = parsePriceTableQuery({ buildingType: "RESIDENTIAL", floors: "5,3,3" });

  it("parses, sorts and dedupes the floor counts and rejects anything the calculator would clamp", () => {
    expect(q).toEqual({ buildingType: "RESIDENTIAL", floors: [3, 5] });
    expect(parsePriceTableQuery({ buildingType: "VILLA", floors: "1,2" }).floors).toEqual([1, 2]);
    for (const floors of ["1", "41", "4.5", "x", "", undefined, "2,3,4,5,6,7,8,9,10,11,12,13,14"]) {
      expect(() => parsePriceTableQuery({ buildingType: "RESIDENTIAL", floors })).toThrow(/floors/);
    }
    expect(() => parsePriceTableQuery({ buildingType: "TOWER", floors: "4" })).toThrow(/buildingType/);
  });

  it("gives the estimate endpoint's own ranges for every priced cell, and nothing for the others", () => {
    const at = new Date("2026-12-01T00:00:00Z");
    const t = publicPriceTable(q, card(), at);
    if (!t.enabled) throw new Error("expected enabled");
    expect(t.updatedAt).toBe("2026-12-01T00:00:00.000Z");
    expect(t.rows.map((r) => [r.tier, r.capacity, r.floors, r.stops])).toEqual([
      ["STANDARD", "630", 3, 4],
      ["STANDARD", "630", 5, 6],
    ]);
    for (const r of t.rows) {
      expect({ low: r.low, high: r.high, stops: r.stops }).toEqual(
        computeElevatorEstimate(input({ floors: r.floors, doorType: r.doorType, machineType: r.machineType }), card()),
      );
    }
    expect(JSON.stringify(t)).not.toMatch(/items|labelAr|Factor|spread/i);
  });

  it("is off with no card or an unpriced one", () => {
    expect(publicPriceTable(q, null)).toEqual({ enabled: false });
    expect(publicPriceTable(q, emptyElevatorRateCard())).toEqual({ enabled: false });
  });
});
