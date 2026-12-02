import { DEFAULT_COMMISSION_BANDS } from "./commission-bands";
import {
  CABIN_COMMISSION_DEFAULT_PERCENT,
  COMMISSION_SETTING_KEYS,
  buildCommissionPolicy,
  cabinCommissionRatePercent,
  cabinManufacturerQuoteRatePercent,
  commissionForSupplierPrice,
  effectiveCommissionRate,
  resolveCommissionScheme,
  resolveMinimumMarginRate,
  resolveProWaiverPct,
} from "./commission-policy";
import { PRO_DISCOUNT_KEYS, capLoyaltyForPro, computeProPrice } from "./pro-discount";

const BANDED = { kind: "BANDED" as const, bands: DEFAULT_COMMISSION_BANDS };

describe("commission resolver — scheme", () => {
  it("missing bands row → the default 5 / 3 / 1.5 % bands", () => {
    expect(resolveCommissionScheme({ bandsRowExists: false })).toEqual(BANDED);
  });

  it("valid bands row → those bands", () => {
    const bands = [{ upTo: 1000, rate: 0.1 }, { upTo: null, rate: 0.02 }];
    expect(resolveCommissionScheme({ bandsRowExists: true, bands: JSON.stringify(bands) })).toEqual({
      kind: "BANDED",
      bands,
    });
  });

  it("invalid / blank bands row → legacy flat rate + cap (defaults 3% / 1000)", () => {
    for (const raw of ["", "not json", "[]", '[{"upTo":5,"rate":0.1}]']) {
      expect(resolveCommissionScheme({ bandsRowExists: true, bands: raw })).toEqual({
        kind: "FLAT_CAPPED",
        rate: 0.03,
        maxCap: 1000,
      });
    }
    expect(
      resolveCommissionScheme({ bandsRowExists: true, bands: "", flatRate: "0.04", flatCap: "250" }),
    ).toEqual({ kind: "FLAT_CAPPED", rate: 0.04, maxCap: 250 });
    // A garbage value never yields NaN prices: it falls back to the default.
    expect(
      resolveCommissionScheme({ bandsRowExists: true, bands: "", flatRate: "abc", flatCap: "x" }),
    ).toEqual({ kind: "FLAT_CAPPED", rate: 0.03, maxCap: 1000 });
  });

  it("minimum margin: missing or garbage → 1%", () => {
    expect(resolveMinimumMarginRate(undefined)).toBe(0.01);
    expect(resolveMinimumMarginRate("nope")).toBe(0.01);
    expect(resolveMinimumMarginRate("0.02")).toBe(0.02);
  });

  it("buildCommissionPolicy reads every key from one row map", () => {
    const policy = buildCommissionPolicy(
      new Map([
        [COMMISSION_SETTING_KEYS.MINIMUM_MARGIN_RATE, "0.015"],
        [PRO_DISCOUNT_KEYS.ENABLED, "true"],
        [PRO_DISCOUNT_KEYS.TECHNICIAN_PCT, "50"],
      ]),
    );
    expect(policy.scheme).toEqual(BANDED);
    expect(policy.minimumMarginRate).toBe(0.015);
    expect(resolveProWaiverPct(policy, "TECHNICIAN")).toBe(50);
    expect(resolveProWaiverPct(policy, "COMPANY")).toBe(0);
    expect(resolveProWaiverPct(policy, null)).toBe(0);
  });
});

describe("commission resolver — band edges (marginal 5% ≤ 25k, 3% ≤ 100k, 1.5% above)", () => {
  const c = (s: number) => commissionForSupplierPrice(s, BANDED);

  it("is exactly 5% up to and including 25,000", () => {
    expect(c(1)).toBeCloseTo(0.05, 10);
    expect(c(24999.99)).toBeCloseTo(1249.9995, 6);
    expect(c(25000)).toBe(1250);
  });

  it("charges 3% only on the slice above 25,000", () => {
    expect(c(25000.01)).toBeCloseTo(1250.0003, 6);
    expect(c(100000)).toBe(3500);
  });

  it("charges 1.5% only on the slice above 100,000", () => {
    expect(c(100000.01)).toBeCloseTo(3500.00015, 6);
    expect(c(300000)).toBe(6500);
  });

  it("is continuous at every edge (no jump when crossing a band)", () => {
    for (const edge of [25000, 100000]) {
      expect(Math.abs(c(edge + 0.01) - c(edge))).toBeLessThan(0.001);
    }
  });

  it("the effective rate falls as the price grows, the amount keeps growing", () => {
    expect(effectiveCommissionRate(10000, BANDED)).toBeCloseTo(0.05, 10);
    expect(effectiveCommissionRate(100000, BANDED)).toBeCloseTo(0.035, 10);
    expect(effectiveCommissionRate(300000, BANDED)).toBeLessThan(effectiveCommissionRate(100000, BANDED));
    expect(c(300000)).toBeGreaterThan(c(100000));
  });

  it("0, negative or non-finite prices cost nothing", () => {
    expect(c(0)).toBe(0);
    expect(c(-5)).toBe(0);
    expect(c(NaN)).toBe(0);
    expect(c(Infinity)).toBe(0);
  });

  it("flat fallback is min(S × rate, cap)", () => {
    const flat = { kind: "FLAT_CAPPED" as const, rate: 0.03, maxCap: 1000 };
    expect(commissionForSupplierPrice(10000, flat)).toBeCloseTo(300, 10);
    expect(commissionForSupplierPrice(100000, flat)).toBe(1000);
  });
});

