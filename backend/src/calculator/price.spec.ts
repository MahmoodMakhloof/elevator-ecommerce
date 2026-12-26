import { emptyElevatorRateCard } from "./elevator-rates";
import {
  automaticDoorsExtra,
  changeAll,
  fitPrices,
  liftEstimate,
  liftPrice,
  liftRange,
  liftWarnings,
  maintenanceEstimate,
  packageChoice,
  pricedChoices,
  type LiftChoice,
  type LiftPriceList,
} from "./price";

/** Round numbers for the tests, not anyone's prices. */
export function testList(): LiftPriceList {
  const list = emptyElevatorRateCard();
  list.packages.ECONOMY = { ...list.packages.ECONOMY, prices: { "320": 90_000, "450": 100_000, "630": 110_000, "1000": null }, perFloor: 5_000 };
  list.packages.STANDARD = {
    ...list.packages.STANDARD,
    prices: { "320": 180_000, "450": 200_000, "630": 220_000, "1000": 300_000 },
    perFloor: 10_000,
    maintenance: { upTo5: 400, from6To10: 600, from11: null },
  };
  list.packages.PREMIUM = { ...list.packages.PREMIUM, prices: { "320": null, "450": 400_000, "630": 440_000, "1000": 520_000 }, perFloor: 20_000 };
  list.automaticDoors = { cabin: 12_000, perStop: 3_000 };
  list.gearless = 25_000;
  return list;
}
const choice = (patch: Partial<LiftChoice> = {}): LiftChoice => ({ tier: "STANDARD", capacity: "450", floors: 5, doors: "SEMI_AUTOMATIC", machine: "GEARED", ...patch });

describe("a lift's price", () => {
  const list = testList();

  it("is the written price in the reference building, and a floor's price away from it", () => {
    expect(liftPrice(list, choice())).toBe(200_000);
    expect(liftPrice(list, choice({ floors: 8 }))).toBe(230_000);
    expect(liftPrice(list, choice({ floors: 2 }))).toBe(170_000);
    expect(liftPrice(list, choice({ tier: "ECONOMY", capacity: "630", floors: 6 }))).toBe(115_000);
  });

  it("other doors and another machine add to a package, or take from one that has them", () => {
    // Six stops: the cabin's door and six landings'.
    expect(automaticDoorsExtra(list, 5)).toBe(30_000);
    expect(liftPrice(list, choice({ doors: "AUTOMATIC" }))).toBe(230_000);
    expect(liftPrice(list, choice({ doors: "AUTOMATIC", machine: "GEARLESS", floors: 6 }))).toBe(210_000 + 33_000 + 25_000);
    const best = packageChoice(list, "PREMIUM", "450", 5);
    expect(best).toMatchObject({ doors: "AUTOMATIC", machine: "GEARLESS" });
    expect(liftPrice(list, best)).toBe(400_000);
    expect(liftPrice(list, { ...best, doors: "SEMI_AUTOMATIC" })).toBe(370_000);
    expect(liftPrice(list, { ...best, machine: "GEARED" })).toBe(375_000);
  });

  it("what is not written is not priced: a cabin, a floor, doors, a machine, or a building too tall for the cabin", () => {
    expect(liftPrice(list, choice({ tier: "ECONOMY", capacity: "1000" }))).toBeNull();
    expect(liftPrice(list, choice({ capacity: "320", floors: 6 }))).toBe(190_000);
    expect(liftPrice(list, choice({ capacity: "320", floors: 7 }))).toBeNull();
    const bare: LiftPriceList = { ...list, automaticDoors: { cabin: 5, perStop: null }, gearless: null };
    expect(liftPrice(bare, choice({ doors: "AUTOMATIC" }))).toBeNull();
    expect(liftPrice(bare, choice({ machine: "GEARLESS" }))).toBeNull();
    bare.packages = { ...bare.packages, STANDARD: { ...bare.packages.STANDARD, perFloor: null } };
    expect(liftPrice(bare, choice())).toBe(200_000);
    expect(liftPrice(bare, choice({ floors: 6 }))).toBeNull();
  });

  it("a tall building gets a gearless machine in every package, and a tower is left to a quotation", () => {
    expect(packageChoice(list, "STANDARD", "630", 15).machine).toBe("GEARED");
    const tall = packageChoice(list, "STANDARD", "630", 16);
    expect(tall.machine).toBe("GEARLESS");
    expect(liftPrice(list, tall)).toBe(220_000 + 11 * 10_000 + 25_000);
    expect(liftPrice(list, { ...tall, machine: "GEARED" })).toBeNull();
    expect(liftPrice(list, packageChoice(list, "STANDARD", "630", 21))).toBeNull();
  });

  it("is shown as a range, rounded outward to thousands", () => {
    expect(liftEstimate(list, choice())).toEqual({ low: 200_000, high: 220_000 });
    expect(liftRange(203_400, 10)).toEqual({ low: 203_000, high: 224_000 });
    expect(liftRange(1_500, 10)).toEqual({ low: 1_500, high: 1_650 });
  });

  it("maintenance goes by the number of stops", () => {
    expect(maintenanceEstimate(list, "STANDARD", 4)).toEqual({ low: 400, high: 440 });
    expect(maintenanceEstimate(list, "STANDARD", 5)).toEqual({ low: 600, high: 660 });
    expect(maintenanceEstimate(list, "STANDARD", 11)).toBeNull();
    expect(maintenanceEstimate(list, "ECONOMY", 4)).toBeNull();
  });

  it("offers the package's own doors and machine first, then what it can price", () => {
    expect(pricedChoices(list, "STANDARD", "450")).toEqual({ doors: ["SEMI_AUTOMATIC", "AUTOMATIC"], machines: ["GEARED", "GEARLESS"] });
    expect(pricedChoices(list, "PREMIUM", "450").doors[0]).toBe("AUTOMATIC");
    expect(pricedChoices(list, "PREMIUM", "320")).toEqual({ doors: [], machines: [] });
    expect(pricedChoices({ ...list, automaticDoors: { cabin: null, perStop: null } }, "STANDARD", "450").doors).toEqual(["SEMI_AUTOMATIC"]);
  });
});

