import {
  CALCULATOR_CAPACITIES,
  CALCULATOR_TIERS,
  emptyElevatorRateCard,
  normalizeElevatorRateCard,
  parseStoredElevatorRates,
  publicCalculatorConfig,
  rateCardStatus,
  validateElevatorRatesValue,
} from "./elevator-rates";

/** A card with exactly one priced cell (STANDARD × 630) and installation. */
function oneCell() {
  const card = emptyElevatorRateCard();
  card.installation = { fixed: 1000, perStop: 100 };
  card.tiers.STANDARD.capacities["630"] = { base: 50000, perExtraStop: 2000 };
  return card;
}

describe("elevator rate card", () => {
  it("the empty card has every tier and capacity but no price", () => {
    const card = emptyElevatorRateCard();
    expect(Object.keys(card.tiers)).toEqual([...CALCULATOR_TIERS]);
    for (const t of CALCULATOR_TIERS) {
      expect(Object.keys(card.tiers[t].capacities)).toEqual([...CALCULATOR_CAPACITIES]);
    }
    expect(JSON.stringify(card)).not.toMatch(/:\s*[1-9]\d{2,}/); // no amounts, only baseStops/spread
    expect(card.baseStops).toBe(4);
    expect(card.spreadPercent).toBe(10);
    expect(rateCardStatus(card)).toEqual({ elevatorEnabled: false, maintenanceEnabled: false });
  });

  describe("completeness", () => {
    it("one priced cell plus installation enables the elevator estimate", () => {
      expect(rateCardStatus(oneCell())).toEqual({ elevatorEnabled: true, maintenanceEnabled: false });
    });

    it("a priced cell without installation is not enough", () => {
      const card = oneCell();
      card.installation.perStop = null;
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("a cell missing its extra-stop price does not count", () => {
      const card = oneCell();
      card.tiers.STANDARD.capacities["630"].perExtraStop = null;
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("a zero base price does not count", () => {
      const card = oneCell();
      card.tiers.STANDARD.capacities["630"].base = 0;
      expect(rateCardStatus(card).elevatorEnabled).toBe(false);
    });

    it("zero installation is allowed (included in equipment)", () => {
      const card = oneCell();
      card.installation = { fixed: 0, perStop: 0 };
      expect(rateCardStatus(card).elevatorEnabled).toBe(true);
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

    it("rejects negative, non-numeric and out-of-range values", () => {
      const bad = (patch: object) => () => validateElevatorRatesValue(JSON.stringify({ ...oneCell(), ...patch }));
      expect(bad({ installation: { fixed: -1, perStop: 0 } })).toThrow(/السالب/);
      expect(bad({ installation: { fixed: "abc", perStop: 0 } })).toThrow(/رقم/);
      expect(bad({ baseStops: 1 })).toThrow(/2 لـ 40/);
      expect(bad({ baseStops: 4.5 })).toThrow(/صحيح/);
      expect(bad({ spreadPercent: 80 })).toThrow(/0 لـ 50/);
    });

    it("accepts numeric strings and blanks, drops unknown keys", () => {
      const out = normalizeElevatorRateCard({
        baseStops: "5",
        spreadPercent: "15",
        junk: true,
        installation: { fixed: "2500", perStop: "" },
        tiers: { PREMIUM: { capacities: { "1000": { base: "900000.555", perExtraStop: 1 } }, extra: 1 } },
      });
      expect(out.baseStops).toBe(5);
      expect(out.spreadPercent).toBe(15);
      expect(out.installation).toEqual({ fixed: 2500, perStop: null });
      expect(out.tiers.PREMIUM.capacities["1000"]).toEqual({ base: 900000.56, perExtraStop: 1 });
      expect(out).not.toHaveProperty("junk");
      expect(out.tiers.PREMIUM).not.toHaveProperty("extra");
      expect(out.tiers.ECONOMY.capacities["320"]).toEqual({ base: null, perExtraStop: null });
    });

    it("round-trips through the stored JSON", () => {
      const stored = validateElevatorRatesValue(JSON.stringify(oneCell()));
      expect(parseStoredElevatorRates(stored)).toEqual(oneCell());
    });

    it("an unreadable stored value reads as no card", () => {
      expect(parseStoredElevatorRates("{bad")).toBeNull();
      expect(parseStoredElevatorRates(null)).toBeNull();
      expect(parseStoredElevatorRates('{"baseStops": 99}')).toBeNull();
    });
  });

  describe("public config", () => {
    it("is disabled with no card, an empty card, or garbage", () => {
      expect(publicCalculatorConfig(null)).toEqual({ enabled: false });
      expect(publicCalculatorConfig(JSON.stringify(emptyElevatorRateCard()))).toEqual({ enabled: false });
      expect(publicCalculatorConfig("not json")).toEqual({ enabled: false });
    });

    it("serves the normalized card once something is priced", () => {
      const cfg = publicCalculatorConfig(JSON.stringify(oneCell()));
      expect(cfg).toEqual({ enabled: true, elevatorEnabled: true, maintenanceEnabled: false, rates: oneCell() });
    });
  });
});
