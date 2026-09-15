import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PricingEngineService, PricingContext } from './pricing-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Exhaustive unit tests for the pricing-engine math (no controller — service
 * only). Covers commission rate/cap, the minimum-margin and above-max-supplier
 * guards, rounding, the no-stock fallback, and — critically — the
 * getItemPrice active+verified supplier filter (a previously-fixed hardening
 * item: listings from deactivated or unverified suppliers must never drive the
 * public price or count as stock). See pricing-engine.service.ts:267-283.
 */
describe('PricingEngineService', () => {
  let service: PricingEngineService;
  let prisma: MockPrisma;

  // Helper: stub getCommissionConfig's SystemSetting reads for the LEGACY flat
  // rate+cap scheme. A present-but-blank `commission_bands` row disables the
  // (now-default) degressive bands so the flat math below is what runs.
  const stubConfig = (rate: number, maxCap: number, minMargin: number) => {
    prisma.systemSetting.findUnique.mockImplementation(({ where }: any) => {
      switch (where.key) {
        case 'commission_rate':
          return Promise.resolve({ value: String(rate) });
        case 'commission_max_cap_egp':
          return Promise.resolve({ value: String(maxCap) });
        case 'minimum_margin_rate':
          return Promise.resolve({ value: String(minMargin) });
        case 'commission_bands':
          // Blank value → bands inactive → legacy flat rate + cap applies.
          return Promise.resolve({ value: '' });
        default:
          return Promise.resolve(null);
      }
    });
  };

  beforeEach(async () => {
    prisma = createMockPrisma([
      'systemSetting',
      'supplierListing',
      'order',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingEngineService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(PricingEngineService);
  });

  describe('calculatePrice — commission, cap, margin, rounding', () => {
    it('applies commission = supplierPrice * rate when below the cap', async () => {
      // Single supplier so it is "best". rate 3% of 1000 = 30 (< cap 1000).
      stubConfig(0.03, 1000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i1',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 1000, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);

      // initialPrice = 1000 + 30 = 1030. minRequired = 1000*1.01 = 1010.
      // minAboveMax = 1000*1.01 = 1010. final = max(1030,1010,1010) = 1030.
      expect(res.commission).toBe(30);
      expect(res.commissionRate).toBe(0.03);
      expect(res.finalPrice).toBe(1030);
      expect(res.internalSupplierPrice).toBe(1000);
      expect(res.adminMargin).toBe(30);
      expect(res.selectedSupplierId).toBe('s1');
    });

    it('caps the commission at commission_max_cap_egp (tier 2: large supplier price)', async () => {
      // rate 3% of 100000 = 3000 but cap is 1000 -> commission must be 1000.
      stubConfig(0.03, 1000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i2',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 100000, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);

      // commission = min(3000, 1000) = 1000.
      // initial = 101000. minRequired = 100000*1.01 = 101000. final = 101000.
      expect(res.commission).toBe(1000);
      expect(res.finalPrice).toBe(101000);
    });

    it('honours a different commission rate tier (e.g. 5%)', async () => {
      stubConfig(0.05, 100000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i3',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 2000, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // commission = 2000 * 0.05 = 100 (cap is huge).
      expect(res.commission).toBe(100);
      expect(res.commissionRate).toBe(0.05);
      expect(res.finalPrice).toBe(2100);
    });

    it('uses the default degressive bands when no SystemSetting rows exist (auto-created)', async () => {
      // findUnique returns null for every key, so the engine lazily creates the
      // default bands (5% / 3% / 1.5%) and minimum_margin_rate (1%), then prices
      // off the bands — this is the NEW default scheme (flat rate+cap is only a
      // fallback for a blank bands row).
      prisma.systemSetting.findUnique.mockResolvedValue(null);
      prisma.systemSetting.create.mockResolvedValue({});
      const ctx: PricingContext = {
        itemId: 'i4',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 500, stock: 3, leadTimeDays: 1 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // 500 sits entirely in the first 5% band: commission = 25. final = 525.
      expect(res.commission).toBe(25);
      expect(res.commissionRate).toBeCloseTo(0.05);
      expect(res.finalPrice).toBe(525);
    });

    it('enforces the minimum-margin-rate floor when commission alone is too small', async () => {
      // rate 0 -> commission 0 -> initial = supplier. minMargin 10% must lift it.
      stubConfig(0, 1000, 0.1);
      const ctx: PricingContext = {
        itemId: 'i5',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 1000, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // initial = 1000. minRequired = 1000*1.1 = 1100. final = 1100.
      expect(res.commission).toBe(0);
      expect(res.finalPrice).toBe(1100);
      expect(res.adminMargin).toBe(100);
    });

    it('guarantees final price is above the MAX supplier price across all listings', async () => {
      // best supplier (cheapest) is 1000 but a pricier 5000 listing exists.
      // final must clear 5000 * (1 + minMargin), never settle near 1000.
      stubConfig(0.03, 1000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i6',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 1000, stock: 50, leadTimeDays: 1 },
          { supplierId: 's2', supplierPrice: 5000, stock: 50, leadTimeDays: 1 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // minAboveMax = 5000 * 1.01 = 5050. final = 5050 (>= 5000 always).
      expect(res.finalPrice).toBeGreaterThanOrEqual(5000);
      expect(res.finalPrice).toBe(5050);
    });

    it('rounds the customer price UP to a whole pound, never down', async () => {
      // Prices display without piastres, so a stored 343.99 would show as 344
      // while invoices summed 343.99 — totals that visibly disagree. Rounding
      // up (not to nearest) means the adjustment can only ever add margin.
      stubConfig(0.033, 1000, 0.017);
      const ctx: PricingContext = {
        itemId: 'i7',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 333, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // commission 333×3.3% = 10.989 → unrounded price 343.989 → 344.
      expect(res.finalPrice).toBe(344);
      expect(Number.isInteger(res.finalPrice)).toBe(true);
      expect(res.adminMargin).toBe(res.finalPrice - res.internalSupplierPrice);
      expect(Number.isInteger(Math.round(res.commission * 100))).toBe(true);
    });

    it('keeps a supplier price with piastres intact and still clears it', async () => {
      stubConfig(0.03, 1000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i7b',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 99.5, stock: 5, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // 99.5 + 2.985 = 102.485 → 103; margin is whatever that leaves, positive.
      expect(res.finalPrice).toBe(103);
      expect(res.internalSupplierPrice).toBe(99.5);
      expect(res.adminMargin).toBeCloseTo(3.5, 6);
    });

    it('selects the best supplier (price-weighted) and reports total stock + lowest lead time', async () => {
      stubConfig(0.03, 100000, 0.01);
      const ctx: PricingContext = {
        itemId: 'i8',
        supplierListings: [
          { supplierId: 'cheap', supplierPrice: 1000, stock: 10, leadTimeDays: 5 },
          { supplierId: 'pricey', supplierPrice: 9000, stock: 100, leadTimeDays: 1 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      // price has 50% weight; the cheap one wins despite less stock.
      expect(res.selectedSupplierId).toBe('cheap');
      expect(res.stockAvailability.totalStock).toBe(110);
      expect(res.stockAvailability.lowestLeadTime).toBe(1);
    });

    it('falls back to the average supplier price (no admin margin) when nothing is in stock', async () => {
      // No config read should be needed on this branch.
      const ctx: PricingContext = {
        itemId: 'i9',
        supplierListings: [
          { supplierId: 's1', supplierPrice: 1000, stock: 0, leadTimeDays: 2 },
          { supplierId: 's2', supplierPrice: 2000, stock: 0, leadTimeDays: 2 },
        ],
      };
      const res = await service.calculatePrice(ctx);
      expect(res.finalPrice).toBe(1500); // (1000+2000)/2
      expect(res.selectedSupplierId).toBeUndefined();
      expect(res.stockAvailability.totalStock).toBe(0);
      expect(res.stockAvailability.lowestLeadTime).toBe(999);
    });

    it('throws when there are no supplier listings at all', async () => {
      await expect(
        service.calculatePrice({ itemId: 'i10', supplierListings: [] }),
      ).rejects.toThrow('No supplier listings available for this item');
    });
  });

  describe('getItemPrice — active + verified supplier filter (regression)', () => {
    const baseListing = (overrides: any) => ({
      supplierId: 's',
      supplierPrice: 1000,
      stock: 5,
      leadTimeDays: 2,
      supplier: { isActive: true, isVerified: true },
      ...overrides,
    });

    it('throws BadRequest when the item has no ACTIVE listings', async () => {
      prisma.supplierListing.findMany.mockResolvedValue([]);
      await expect(service.getItemPrice('item-x')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('prices only from active+verified suppliers and ignores the rest', async () => {
      stubConfig(0.03, 100000, 0.01);
      prisma.supplierListing.findMany.mockResolvedValue([
        // unverified pricey supplier — must NOT drive the price or count as stock
        baseListing({
          supplierId: 'unverified',
          supplierPrice: 99999,
          stock: 100,
          supplier: { isActive: true, isVerified: false },
        }),
        // deactivated cheap supplier — must NOT count as stock
        baseListing({
          supplierId: 'inactive',
          supplierPrice: 10,
          stock: 100,
          supplier: { isActive: false, isVerified: true },
        }),
        // the only legitimate supplier
        baseListing({
          supplierId: 'good',
          supplierPrice: 1000,
          stock: 5,
          supplier: { isActive: true, isVerified: true },
        }),
      ]);
      const res = await service.getItemPrice('item-1');

      expect(res.selectedSupplierId).toBe('good');
      expect(res.internalSupplierPrice).toBe(1000);
      // The 99999 unverified price must not appear in the above-max guard.
      expect(res.finalPrice).toBeLessThan(2000);
      // Only the 'good' listing (stock 5) counts; the disabled 200 is excluded.
      expect(res.stockAvailability.totalStock).toBe(5);
    });

    it('returns an unavailable/unpriced result when every active listing is from a disabled/unverified supplier', async () => {
      prisma.supplierListing.findMany.mockResolvedValue([
        baseListing({
          supplierId: 'inactive',
          supplier: { isActive: false, isVerified: true },
        }),
        baseListing({
          supplierId: 'unverified',
          supplier: { isActive: true, isVerified: false },
        }),
      ]);
      const res = await service.getItemPrice('item-2');

      expect(res.finalPrice).toBe(0);
      expect(res.stockAvailability.totalStock).toBe(0);
      expect(res.stockAvailability.lowestLeadTime).toBe(999);
      expect(res.selectedSupplierId).toBeUndefined();
    });
  });
});
