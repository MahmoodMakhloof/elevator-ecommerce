import { describe, expect, it } from "vitest";
import {
  bookingHref,
  clampFloors,
  computeElevatorEstimate,
  computeMaintenanceEstimate,
  firstPricedCell,
  isCellPriced,
  maintenanceBand,
  stopsForFloors,
  type ElevatorEstimateInput,
} from "./estimate";
import { CAPACITIES, TIERS, type ElevatorRateCard, type TierRates } from "./types";

function emptyTier(): TierRates {
  return {
    capacities: Object.fromEntries(CAPACITIES.map((c) => [`${c}`, { base: null, perExtraStop: null }])) as TierRates["capacities"],
    automaticDoorPerStop: null,
    gearlessFlat: null,
    maintenance: { upTo5: null, from6To10: null, from11: null },
  };
}

/** Test fixture only — never real prices. */
function card(): ElevatorRateCard {
  const tiers = Object.fromEntries(TIERS.map((t) => [t, emptyTier()])) as ElevatorRateCard["tiers"];
  tiers.STANDARD.capacities["630"] = { base: 100_000, perExtraStop: 5_000 };
  tiers.STANDARD.automaticDoorPerStop = 2_000;
  tiers.STANDARD.gearlessFlat = 20_000;
  tiers.STANDARD.maintenance = { upTo5: 1_000, from6To10: 1_500, from11: 2_500 };
  return { baseStops: 4, spreadPercent: 10, installation: { fixed: 10_000, perStop: 1_000 }, tiers };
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
  it("adds equipment, extra stops and installation", () => {
    const e = computeElevatorEstimate(input(), card())!;
    expect(e.stops).toBe(5);
    expect(e.lines.map((l) => [l.key, l.amount])).toEqual([
      ["equipment", 100_000],
      ["extraStops", 5_000],
      ["installation", 15_000],
    ]);
    expect(e.total).toBe(120_000);
    expect(e.low).toBe(120_000);
    expect(e.high).toBe(132_000);
  });

  it("no extra-stop line (and no discount) at or below the base stops", () => {
    const e = computeElevatorEstimate(input({ floors: 2 }), card())!;
    expect(e.stops).toBe(3);
    expect(e.lines.find((l) => l.key === "extraStops")).toBeUndefined();
    expect(e.total).toBe(100_000 + 10_000 + 3_000);
  });

  it("adds automatic doors per stop and the gearless surcharge", () => {
    const e = computeElevatorEstimate(input({ doorType: "AUTOMATIC", machineType: "GEARLESS" }), card())!;
    expect(e.lines.find((l) => l.key === "doors")?.amount).toBe(10_000);
    expect(e.lines.find((l) => l.key === "machine")?.amount).toBe(20_000);
    expect(e.total).toBe(150_000);
  });

  it("rounds the range outward", () => {
    const c = card();
    c.installation.fixed = 10_250;
    const e = computeElevatorEstimate(input(), c)!;
    expect(e.total).toBe(120_250);
    expect(e.low).toBe(120_000);
    expect(e.high).toBe(133_000); // 132_275 rounded up
  });

  it("uses the configured spread", () => {
    const c = card();
    c.spreadPercent = 0;
    const e = computeElevatorEstimate(input(), c)!;
    expect([e.low, e.high]).toEqual([120_000, 120_000]);
  });

  it("returns null for a missing cell, never a partial number", () => {
    expect(computeElevatorEstimate(input({ tier: "ECONOMY" }), card())).toBeNull();
    expect(computeElevatorEstimate(input({ capacity: 1000 }), card())).toBeNull();
    const noExtra = card();
    noExtra.tiers.STANDARD.capacities["630"].perExtraStop = null;
    expect(computeElevatorEstimate(input(), noExtra)).toBeNull();
    const noInstall = card();
    noInstall.installation.perStop = null;
    expect(computeElevatorEstimate(input(), noInstall)).toBeNull();
    const noDoors = card();
    noDoors.tiers.STANDARD.automaticDoorPerStop = null;
    expect(computeElevatorEstimate(input({ doorType: "AUTOMATIC" }), noDoors)).toBeNull();
    expect(computeElevatorEstimate(input(), noDoors)).not.toBeNull();
    const noGearless = card();
    noGearless.tiers.STANDARD.gearlessFlat = null;
    expect(computeElevatorEstimate(input({ machineType: "GEARLESS" }), noGearless)).toBeNull();
    expect(computeElevatorEstimate(input(), null)).toBeNull();
  });

  it("prices a villa lift with 2 stops", () => {
    const e = computeElevatorEstimate(input({ buildingType: "VILLA", floors: 1 }), card())!;
    expect(e.stops).toBe(2);
    expect(e.total).toBe(100_000 + 10_000 + 2_000);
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
