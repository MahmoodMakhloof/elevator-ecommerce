import {
  clampFloors,
  computeElevatorEstimate,
  parseEstimateQuery,
  publicCalculatorConfig,
  publicEstimate,
  publicPriceList,
  stopsForFloors,
} from "./elevator-estimate";
import { emptyElevatorRateCard, type ElevatorRateCard } from "./elevator-rates";

/** Round numbers for the tests, not anyone's prices. */
function priced(): ElevatorRateCard {
  const card = emptyElevatorRateCard();
  card.packages.ECONOMY = { ...card.packages.ECONOMY, prices: { "320": 90_000, "450": 100_000, "630": null, "1000": null }, perFloor: 5_000 };
  card.packages.PREMIUM = { ...card.packages.PREMIUM, prices: { "320": null, "450": 400_000, "630": 440_000, "1000": null }, perFloor: 20_000, maintenance: { upTo5: 900, from6To10: null, from11: null } };
  card.automaticDoors = { cabin: 12_000, perStop: 3_000 };
  card.legacy = { items: ["cost of a machine"] };
  return card;
}
const installation = { mode: "installation", buildingType: "RESIDENTIAL", floors: "5", tier: "ECONOMY", capacity: "450", doorType: "SEMI_AUTOMATIC", machineType: "GEARED" };

describe("floors and stops", () => {
  it("a building starts at two floors, a villa at one, and none passes forty", () => {
    expect([1, 2, 7.4, 99, Number.NaN].map((f) => clampFloors(f, "RESIDENTIAL"))).toEqual([2, 2, 7, 40, 2]);
    expect(clampFloors(1, "VILLA")).toBe(1);
    expect(stopsForFloors(5, "RESIDENTIAL")).toBe(6);
  });
});

describe("GET /client/calculator/estimate", () => {
  it("answers one range", () => {
    expect(publicEstimate(parseEstimateQuery(installation), priced())).toEqual({ priced: true, stops: 6, low: 100_000, high: 110_000 });
    expect(publicEstimate(parseEstimateQuery({ ...installation, doorType: "AUTOMATIC" }), priced())).toMatchObject({ low: 130_000 });
    expect(publicEstimate(parseEstimateQuery({ mode: "maintenance", buildingType: "VILLA", floors: "1", tier: "PREMIUM" }), priced())).toEqual({ priced: true, stops: 2, band: "upTo5", low: 900, high: 990 });
  });

  it("says so when it is not priced, and refuses a bad question", () => {
    expect(publicEstimate(parseEstimateQuery({ ...installation, machineType: "GEARLESS" }), priced())).toEqual({ priced: false });
    expect(publicEstimate(parseEstimateQuery({ ...installation, capacity: "1000" }), priced())).toEqual({ priced: false });
    expect(publicEstimate(parseEstimateQuery(installation), null)).toEqual({ priced: false });
    for (const bad of [{ tier: "GOLD" }, { floors: "x" }, { capacity: "500" }, { mode: "buy" }]) expect(() => parseEstimateQuery({ ...installation, ...bad })).toThrow(/invalid value/);
  });
});

describe("GET /client/calculator/price-list and /config", () => {
  it("publish the list and nothing of what it replaced", () => {
    const list = publicPriceList(priced(), new Date("2026-12-26T10:00:00Z"));
    expect(list).toMatchObject({ enabled: true, updatedAt: "2026-12-26T10:00:00.000Z", elevatorEnabled: true, maintenanceEnabled: true, spreadPercent: 10 });
    expect(JSON.stringify(list)).not.toMatch(/legacy|cost of a machine|version/);
    expect(publicPriceList(null)).toEqual({ enabled: false });
    expect(publicPriceList(emptyElevatorRateCard())).toEqual({ enabled: false });
  });

  it("config lists the doors and machines priced for each package and cabin", () => {
    const config = publicCalculatorConfig(JSON.stringify(priced()));
    expect(config).toMatchObject({ enabled: true, elevatorEnabled: true, maintenanceEnabled: true });
    if (!config.enabled) throw new Error("off");
    expect(config.options.ECONOMY["450"]).toEqual({ doors: ["SEMI_AUTOMATIC", "AUTOMATIC"], machines: ["GEARED"] });
    expect(config.options.ECONOMY["630"]).toEqual({ doors: [], machines: [] });
    expect(publicCalculatorConfig("")).toEqual({ enabled: false });
    expect(publicCalculatorConfig(JSON.stringify(emptyElevatorRateCard()))).toEqual({ enabled: false });
  });
});
