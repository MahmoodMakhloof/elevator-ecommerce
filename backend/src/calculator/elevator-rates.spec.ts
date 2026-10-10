import {
  CALCULATOR_TIERS,
  defaultPriceItems,
  emptyElevatorRateCard,
  isCellPriced,
  itemAmount,
  normalizeElevatorRateCard,
  parseStoredElevatorRates,
  publicCalculatorConfig,
  rateCardStatus,
  validateElevatorRatesValue,
  type ElevatorRateCard,
  type PriceItem,
} from "./elevator-rates";

/** Test fixture only — never real prices. */
function item(patch: Partial<PriceItem> & Pick<PriceItem, "id">): PriceItem {
  return {
    labelAr: patch.id,
    basis: "FIXED",
    appliesWhen: "ALWAYS",
    price: null,
    byTier: false,
    byCapacity: false,
    ...patch,
  };
}

/** STANDARD (×1.5) × 630 (×1.2) priced with a geared machine and semi-automatic doors. */
function priced(): ElevatorRateCard {
  const card = emptyElevatorRateCard();
  card.tierFactors.STANDARD = 1.5;
  card.capacityFactors["630"] = 1.2;
  card.items = [
    item({ id: "machine", appliesWhen: "GEARED", price: 50000, byTier: true, byCapacity: true }),
    item({ id: "doors", basis: "PER_STOP", appliesWhen: "SEMI_AUTOMATIC_DOORS", price: 3000, byTier: true }),
    item({ id: "labor", basis: "PER_STOP", price: 1000 }),
    item({ id: "supervision", price: 0 }),
  ];
  return card;
}

