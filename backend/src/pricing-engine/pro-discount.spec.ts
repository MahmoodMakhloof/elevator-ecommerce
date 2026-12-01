import {
  DEFAULT_PRO_DISCOUNT_SETTINGS,
  PRO_DISCOUNT_KEYS,
  buildProPricingContext,
  capLoyaltyForPro,
  overlayProPrice,
  computeProPrice,
  parseProDiscountSettings,
  proWaiverPct,
  verifiedProType,
} from './pro-discount';
import { DEFAULT_COMMISSION_BANDS, calculateBandedCommission } from './commission-bands';

/**
 * Verified pro discount math: Montra waives part of its own commission;
 * suppliers are untouched. R = regular price, S = supplier, C = commission.
 */
describe('computeProPrice', () => {
  // S = 1000 → C = 5% band = 50 → R = 1050 (1% minimum margin).
  const base = {
    regularPrice: 1050,
    supplierPrice: 1000,
    commission: 50,
    minimumMarginRate: 0.01,
    proMinMarginPct: 0,
  };

  it('0% waiver → no pro price (regular)', () => {
    expect(computeProPrice({ ...base, waiverPct: 0 })).toBeNull();
  });

  it('50% waiver takes half of the commission off', () => {
    const r = computeProPrice({ ...base, waiverPct: 50 })!;
    expect(r.price).toBe(1025);
    expect(r.discount).toBe(25);
    expect(r.commissionBefore).toBe(50);
    expect(r.commissionAfter).toBe(25);
    expect(r.waiverPct).toBe(50);
    // Planner ceiling keeps ≥ 1% margin on whichever supplier is picked.
    expect(r.supplierCeiling).toBe(1014.85);
    expect(r.supplierCeiling * 1.01 <= r.price).toBe(true);
  });

  it('100% waiver stops at the engine minimum margin (never at cost)', () => {
    const r = computeProPrice({ ...base, waiverPct: 100 })!;
    expect(r.price).toBe(1010);
    expect(r.commissionAfter).toBe(10);
    expect(r.supplierCeiling).toBe(1000);
  });

  it('the stricter minimum margin wins (pro setting above the engine rate)', () => {
    const r = computeProPrice({ ...base, waiverPct: 50, proMinMarginPct: 3 })!;
    expect(r.price).toBe(1030);
    expect(r.discount).toBe(20);
    // Pro setting below the engine rate: the engine's 1% still applies.
    expect(computeProPrice({ ...base, waiverPct: 100, proMinMarginPct: 0.5 })!.price).toBe(1010);
  });

  it('returns null when the minimum margin floor leaves nothing to discount', () => {
    expect(computeProPrice({ ...base, waiverPct: 100, proMinMarginPct: 5 })).toBeNull();
    expect(computeProPrice({ ...base, waiverPct: 100, proMinMarginPct: 50 })).toBeNull();
  });

  it('never charges more than the regular price', () => {
    // A regular price below the floor (inconsistent input) must not go up.
    expect(computeProPrice({ ...base, regularPrice: 1005, waiverPct: 100 })).toBeNull();
    for (const pct of [1, 10, 33, 50, 99, 100]) {
      const r = computeProPrice({ ...base, waiverPct: pct });
      if (r) expect(r.price < base.regularPrice).toBe(true);
    }
  });

  it('rounds the price up to whole pounds, so the discount never exceeds the waived amount', () => {
    // S = 333.33 → C = 16.67 → R = 350; 33% of C = 5.50 → 344.50 → 345.
    const r = computeProPrice({
      regularPrice: 350,
      supplierPrice: 333.33,
      commission: 16.67,
      waiverPct: 33,
      minimumMarginRate: 0.01,
      proMinMarginPct: 0,
    })!;
    expect(r.price).toBe(345);
    expect(r.discount).toBe(5);
    expect(r.discount <= 16.67 * 0.33).toBe(true);
    expect(Number.isInteger(r.price)).toBe(true);
    expect(r.commissionBefore).toBe(16.67);
    expect(r.commissionAfter).toBe(11.67);
  });

  it('works on degressive bands (large ticket)', () => {
    const c = calculateBandedCommission(300000, DEFAULT_COMMISSION_BANDS);
    expect(c).toBe(6500);
    const r = computeProPrice({
      regularPrice: 306500,
      supplierPrice: 300000,
      commission: c,
      waiverPct: 40,
      minimumMarginRate: 0.01,
      proMinMarginPct: 0,
    })!;
    expect(r.price).toBe(303900);
    expect(r.discount).toBe(2600);
  });

  it('only waives the commission, not the dearer-supplier floor uplift', () => {
    // S = 1000, dearest credible supplier 1200 → R = ceil(1212) = 1212.
    const r = computeProPrice({ ...base, regularPrice: 1212, waiverPct: 100 })!;
    expect(r.price).toBe(1162);
    expect(r.discount).toBe(50);
    expect(r.commissionBefore).toBe(212);
    expect(r.commissionAfter).toBe(162);
  });

  it('refuses nonsense inputs', () => {
    expect(computeProPrice({ ...base, commission: 0, waiverPct: 100 })).toBeNull();
    expect(computeProPrice({ ...base, supplierPrice: 0, waiverPct: 100 })).toBeNull();
    expect(computeProPrice({ ...base, regularPrice: NaN, waiverPct: 100 })).toBeNull();
    // Out-of-range percentages are clamped.
    expect(computeProPrice({ ...base, waiverPct: 250 })!.price).toBe(1010);
    expect(computeProPrice({ ...base, waiverPct: -10 })).toBeNull();
  });
});

