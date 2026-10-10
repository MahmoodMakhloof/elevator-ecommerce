import {
  CALCULATOR_TIERS,
  amountKeys,
  defaultPriceItems,
  emptyElevatorRateCard,
  isCellPriced,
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
  const varies = patch.varies ?? "NONE";
  return {
    labelAr: patch.id,
    basis: "FIXED",
    appliesWhen: "ALWAYS",
    ...patch,
    varies,
    amounts: { ...Object.fromEntries(amountKeys(varies).map((k) => [k, null])), ...patch.amounts },
  };
}

/** STANDARD × 630 priced with geared machine and semi-automatic doors. */
function priced(): ElevatorRateCard {
  const card = emptyElevatorRateCard();
  card.items = [
    item({ id: "machine", varies: "TIER_CAPACITY", appliesWhen: "GEARED", amounts: { STANDARD_630: 50000 } }),
    item({ id: "doors", basis: "PER_STOP", varies: "TIER", appliesWhen: "SEMI_AUTOMATIC_DOORS", amounts: { STANDARD: 3000 } }),
    item({ id: "labor", basis: "PER_STOP", amounts: { ALL: 1000 } }),
    item({ id: "supervision", amounts: { ALL: 0 } }),
  ];
  return card;
}

describe("elevator rate card", () => {
  it("the empty card has the default items, every tier, and no price", () => {
    const card = emptyElevatorRateCard();
    expect(card.version).toBe(2);
    expect(card.items.map((i) => i.id)).toEqual(defaultPriceItems().map((i) => i.id));
    expect(Object.keys(card.tiers)).toEqual([...CALCULATOR_TIERS]);
    for (const i of card.items) expect(Object.values(i.amounts).every((v) => v === null)).toBe(true);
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
      card.items[2].amounts.ALL = null; // labour, always included
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("an item for another choice does not block this one", () => {
      const card = priced();
      // Gearless machine and automatic doors left blank: the geared,
      // semi-automatic elevator is still priced.
      card.items.push(item({ id: "gearless", varies: "TIER_CAPACITY", appliesWhen: "GEARLESS" }));
      card.items.push(item({ id: "doors-auto", basis: "PER_STOP", varies: "TIER", appliesWhen: "AUTOMATIC_DOORS" }));
      expect(isCellPriced(card, "STANDARD", "630")).toBe(true);
    });

    it("a zero total does not count", () => {
      const card = emptyElevatorRateCard();
      card.items = [item({ id: "x", amounts: { ALL: 0 } })];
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
      expect(bad([{ ...item({ id: "a" }), amounts: { ALL: -1 } }])).toThrow(/السالب/);
      expect(bad([{ ...item({ id: "a" }), amounts: { ALL: "abc" } }])).toThrow(/رقم/);
      expect(bad([{ ...item({ id: "a" }), labelAr: " " }])).toThrow(/اسم البند/);
      expect(bad([{ ...item({ id: "Bad id" }) }])).toThrow(/معرّف/);
      expect(bad([item({ id: "a" }), item({ id: "a" })])).toThrow(/متكرر/);
      expect(bad([{ ...item({ id: "a" }), basis: "WEEKLY" }])).toThrow(/طريقة الحساب/);
      expect(bad([item({ id: "a" })], { spreadPercent: 80 })).toThrow(/0 لـ 50/);
    });

    it("accepts numeric strings and blanks, keeps only the keys `varies` uses", () => {
      const out = normalizeElevatorRateCard({
        spreadPercent: "15",
        junk: true,
        items: [
          {
            id: "cabin",
            labelAr: " الكابينة ",
            basis: "FIXED",
            appliesWhen: "ALWAYS",
            varies: "CAPACITY",
            amounts: { "630": "90000.555", "450": "", STANDARD: 5 },
          },
        ],
      });
      expect(out.spreadPercent).toBe(15);
      expect(out).not.toHaveProperty("junk");
      expect(out.items[0]).toEqual({
        id: "cabin",
        labelAr: "الكابينة",
        basis: "FIXED",
        appliesWhen: "ALWAYS",
        varies: "CAPACITY",
        amounts: { "320": null, "450": null, "630": 90000.56, "1000": null },
      });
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