describe("commission resolver — pro waiver caps", () => {
  // S = 10,000 → C = 500 (5%); R = ceil(max(S + C, S × 1.01)) = 10,500.
  const S = 10000;
  const C = commissionForSupplierPrice(S, BANDED);
  const R = 10500;

  it("waives exactly pct% of the commission, never more", () => {
    const p = computeProPrice({ regularPrice: R, supplierPrice: S, commission: C, waiverPct: 40, minimumMarginRate: 0.01, proMinMarginPct: 0 });
    expect(p!.price).toBe(10300);
    expect(p!.discount).toBe(200);
    expect(p!.discount).toBeLessThanOrEqual((C * 40) / 100);
  });

  it("a 100% waiver is floored at the minimum margin over the supplier", () => {
    const p = computeProPrice({ regularPrice: R, supplierPrice: S, commission: C, waiverPct: 100, minimumMarginRate: 0.01, proMinMarginPct: 0 });
    expect(p!.price).toBe(10100); // S × 1.01
    expect(p!.commissionAfter).toBe(100);
  });

  it("the pro minimum margin wins when it is stricter than the engine's", () => {
    const p = computeProPrice({ regularPrice: R, supplierPrice: S, commission: C, waiverPct: 100, minimumMarginRate: 0.01, proMinMarginPct: 3 });
    expect(p!.price).toBe(10300);
    expect(p!.supplierCeiling).toBeGreaterThanOrEqual(S);
  });

  it("no discount when the floor already equals the regular price, or 0%", () => {
    expect(computeProPrice({ regularPrice: R, supplierPrice: S, commission: C, waiverPct: 100, minimumMarginRate: 0.01, proMinMarginPct: 5 })).toBeNull();
    expect(computeProPrice({ regularPrice: R, supplierPrice: S, commission: C, waiverPct: 0, minimumMarginRate: 0.01, proMinMarginPct: 0 })).toBeNull();
  });

  it("pro + loyalty together stay under the combined cap and the margin floor", () => {
    // regular 10,500, pro discount 200, cap 3% = 315 → loyalty ≤ 115.
    expect(capLoyaltyForPro({ loyaltyDiscount: 500, proDiscount: 200, regularTotal: 10500, marginAfterPro: 300, supplierCost: S, maxCombinedPct: 3, minMarginPct: 0 })).toBe(115);
    // margin after pro 300, keep 2% of 10,000 = 200 → loyalty ≤ 100.
    expect(capLoyaltyForPro({ loyaltyDiscount: 500, proDiscount: 200, regularTotal: 10500, marginAfterPro: 300, supplierCost: S, maxCombinedPct: 0, minMarginPct: 2 })).toBe(100);
  });
});

describe("cabin commission — separate named source", () => {
  it("market quote uses the cabin setting only (default 4%)", () => {
    expect(cabinCommissionRatePercent(undefined)).toBe(CABIN_COMMISSION_DEFAULT_PERCENT);
    expect(cabinCommissionRatePercent(6)).toBe(6);
    expect(cabinCommissionRatePercent(0)).toBe(0);
  });

  it("legacy manufacturer quote: VIP > setting (> 0) > manufacturer default > 2.5", () => {
    expect(cabinManufacturerQuoteRatePercent({ customCommissionRate: 7.5, defaultCommissionRate: 2.5 }, 4)).toBe(7.5);
    expect(cabinManufacturerQuoteRatePercent({ customCommissionRate: null, defaultCommissionRate: 5 }, 4)).toBe(4);
    expect(cabinManufacturerQuoteRatePercent({ customCommissionRate: null, defaultCommissionRate: 5 }, 0)).toBe(5);
    expect(cabinManufacturerQuoteRatePercent({ customCommissionRate: null, defaultCommissionRate: null }, 0)).toBe(2.5);
  });
});
