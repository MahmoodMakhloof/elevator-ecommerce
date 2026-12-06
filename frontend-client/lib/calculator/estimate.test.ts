import { describe, expect, it } from "vitest";
import {
  bookingHref,
  clampFloors,
  effectiveChoice,
  estimateSearch,
  firstPricedCell,
  initialEstimateQuery,
  isCellPriced,
  pricedOptions,
  stopsForFloors,
  type ElevatorEstimateInput,
} from "./estimate";
import { CAPACITIES, TIERS, type CalculatorConfig, type CalculatorOptions } from "./types";

/** Only STANDARD × 630 is priced, with semi-automatic doors and both machines. */
function config(): CalculatorConfig {
  const options = Object.fromEntries(
    TIERS.map((t) => [t, Object.fromEntries(CAPACITIES.map((c) => [`${c}`, { doors: [], machines: [] }]))]),
  ) as unknown as CalculatorOptions;
  options.STANDARD["630"] = { doors: ["SEMI_AUTOMATIC"], machines: ["GEARED", "GEARLESS"] };
  return { enabled: true, elevatorEnabled: true, maintenanceEnabled: true, options };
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

describe("helpers", () => {
  it("knows which cells are priced and falls back to one", () => {
    expect(isCellPriced(config(), "STANDARD", 630)).toBe(true);
    expect(isCellPriced(config(), "PREMIUM", 630)).toBe(false);
    expect(isCellPriced({ enabled: false }, "STANDARD", 630)).toBe(false);
    expect(firstPricedCell(config(), { tier: "ECONOMY", capacity: 450 })).toEqual({ tier: "STANDARD", capacity: 630 });
    expect(firstPricedCell({ enabled: false }, { tier: "ECONOMY", capacity: 450 })).toEqual({ tier: "ECONOMY", capacity: 450 });
  });

  it("falls back to a priced door and machine", () => {
    const o = pricedOptions(config(), "STANDARD", 630);
    expect(effectiveChoice(o, "AUTOMATIC", "GEARLESS")).toEqual({ doorType: "SEMI_AUTOMATIC", machineType: "GEARLESS" });
  });

  it("opens on the first priced cell for the page preset", () => {
    expect(
      initialEstimateQuery(config(), { mode: "elevator", buildingType: "VILLA", floors: 0, capacity: 320, tier: "PREMIUM" }),
    ).toEqual({
      mode: "installation",
      buildingType: "VILLA",
      floors: 1,
      capacity: 630,
      tier: "STANDARD",
      doorType: "SEMI_AUTOMATIC",
      machineType: "GEARED",
    });
    expect(
      initialEstimateQuery(config(), { mode: "maintenance", buildingType: "COMMERCIAL", floors: 8, capacity: 630, tier: "ECONOMY" }),
    ).toEqual({ mode: "maintenance", buildingType: "COMMERCIAL", floors: 8, tier: "ECONOMY" });
  });

  it("builds the estimate query string with clamped floors", () => {
    expect(estimateSearch({ mode: "installation", ...input({ floors: 99 }) })).toBe(
      "mode=installation&buildingType=RESIDENTIAL&floors=40&tier=STANDARD&capacity=630&doorType=SEMI_AUTOMATIC&machineType=GEARED",
    );
    expect(estimateSearch({ mode: "maintenance", buildingType: "VILLA", floors: 1, tier: "ECONOMY" })).toBe(
      "mode=maintenance&buildingType=VILLA&floors=1&tier=ECONOMY",
    );
  });

  it("builds a prefilled technician/company offers request", () => {
    const href = bookingHref("installation", { ...input({ buildingType: "VILLA", floors: 2, doorType: "AUTOMATIC" }) });
    const q = new URLSearchParams(href.split("?")[1]);
    expect(href.startsWith("/technicians/request?")).toBe(true);
    expect(Object.fromEntries(q)).toEqual({
      service: "installation",
      floors: "2",
      buildingType: "VILLA",
      capacityKg: "630",
      doorType: "AUTOMATIC",
    });
    const m = new URLSearchParams(bookingHref("maintenance", { buildingType: "HOSPITAL", floors: 8 }).split("?")[1]);
    expect(m.get("service")).toBe("maintenance");
    expect(m.get("buildingType")).toBe("HOSPITAL");
    expect(m.get("doorType")).toBe(null);
  });
});
