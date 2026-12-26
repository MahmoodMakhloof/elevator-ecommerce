import { describe, expect, it } from "vitest";
import { emptyPriceList, liftEstimate, liftPrice, type LiftPriceList } from "./price";
import { requestHref } from "./link";
import { TABLE_FLOORS, cellFor, priceRows, tableCapacities, tableTier } from "./price-table";
import { cabinsFor, clampLiftFloors, inBuilding, liftAddress, liftInAddress, perFlat, priceChange, wishedLift, type LiftWish } from "./wish";

/** Round numbers for the tests, not anyone's prices. */
function list(): LiftPriceList {
  const l = emptyPriceList();
  const by = { ECONOMY: 100_000, STANDARD: 200_000, PREMIUM: 400_000 } as const;
  for (const [tier, base] of Object.entries(by) as [keyof typeof by, number][])
    Object.assign(l.packages[tier], { prices: { "320": base, "450": base + 10_000, "630": base + 20_000, "1000": base + 50_000 }, perFloor: 10_000 });
  l.automaticDoors = { cabin: 5_000, perStop: 4_000 };
  l.gearless = 30_000;
  return l;
}
const wish = (patch: Partial<LiftWish> = {}): LiftWish => ({ building: "RESIDENTIAL", floors: 5, tier: "STANDARD", capacity: null, doors: null, machine: null, ...patch });

describe("the lift a visitor's choices come to", () => {
  it("what he did not choose is the usual one in his building", () => {
    expect(wishedLift(list(), wish())).toEqual({ tier: "STANDARD", capacity: "450", floors: 5, doors: "SEMI_AUTOMATIC", machine: "GEARED" });
    expect(wishedLift(list(), wish({ building: "VILLA", floors: 2 }))).toMatchObject({ capacity: "320", floors: 2 });
    expect(wishedLift(list(), wish({ building: "COMMERCIAL" }))).toMatchObject({ capacity: "630", doors: "AUTOMATIC", machine: "GEARED" });
    expect(wishedLift(list(), wish({ building: "HOSPITAL" }))).toMatchObject({ capacity: "1000", doors: "AUTOMATIC" });
    // What he said stands, whatever the building.
    expect(wishedLift(list(), wish({ building: "HOSPITAL", capacity: "630", doors: "SEMI_AUTOMATIC" }))).toMatchObject({ capacity: "630", doors: "SEMI_AUTOMATIC" });
  });

  it("another package comes with its own doors and machine, unless he chose them", () => {
    expect(wishedLift(list(), wish(), "PREMIUM")).toMatchObject({ doors: "AUTOMATIC", machine: "GEARLESS" });
    expect(wishedLift(list(), wish({ doors: "SEMI_AUTOMATIC", machine: "GEARED" }), "PREMIUM")).toMatchObject({ doors: "SEMI_AUTOMATIC", machine: "GEARED" });
  });

  it("a small cabin gives way to a larger one in a tall building, and a tower gets a gearless machine", () => {
    expect(wishedLift(list(), wish({ floors: 6, capacity: "320" })).capacity).toBe("320");
    expect(wishedLift(list(), wish({ floors: 7, capacity: "320" })).capacity).toBe("450");
    expect(wishedLift(list(), wish({ floors: 12, capacity: "320" })).capacity).toBe("630");
    expect(cabinsFor(list(), "STANDARD", 12)).toEqual(["630", "1000"]);
    const tower = wishedLift(list(), wish({ floors: 18, machine: "GEARED" }));
    expect(tower.machine).toBe("GEARLESS");
    // 220,000 + 13 floors × 10,000 + 30,000 for the machine
    expect(liftPrice(list(), tower)).toBe(380_000);
    // Taller than anything on the list: said to need a quotation, never guessed.
    expect(liftEstimate(list(), wishedLift(list(), wish({ floors: 30 })))).toBeNull();
  });

  it("doors or a machine the list does not price fall back to the package's own", () => {
    const l = { ...list(), automaticDoors: { cabin: null, perStop: null }, gearless: null };
    expect(wishedLift(l, wish({ doors: "AUTOMATIC", machine: "GEARLESS" }))).toMatchObject({ doors: "SEMI_AUTOMATIC", machine: "GEARED" });
    expect(liftEstimate(l, wishedLift(l, wish({ building: "COMMERCIAL" })))).not.toBeNull();
  });

  it("with nothing priced the choices still stand", () => {
    const lift = wishedLift(emptyPriceList(), wish({ floors: 8, capacity: "630", doors: "AUTOMATIC" }));
    expect(lift).toMatchObject({ floors: 8, capacity: "630", doors: "AUTOMATIC" });
    expect(liftEstimate(emptyPriceList(), lift)).toBeNull();
  });

  it("floors stay within what the building can have", () => {
    expect([clampLiftFloors(0, "RESIDENTIAL"), clampLiftFloors(99, "RESIDENTIAL"), clampLiftFloors(1, "VILLA"), clampLiftFloors(9, "VILLA"), clampLiftFloors(Number.NaN, "VILLA")]).toEqual([2, 40, 1, 6, 1]);
    expect(inBuilding(wish({ floors: 4 }), "VILLA").floors).toBe(4);
    expect(inBuilding(wish({ floors: 12 }), "VILLA").floors).toBe(3);
    expect(inBuilding(wish({ building: "VILLA", floors: 1 }), "RESIDENTIAL").floors).toBe(5);
  });

  it("says what another choice does to the price, and each flat's part", () => {
    const l = list();
    const lift = wishedLift(l, wish());
    expect(priceChange(l, lift, { doors: "AUTOMATIC" })).toBe(5_000 + 6 * 4_000);
    expect(priceChange(l, lift, { capacity: "320" })).toBe(-10_000);
    expect(priceChange(l, lift, { floors: 6 })).toBe(10_000);
    expect(priceChange(l, lift, { floors: 11 })).toBeNull();
    expect(perFlat({ low: 210_000, high: 231_000 }, 10)).toEqual({ low: 21_000, high: 23_100 });
    expect(perFlat({ low: 100_000, high: 110_000 }, 3)).toEqual({ low: 33_300, high: 36_700 });
  });
});

