import {
  emptyElevatorRateCard,
  normalizeElevatorRateCard,
  parseStoredElevatorRates,
  rateCardStatus,
  validateElevatorRatesValue,
} from "./elevator-rates";
import { liftPrice, packageChoice } from "./price";

/** A version-2 card (line items × factors) with invented numbers: a stop costs 4,000 plain, 9,000 with automatic doors. */
const version2 = {
  version: 2,
  spreadPercent: 12,
  tierFactors: { ECONOMY: 1, STANDARD: 1.5, PREMIUM: 2 },
  capacityFactors: { "320": 0.8, "450": 1, "630": 1.2, "1000": null },
  items: [
    { id: "machine-geared", labelAr: "ماكينة جير", basis: "FIXED", appliesWhen: "GEARED", price: 50_000, byTier: true, byCapacity: true },
    { id: "machine-gearless", labelAr: "ماكينة جيرلس", basis: "FIXED", appliesWhen: "GEARLESS", price: 70_000, byTier: true, byCapacity: true },
    { id: "doors-semi", labelAr: "أبواب", basis: "PER_STOP", appliesWhen: "SEMI_AUTOMATIC_DOORS", price: 3_000, byTier: false, byCapacity: false },
    { id: "doors-auto", labelAr: "أبواب", basis: "PER_STOP", appliesWhen: "AUTOMATIC_DOORS", price: 8_000, byTier: false, byCapacity: false },
    { id: "labor", labelAr: "التركيب", basis: "PER_STOP", appliesWhen: "ALWAYS", price: 1_000, byTier: false, byCapacity: false },
  ],
  tiers: { STANDARD: { maintenance: { upTo5: 400, from6To10: 600, from11: "" } } },
  legacyV1: { old: true },
};

describe("the lift price list", () => {
  it("starts with three packages and not a single price", () => {
    const card = emptyElevatorRateCard();
    expect(card.version).toBe(3);
    expect(card.packages.STANDARD).toMatchObject({ doors: "SEMI_AUTOMATIC", machine: "GEARED", perFloor: null });
    expect(card.packages.PREMIUM).toMatchObject({ doors: "AUTOMATIC", machine: "GEARLESS" });
    expect(Object.values(card.packages).flatMap((p) => Object.values(p.prices)).every((v) => v === null)).toBe(true);
    expect(card.maxFloors).toEqual(emptyElevatorRateCard().maxFloors);
    expect(rateCardStatus(card)).toEqual({ elevatorEnabled: false, maintenanceEnabled: false });
  });

  it("one written price turns the calculator on, one maintenance price the maintenance page", () => {
    const card = normalizeElevatorRateCard({ packages: { ECONOMY: { prices: { "450": "100000" }, perFloor: "" } } });
    expect(card.packages.ECONOMY.prices).toEqual({ "320": null, "450": 100_000, "630": null, "1000": null });
    expect(rateCardStatus(card)).toEqual({ elevatorEnabled: true, maintenanceEnabled: false });
    expect(rateCardStatus(normalizeElevatorRateCard({ packages: { PREMIUM: { maintenance: { from11: 900 } } } }))).toEqual({ elevatorEnabled: false, maintenanceEnabled: true });
    // Zero is not a price.
    expect(rateCardStatus(normalizeElevatorRateCard({ packages: { ECONOMY: { prices: { "450": 0 } } } })).elevatorEnabled).toBe(false);
  });

  it("drops what it does not know and says in Arabic what is wrong", () => {
    const card = normalizeElevatorRateCard({ packages: { ECONOMY: { prices: { "450": 1, "999": 5 }, secret: 1 }, LUXURY: {} }, extra: true });
    expect(JSON.stringify(card)).not.toMatch(/999|secret|LUXURY|extra/);
    const bad = (patch: object) => () => normalizeElevatorRateCard({ packages: {}, ...patch });
    expect(bad({ packages: { STANDARD: { prices: { "630": "abc" } } } })).toThrow("الفئة المتوسطة — سعر 630 كجم: اكتب رقمًا");
    expect(bad({ packages: { ECONOMY: { perFloor: -1 } } })).toThrow("بالسالب");
    expect(bad({ packages: { ECONOMY: { doors: "SLIDING" } } })).toThrow("الأبواب: قيمة غير معروفة");
    expect(bad({ maxFloors: { "320": 50 } })).toThrow("من 1 إلى 40");
    expect(bad({ gearedMaxFloors: 0 })).toThrow("أعلى مبنى لماكينة الجير: من 1 إلى 40");
    expect(bad({ spreadPercent: 80 })).toThrow("من 0 إلى 50");
    expect(() => normalizeElevatorRateCard([1])).toThrow(/كائن/);
  });

  it("an empty value clears the setting, a broken one is refused, an unreadable stored one is no list", () => {
    for (const nothing of ["", "  {} ", "null"]) expect(validateElevatorRatesValue(nothing)).toBe("");
    expect(() => validateElevatorRatesValue("{oops")).toThrow(/JSON/);
    expect(parseStoredElevatorRates("{oops")).toBeNull();
    expect(parseStoredElevatorRates(undefined)).toBeNull();
  });
});

