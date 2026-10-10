import { describe, expect, it } from "vitest";
import {
  bookingHref,
  clampFloors,
  computeElevatorEstimate,
  computeMaintenanceEstimate,
  firstPricedCell,
  isCellPriced,
  itemAmount,
  maintenanceBand,
  pricedOptions,
  stopsForFloors,
  type ElevatorEstimateInput,
} from "./estimate";
import { TIERS, type ElevatorRateCard, type PriceItem } from "./types";

function item(patch: Partial<PriceItem> & Pick<PriceItem, "id">): PriceItem {
  return { labelAr: patch.id, basis: "FIXED", appliesWhen: "ALWAYS", price: null, byTier: false, byCapacity: false, ...patch };
}

/**
 * Test fixture only — never real prices. Only STANDARD (×1) and 630 kg (×1)
 * have factors, so: machine 60k (geared) / 80k (gearless), cabin 30k,
 * supervision 10k, doors 2k per stop (semi) / 4k (automatic), labour 1k per stop.
 */
function card(): ElevatorRateCard {
  const maintenance = { upTo5: null, from6To10: null, from11: null };
  const tiers = Object.fromEntries(TIERS.map((t) => [t, { maintenance: { ...maintenance } }])) as ElevatorRateCard["tiers"];
  tiers.STANDARD.maintenance = { upTo5: 1_000, from6To10: 1_500, from11: 2_500 };
  return {
    version: 2,
    spreadPercent: 10,
    tierFactors: { ECONOMY: null, STANDARD: 1, PREMIUM: null },
    capacityFactors: { "320": null, "450": null, "630": 1, "1000": null },
    tiers,
    items: [
      item({ id: "machine-geared", appliesWhen: "GEARED", price: 60_000, byTier: true, byCapacity: true }),
      item({ id: "machine-gearless", appliesWhen: "GEARLESS", price: 80_000, byTier: true, byCapacity: true }),
      item({ id: "cabin", price: 30_000, byCapacity: true }),
      item({ id: "supervision", price: 10_000 }),
      item({ id: "doors-semi", basis: "PER_STOP", appliesWhen: "SEMI_AUTOMATIC_DOORS", price: 2_000, byTier: true }),
      item({ id: "doors-auto", basis: "PER_STOP", appliesWhen: "AUTOMATIC_DOORS", price: 4_000, byTier: true }),
      item({ id: "labor", basis: "PER_STOP", price: 1_000 }),
    ],
  };
}

const input = (patch: Partial<ElevatorEstimateInput> = {}): ElevatorEstimateInput => ({
  buildingType: "RESIDENTIAL",
  floors: 4,
  capacity: 630,
  tier: "STANDARD",
  doorType: "SEMI_AUTOMATIC",
  machineType: "GEARED",
  ...patch,
});

describe("floors → stops", () => {
  it("counts the ground floor as a stop", () => {
    expect(stopsForFloors(4, "RESIDENTIAL")).toBe(5);
    expect(stopsForFloors(10, "COMMERCIAL")).toBe(11);
  });

  it("clamps buildings to 2–40 floors", () => {
    expect(clampFloors(0, "RESIDENTIAL")).toBe(2);
    expect(clampFloors(1, "HOSPITAL")).toBe(2);
    expect(clampFloors(99, "RESIDENTIAL")).toBe(40);
    expect(clampFloors(Number.NaN, "RESIDENTIAL")).toBe(2);
    expect(clampFloors(3.6, "RESIDENTIAL")).toBe(4);
  });

  it("lets a villa go from the ground to the first floor", () => {
    expect(clampFloors(1, "VILLA")).toBe(1);
    expect(stopsForFloors(1, "VILLA")).toBe(2);
    expect(clampFloors(0, "VILLA")).toBe(1);
  });
});