describe("the calculator's links", () => {
  it("a lift goes into an address and comes back", () => {
    const address = liftAddress({ floors: 8, capacity: "630", tier: "PREMIUM", doors: "AUTOMATIC", machine: "GEARED", building: "COMMERCIAL" });
    expect(address).toBe("floors=8&cabin=630&package=PREMIUM&doors=AUTOMATIC&machine=GEARED&building=COMMERCIAL");
    const lift = { floors: 8, capacity: "630", tier: "PREMIUM", doors: "AUTOMATIC", machine: "GEARED", building: "COMMERCIAL" };
    for (const whole of [address, `#${address}`, `https://montralift.com/elevator-price-calculator#${address}`]) expect(liftInAddress(whole)).toEqual(lift);
    expect(liftInAddress(liftAddress({ floors: 5, capacity: "450", tier: "STANDARD" }))).toEqual({ floors: 5, capacity: "450", tier: "STANDARD" });
  });

  it("another page's fragment is left alone, and a value it does not know is dropped", () => {
    for (const other of ["", "#", "#faq", "#floors=x", "#floors=0"]) expect(liftInAddress(other)).toBeNull();
    expect(liftInAddress("#floors=500&cabin=999&package=GOLD&doors=AUTOMATIC")).toEqual({ floors: 40, doors: "AUTOMATIC" });
    expect(liftInAddress("#floors=9&building=VILLA")).toEqual({ floors: 6, building: "VILLA" });
  });

  it("the request to companies carries the whole lift", () => {
    const params = (href: string) => Object.fromEntries(new URL(href, "https://x.test").searchParams);
    const lift = wishedLift(list(), wish({ floors: 7 }));
    expect(params(requestHref("RESIDENTIAL", 7, lift))).toEqual({ service: "installation", floors: "7", buildingType: "RESIDENTIAL", capacityKg: "450", doorType: "SEMI_AUTOMATIC", machineType: "GEARED", tier: "STANDARD" });
    expect(params(requestHref("HOSPITAL", 4))).toEqual({ service: "maintenance", floors: "4", buildingType: "HOSPITAL" });
  });
});

describe("the price tables", () => {
  it("price every package as it comes, and leave out what is not offered", () => {
    const rows = priceRows(list(), TABLE_FLOORS);
    expect(cellFor(rows, 5, "STANDARD", "450")).toMatchObject({ low: 210_000, high: 231_000, doors: "SEMI_AUTOMATIC", machine: "GEARED" });
    expect(cellFor(rows, 5, "PREMIUM", "450")).toMatchObject({ doors: "AUTOMATIC", machine: "GEARLESS" });
    // Four persons serve up to six floors, six persons up to ten.
    expect(cellFor(rows, 7, "STANDARD", "320")).toBeNull();
    expect(cellFor(rows, 12, "STANDARD", "450")).toBeNull();
    expect(tableTier(rows)).toBe("STANDARD");
    expect(tableCapacities(rows)).toEqual(["320", "450", "630", "1000"]);
    expect(priceRows(emptyPriceList(), TABLE_FLOORS)).toEqual([]);
  });
});