describe("a card from before the price list", () => {
  const card = normalizeElevatorRateCard(version2);

  it("says the same totals for the building it was read at", () => {
    // Economy, 450 kg, 6 stops: 50,000 + 6 × 4,000.
    expect(card.packages.ECONOMY.prices["450"]).toBe(74_000);
    expect(card.packages.STANDARD.prices).toEqual({ "320": 84_000, "450": 99_000, "630": 114_000, "1000": null });
    expect(card.packages.STANDARD.perFloor).toBe(4_000);
    expect(liftPrice(card, packageChoice(card, "STANDARD", "450", 9))).toBe(115_000);
    expect(card.automaticDoors).toEqual({ cabin: 0, perStop: 5_000 });
    expect(card.gearless).toBe(30_000);
    expect(card.spreadPercent).toBe(12);
    expect(card.packages.STANDARD.maintenance).toEqual({ upTo5: 400, from6To10: 600, from11: null });
  });

  it("the best package is a gearless lift with automatic doors, as the old card priced it", () => {
    // 70,000 × 2 + 6 × 9,000.
    expect(card.packages.PREMIUM).toMatchObject({ doors: "AUTOMATIC", machine: "GEARLESS", perFloor: 9_000 });
    expect(card.packages.PREMIUM.prices["450"]).toBe(194_000);
    const semiOnly = normalizeElevatorRateCard({ ...version2, items: version2.items.filter((i) => i.appliesWhen !== "AUTOMATIC_DOORS") });
    expect(semiOnly.packages.PREMIUM).toMatchObject({ doors: "SEMI_AUTOMATIC", machine: "GEARED" });
    expect(semiOnly.automaticDoors.perStop).toBeNull();
  });

  it("is kept under the list that replaces it, whatever the admin's screen sends", () => {
    expect(card.legacy).toEqual(version2);
    const { legacy: _legacy, ...sent } = card;
    const kept = JSON.parse(validateElevatorRatesValue(JSON.stringify(sent), JSON.stringify(version2)));
    expect(kept.version).toBe(3);
    expect(kept.legacy).toEqual(version2);
    // And stays there on the next save.
    expect(JSON.parse(validateElevatorRatesValue(JSON.stringify(sent), JSON.stringify(kept))).legacy).toEqual(version2);
    expect(JSON.parse(validateElevatorRatesValue(JSON.stringify(sent), null)).legacy).toBeUndefined();
  });

  it("the first card of all gives its maintenance prices, and is kept too", () => {
    const first = { tiers: { ECONOMY: { base: { "450": 1 }, maintenance: { upTo5: 300 } } }, spreadPercent: 5 };
    const read = normalizeElevatorRateCard(first);
    expect(read.packages.ECONOMY.maintenance.upTo5).toBe(300);
    expect(read.spreadPercent).toBe(5);
    expect(rateCardStatus(read).elevatorEnabled).toBe(false);
    expect(read.legacy).toEqual(first);
  });
});