describe("computeElevatorEstimate", () => {
  it("adds fixed items once and per-stop items for every stop", () => {
    const e = computeElevatorEstimate(input(), card())!; // 4 floors → 5 stops
    expect(e.stops).toBe(5);
    expect(e.lines.map((l) => [l.key, l.amount])).toEqual([
      ["machine-geared", 60_000],
      ["cabin", 30_000],
      ["supervision", 10_000],
      ["doors-semi", 10_000],
      ["labor", 5_000],
    ]);
    expect(e.lines.find((l) => l.key === "labor")?.labelAr).toBe("labor (5 وقفات)");
    expect(e.total).toBe(115_000);
    expect(e.low).toBe(115_000);
    expect(e.high).toBe(127_000); // 126_500 rounded up
  });

  it("works for any number of floors, with no base-stops threshold", () => {
    const at = (floors: number) => computeElevatorEstimate(input({ floors }), card())!.total;
    expect(at(2)).toBe(100_000 + 3 * 3_000);
    expect(at(10)).toBe(100_000 + 11 * 3_000);
    expect(at(25)).toBe(100_000 + 26 * 3_000);
  });

  it("swaps the items that depend on doors and machine", () => {
    const e = computeElevatorEstimate(input({ doorType: "AUTOMATIC", machineType: "GEARLESS" }), card())!;
    expect(e.lines.map((l) => l.key)).toEqual(["machine-gearless", "cabin", "supervision", "doors-auto", "labor"]);
    expect(e.total).toBe(80_000 + 30_000 + 10_000 + 5 * 4_000 + 5 * 1_000);
  });

  it("multiplies items by the tier and capacity factors they depend on", () => {
    const c = card();
    c.tierFactors.PREMIUM = 2;
    c.capacityFactors["1000"] = 1.5;
    const e = computeElevatorEstimate(input({ tier: "PREMIUM", capacity: 1000 }), c)!;
    expect(Object.fromEntries(e.lines.map((l) => [l.key, l.amount]))).toEqual({
      "machine-geared": 60_000 * 2 * 1.5,
      cabin: 30_000 * 1.5,
      supervision: 10_000,
      "doors-semi": 5 * 2_000 * 2,
      labor: 5 * 1_000,
    });
    expect(itemAmount(c, c.items[3], "ECONOMY", 320)).toBe(10_000); // needs no factor
    expect(itemAmount(c, c.items[2], "ECONOMY", 320)).toBeNull(); // 320 factor blank
  });

  it("uses the configured spread", () => {
    const c = card();
    c.spreadPercent = 0;
    const e = computeElevatorEstimate(input(), c)!;
    expect([e.low, e.high]).toEqual([115_000, 115_000]);
  });

  it("returns null for any missing amount, never a partial number", () => {
    expect(computeElevatorEstimate(input({ tier: "ECONOMY" }), card())).toBeNull();
    expect(computeElevatorEstimate(input({ capacity: 1000 }), card())).toBeNull();
    const noLabor = card();
    noLabor.items.find((i) => i.id === "labor")!.price = null;
    expect(computeElevatorEstimate(input(), noLabor)).toBeNull();
    const noAutoDoors = card();
    noAutoDoors.items.find((i) => i.id === "doors-auto")!.price = null;
    expect(computeElevatorEstimate(input({ doorType: "AUTOMATIC" }), noAutoDoors)).toBeNull();
    expect(computeElevatorEstimate(input(), noAutoDoors)).not.toBeNull();
    expect(computeElevatorEstimate(input(), null)).toBeNull();
  });

  it("does not offer a door or machine type no item prices", () => {
    const c = card();
    c.items = c.items.filter((i) => i.id !== "doors-auto" && i.id !== "machine-gearless");
    expect(computeElevatorEstimate(input({ doorType: "AUTOMATIC" }), c)).toBeNull();
    expect(computeElevatorEstimate(input({ machineType: "GEARLESS" }), c)).toBeNull();
    expect(pricedOptions(c, "STANDARD", 630)).toEqual({ doors: ["SEMI_AUTOMATIC"], machines: ["GEARED"] });
  });

  it("leaves both choices open when no item depends on them", () => {
    const c = card();
    c.items = c.items.filter((i) => i.appliesWhen === "ALWAYS");
    expect(pricedOptions(c, "STANDARD", 630)).toEqual({
      doors: ["SEMI_AUTOMATIC", "AUTOMATIC"],
      machines: ["GEARED", "GEARLESS"],
    });
  });

  it("prices a villa lift with 2 stops", () => {
    const e = computeElevatorEstimate(input({ buildingType: "VILLA", floors: 1 }), card())!;
    expect(e.stops).toBe(2);
    expect(e.total).toBe(100_000 + 2 * 3_000);
  });

  it("clamps floors before pricing", () => {
    const e = computeElevatorEstimate(input({ floors: 500 }), card())!;
    expect(e.stops).toBe(41);
  });
});

describe("computeMaintenanceEstimate", () => {
  it("picks the stops band", () => {
    expect(maintenanceBand(2)).toBe("upTo5");
    expect(maintenanceBand(5)).toBe("upTo5");
    expect(maintenanceBand(6)).toBe("from6To10");
    expect(maintenanceBand(10)).toBe("from6To10");
    expect(maintenanceBand(11)).toBe("from11");
  });

  it("prices by band and tier with the spread", () => {
    const m = computeMaintenanceEstimate({ buildingType: "RESIDENTIAL", floors: 6, tier: "STANDARD" }, card())!;
    expect(m).toEqual({ stops: 7, band: "from6To10", monthly: 1_500, low: 1_500, high: 1_650 });
  });

  it("returns null for an empty band", () => {
    expect(computeMaintenanceEstimate({ buildingType: "RESIDENTIAL", floors: 4, tier: "ECONOMY" }, card())).toBeNull();
    expect(computeMaintenanceEstimate({ buildingType: "RESIDENTIAL", floors: 4, tier: "STANDARD" }, null)).toBeNull();
  });
});

describe("helpers", () => {
  it("knows which cells are priced and falls back to one", () => {
    expect(isCellPriced(card(), "STANDARD", 630)).toBe(true);
    expect(isCellPriced(card(), "PREMIUM", 630)).toBe(false);
    expect(firstPricedCell(card(), { tier: "ECONOMY", capacity: 450 })).toEqual({ tier: "STANDARD", capacity: 630 });
    expect(firstPricedCell(null, { tier: "ECONOMY", capacity: 450 })).toEqual({ tier: "ECONOMY", capacity: 450 });
  });

  it("builds a prefilled booking link", () => {
    const href = bookingHref("installation", { ...input({ buildingType: "VILLA", floors: 2, doorType: "AUTOMATIC" }) });
    const q = new URLSearchParams(href.split("?")[1]);
    expect(href.startsWith("/services/book?")).toBe(true);
    expect(Object.fromEntries(q)).toEqual({
      type: "NEW_INSTALLATION",
      buildingType: "RESIDENTIAL",
      floors: "2",
      stops: "3",
      capacityKg: "630",
      doorType: "أوتوماتيك",
    });
    const m = new URLSearchParams(bookingHref("maintenance", { buildingType: "HOSPITAL", floors: 8 }).split("?")[1]);
    expect(m.get("type")).toBe("MAINTENANCE_CONTRACT");
    expect(m.get("buildingType")).toBe("MEDICAL");
  });
});