describe("elevator rate card", () => {
  it("the empty card has the default items, every tier, and no price", () => {
    const card = emptyElevatorRateCard();
    expect(card.version).toBe(2);
    expect(card.items.map((i) => i.id)).toEqual(defaultPriceItems().map((i) => i.id));
    expect(Object.keys(card.tiers)).toEqual([...CALCULATOR_TIERS]);
    for (const i of card.items) expect(i.price).toBeNull();
    expect(Object.values(card.tierFactors).every((v) => v === null)).toBe(true);
    expect(Object.values(card.capacityFactors).every((v) => v === null)).toBe(true);
    expect(card.spreadPercent).toBe(10);
    expect(rateCardStatus(card)).toEqual({ elevatorEnabled: false, maintenanceEnabled: false });
  });

  describe("completeness", () => {
    it("one tier × capacity priced for one choice enables the estimate", () => {
      expect(isCellPriced(priced(), "STANDARD", "630")).toBe(true);
      expect(isCellPriced(priced(), "STANDARD", "450")).toBe(false);
      expect(isCellPriced(priced(), "ECONOMY", "630")).toBe(false);
      expect(rateCardStatus(priced())).toEqual({ elevatorEnabled: true, maintenanceEnabled: false });
    });

    it("an included item without an amount blocks that choice", () => {
      const card = priced();
      card.items[2].price = null; // labour, always included
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("an item for another choice does not block this one", () => {
      const card = priced();
      // Gearless machine and automatic doors left blank: the geared,
      // semi-automatic elevator is still priced.
      card.items.push(item({ id: "gearless", appliesWhen: "GEARLESS", byTier: true }));
      card.items.push(item({ id: "doors-auto", basis: "PER_STOP", appliesWhen: "AUTOMATIC_DOORS" }));
      expect(isCellPriced(card, "STANDARD", "630")).toBe(true);
    });

    it("a zero total does not count", () => {
      const card = emptyElevatorRateCard();
      card.items = [item({ id: "x", price: 0 })];
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("maintenance alone enables the maintenance estimate only", () => {
      const card = emptyElevatorRateCard();
      card.tiers.ECONOMY.maintenance.upTo5 = 600;
      expect(rateCardStatus(card)).toEqual({ elevatorEnabled: false, maintenanceEnabled: true });
    });
  });

  describe("normalize / validate", () => {
    it("clears on empty input", () => {
      expect(validateElevatorRatesValue("")).toBe("");
      expect(validateElevatorRatesValue("  {} ")).toBe("");
      expect(validateElevatorRatesValue("null")).toBe("");
    });

    it("rejects invalid JSON and non-objects", () => {
      expect(() => validateElevatorRatesValue("{oops")).toThrow(/JSON/);
      expect(() => validateElevatorRatesValue("[1,2]")).toThrow(/كائن/);
    });

    it("rejects bad items and amounts", () => {
      const bad = (items: unknown[], extra: object = {}) => () =>
        validateElevatorRatesValue(JSON.stringify({ ...priced(), ...extra, items }));
      expect(bad([{ ...item({ id: "a" }), price: -1 }])).toThrow(/السالب/);
      expect(bad([{ ...item({ id: "a" }), price: "abc" }])).toThrow(/رقم/);
      expect(bad([item({ id: "a" })], { tierFactors: { STANDARD: 0 } })).toThrow(/أكبر من 0/);
      expect(bad([item({ id: "a" })], { capacityFactors: { "630": 99 } })).toThrow(/أكبر من 0/);
      expect(bad([{ ...item({ id: "a" }), labelAr: " " }])).toThrow(/اسم البند/);
      expect(bad([{ ...item({ id: "Bad id" }) }])).toThrow(/معرّف/);
      expect(bad([item({ id: "a" }), item({ id: "a" })])).toThrow(/متكرر/);
      expect(bad([{ ...item({ id: "a" }), basis: "WEEKLY" }])).toThrow(/طريقة الحساب/);
      expect(bad([item({ id: "a" })], { spreadPercent: 80 })).toThrow(/0 لـ 50/);
    });

    it("accepts numeric strings and blanks, drops unknown keys", () => {
      const out = normalizeElevatorRateCard({
        spreadPercent: "15",
        junk: true,
        tierFactors: { ECONOMY: "1", PREMIUM: "1.85" },
        capacityFactors: { "450": 1 },
        items: [
          { id: "cabin", labelAr: " الكابينة ", basis: "FIXED", appliesWhen: "ALWAYS", price: "90000.555", byTier: true, extra: 1 },
        ],
      });
      expect(out.spreadPercent).toBe(15);
      expect(out).not.toHaveProperty("junk");
      expect(out.tierFactors).toEqual({ ECONOMY: 1, STANDARD: null, PREMIUM: 1.85 });
      expect(out.capacityFactors).toEqual({ "320": null, "450": 1, "630": null, "1000": null });
      expect(out.items[0]).toEqual({
        id: "cabin",
        labelAr: "الكابينة",
        basis: "FIXED",
        appliesWhen: "ALWAYS",
        price: 90000.56,
        byTier: true,
        byCapacity: false,
      });
    });

    it("multiplies an item by the factors it depends on", () => {
      const card = priced();
      const [machine, doors, labor] = card.items;
      expect(itemAmount(card, machine, "STANDARD", "630")).toBe(90000); // 50000 × 1.5 × 1.2
      expect(itemAmount(card, doors, "STANDARD", "630")).toBe(4500); // 3000 × 1.5
      expect(itemAmount(card, labor, "ECONOMY", "320")).toBe(1000); // no factor needed
      expect(itemAmount(card, machine, "ECONOMY", "630")).toBeNull(); // ECONOMY factor blank
    });

    it("reads a version-1 card as fresh items, keeping maintenance and the old card", () => {
      const v1 = {
        baseStops: 4,
        spreadPercent: 12,
        installation: { fixed: 1000, perStop: 100 },
        tiers: {
          STANDARD: {
            capacities: { "630": { base: 50000, perExtraStop: 2000 } },
            maintenance: { upTo5: 900, from6To10: null, from11: null },
          },
        },
      };
      const out = normalizeElevatorRateCard(v1);
      expect(out.version).toBe(2);
      expect(out.items.map((i) => i.id)).toEqual(defaultPriceItems().map((i) => i.id));
      expect(out.spreadPercent).toBe(12);
      expect(out.tiers.STANDARD.maintenance.upTo5).toBe(900);
      expect(out.legacyV1).toEqual(v1);
      // …and it survives the admin saving the new card back.
      const again = normalizeElevatorRateCard(JSON.parse(JSON.stringify(out)));
      expect(again.legacyV1).toEqual(v1);
    });

    it("round-trips through the stored JSON", () => {
      const stored = validateElevatorRatesValue(JSON.stringify(priced()));
      expect(parseStoredElevatorRates(stored)).toEqual(priced());
    });

    it("an unreadable stored value reads as no card", () => {
      expect(parseStoredElevatorRates("{bad")).toBeNull();
      expect(parseStoredElevatorRates(null)).toBeNull();
      expect(parseStoredElevatorRates('{"items": [{"id": "x"}]}')).toBeNull();
    });
  });

  describe("public config", () => {
    it("is disabled with no card, an empty card, or garbage", () => {
      expect(publicCalculatorConfig(null)).toEqual({ enabled: false });
      expect(publicCalculatorConfig(JSON.stringify(emptyElevatorRateCard()))).toEqual({ enabled: false });
      expect(publicCalculatorConfig("not json")).toEqual({ enabled: false });
    });

    it("serves the normalized card once something is priced, without the old card", () => {
      const card = { ...priced(), legacyV1: { baseStops: 4 } };
      const cfg = publicCalculatorConfig(JSON.stringify(card));
      expect(cfg).toEqual({ enabled: true, elevatorEnabled: true, maintenanceEnabled: false, rates: priced() });
    });
  });
});