describe('pro discount settings', () => {
  it('defaults to off', () => {
    expect(parseProDiscountSettings({})).toEqual(DEFAULT_PRO_DISCOUNT_SETTINGS);
  });

  it('parses and clamps stored values', () => {
    const s = parseProDiscountSettings({
      [PRO_DISCOUNT_KEYS.ENABLED]: '1',
      [PRO_DISCOUNT_KEYS.TECHNICIAN_PCT]: '150',
      [PRO_DISCOUNT_KEYS.COMPANY_PCT]: 'abc',
      [PRO_DISCOUNT_KEYS.MIN_MARGIN_PCT]: '-5',
    });
    expect(s).toEqual({ enabled: true, technicianPct: 100, companyPct: 0, minMarginPct: 0, maxCombinedPct: 0 });
    expect(parseProDiscountSettings({ [PRO_DISCOUNT_KEYS.ENABLED]: 'true' }).enabled).toBe(true);
    expect(parseProDiscountSettings({ [PRO_DISCOUNT_KEYS.ENABLED]: '0' }).enabled).toBe(false);
  });

  it('picks the percentage by pro type; 0 when disabled, guest or unverified', () => {
    const on = { enabled: true, technicianPct: 30, companyPct: 60, minMarginPct: 0, maxCombinedPct: 0 };
    expect(proWaiverPct(on, 'TECHNICIAN')).toBe(30);
    expect(proWaiverPct(on, 'COMPANY')).toBe(60);
    expect(proWaiverPct(on, null)).toBe(0);
    expect(proWaiverPct(on, undefined)).toBe(0);
    expect(proWaiverPct({ ...on, enabled: false }, 'COMPANY')).toBe(0);
  });

  it('company and technician get different prices from the same item', () => {
    const on = { enabled: true, technicianPct: 20, companyPct: 80, minMarginPct: 0, maxCombinedPct: 0 };
    const price = (t: 'TECHNICIAN' | 'COMPANY') =>
      computeProPrice({
        regularPrice: 1050,
        supplierPrice: 1000,
        commission: 50,
        waiverPct: proWaiverPct(on, t),
        minimumMarginRate: 0.01,
        proMinMarginPct: on.minMarginPct,
      })!.price;
    expect(price('TECHNICIAN')).toBe(1040);
    expect(price('COMPANY')).toBe(1010);
  });

  it('verifiedProType needs both verification and a known type', () => {
    expect(verifiedProType(null)).toBeNull();
    expect(verifiedProType({ proVerifiedAt: null, proType: 'COMPANY' })).toBeNull();
    expect(verifiedProType({ proVerifiedAt: new Date(), proType: null })).toBeNull();
    expect(verifiedProType({ proVerifiedAt: new Date(), proType: 'OTHER' })).toBeNull();
    expect(verifiedProType({ proVerifiedAt: new Date(), proType: 'TECHNICIAN' })).toBe('TECHNICIAN');
    expect(verifiedProType({ proVerifiedAt: '2026-11-30', proType: 'COMPANY' })).toBe('COMPANY');
  });

  describe('pro + loyalty together (capLoyaltyForPro)', () => {
    // 10,000 regular items; pro took 100 (1%); loyalty grants 100 (1%).
    const base = { loyaltyDiscount: 100, proDiscount: 100, regularTotal: 10_000, marginAfterPro: 1_200, supplierCost: 8_700 };

    it('stacks both when no limit is set', () => {
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 0, minMarginPct: 0 })).toBe(100);
    });

    it('trims loyalty to the combined cap (1.5% of 10,000 = 150 total → 50 loyalty)', () => {
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 1.5, minMarginPct: 0 })).toBe(50);
    });

    it('drops loyalty when the pro discount alone reaches the cap', () => {
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 1, minMarginPct: 0 })).toBe(0);
    });

    it('keeps the minimum margin after both discounts', () => {
      // keep 13% of 8,700 = 1,131 → only 69 of margin left for loyalty
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 0, minMarginPct: 13 })).toBe(69);
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 0, minMarginPct: 20 })).toBe(0);
    });

    it('applies the stricter of the two limits and never goes negative', () => {
      expect(capLoyaltyForPro({ ...base, maxCombinedPct: 1.5, minMarginPct: 13 })).toBe(50);
      expect(capLoyaltyForPro({ ...base, loyaltyDiscount: 0, maxCombinedPct: 5, minMarginPct: 0 })).toBe(0);
    });
  });

  describe('list overlay (buildProPricingContext + overlayProPrice)', () => {
    const on = { ...DEFAULT_PRO_DISCOUNT_SETTINGS, enabled: true, technicianPct: 50, companyPct: 100 };

    it('no context for guests, a disabled discount or a 0% type', () => {
      expect(buildProPricingContext(null, on, 0.01)).toBeNull();
      expect(buildProPricingContext('TECHNICIAN', { ...on, enabled: false }, 0.01)).toBeNull();
      expect(buildProPricingContext('TECHNICIAN', { ...on, technicianPct: 0 }, 0.01)).toBeNull();
      expect(buildProPricingContext('COMPANY', on, 0.01)).toEqual({
        proType: 'COMPANY', waiverPct: 100, minimumMarginRate: 0.01, proMinMarginPct: 0,
      });
    });

    it('matches computeProPrice on the regular result (what checkout charges)', () => {
      const ctx = buildProPricingContext('TECHNICIAN', on, 0.01)!;
      const regular = { finalPrice: 1050, internalSupplierPrice: 1000, commission: 50 };
      expect(overlayProPrice(regular, ctx)).toEqual(
        computeProPrice({
          regularPrice: 1050, supplierPrice: 1000, commission: 50,
          waiverPct: 50, minimumMarginRate: 0.01, proMinMarginPct: 0,
        }),
      );
      expect(overlayProPrice(regular, ctx)!.price).toBe(1025);
    });

    it('leaves unpriceable / out-of-stock results and null contexts alone', () => {
      const ctx = buildProPricingContext('COMPANY', on, 0.01)!;
      expect(overlayProPrice({ finalPrice: 1000 }, ctx)).toBeNull();
      expect(overlayProPrice({ finalPrice: 1050, internalSupplierPrice: 1000, commission: 50 }, null)).toBeNull();
    });
  });
});