describe("keeping the list sensible", () => {
  it("a sensible list has nothing to say", () => {
    expect(liftWarnings(testList())).toEqual([]);
    expect(liftWarnings(emptyElevatorRateCard())).toEqual([]);
  });

  it("points at what a customer would find odd", () => {
    const list = testList();
    list.packages.STANDARD.prices["630"] = 195_000;
    list.packages.PREMIUM.prices["630"] = 190_000;
    list.packages.ECONOMY.perFloor = null;
    list.automaticDoors.perStop = null;
    list.gearless = null;
    expect(liftWarnings(list)).toEqual(
      expect.arrayContaining([
        { kind: "BIGGER_IS_CHEAPER", tier: "STANDARD", capacity: "630", than: "450" },
        { kind: "BIGGER_IS_CHEAPER", tier: "PREMIUM", capacity: "630", than: "450" },
        { kind: "BETTER_IS_CHEAPER", tier: "PREMIUM", than: "STANDARD", capacity: "630" },
        { kind: "NO_FLOOR_PRICE", tier: "ECONOMY" },
        { kind: "NO_DOORS_PRICE" },
        { kind: "NO_MACHINE_PRICE" },
      ]),
    );
    const steep = testList();
    steep.packages.ECONOMY.perFloor = 25_000;
    expect(liftWarnings(steep)).toContainEqual({ kind: "FEW_FLOORS_FREE", tier: "ECONOMY", capacity: "320" });
  });

  it("raises every lift price together, and leaves maintenance", () => {
    const up = changeAll(testList(), 10);
    expect(up.packages.STANDARD.prices).toEqual({ "320": 198_000, "450": 220_000, "630": 242_000, "1000": 330_000 });
    expect(up.packages.STANDARD.perFloor).toBe(11_000);
    expect(up.packages.ECONOMY.prices["1000"]).toBeNull();
    expect(up.packages.STANDARD.maintenance).toEqual(testList().packages.STANDARD.maintenance);
    expect(up.automaticDoors).toEqual({ cabin: 13_000, perStop: 3_500 });
    expect(up.gearless).toBe(27_500);
  });

  it("one real quotation sets its package, the other two stay", () => {
    const list = testList();
    const quoted = choice({ floors: 6, doors: "AUTOMATIC" });
    // 210,000 for the lift and 33,000 for its doors; it was quoted at 264,000.
    const fitted = fitPrices(list, quoted, 264_000)!;
    expect(liftPrice(fitted, quoted)).toBe(264_000);
    expect(fitted.packages.STANDARD.prices["450"]).toBe(220_000);
    expect(fitted.packages.STANDARD.perFloor).toBe(11_000);
    expect(fitted.packages.PREMIUM).toEqual(list.packages.PREMIUM);
    // The other packages by the same ratio, when asked.
    const all = fitPrices(list, quoted, 264_000, ["ECONOMY", "STANDARD", "PREMIUM"])!;
    expect(all.packages.STANDARD).toEqual(fitted.packages.STANDARD);
    expect(all.packages.ECONOMY.prices["450"]).toBe(Math.round((list.packages.ECONOMY.prices["450"]! * 1.1) / 1000) * 1000);
    expect(fitPrices(list, choice({ tier: "ECONOMY", capacity: "1000" }), 500_000)).toBeNull();
    expect(fitPrices(list, quoted, 20_000)).toBeNull();
  });
});
