import { PriceGuardService } from './price-guard.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('PriceGuardService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: PriceGuardService;

  beforeEach(() => {
    prisma = createMockPrisma(['supplierListing']);
    service = new PriceGuardService(prisma as any);
  });

  describe('evaluate (pure logic)', () => {
    it('returns OK when price is within ±25% of the market median', () => {
      const result = service.evaluate(110, [100, 100, 100]);
      expect(result).toEqual({
        verdict: 'OK',
        deviationPct: 10,
        basis: 'MARKET_MEDIAN',
        referencePrice: 100,
      });
    });

    it('returns WARN when deviation exceeds 25% but not 50%', () => {
      const result = service.evaluate(140, [100, 100, 100]);
      expect(result.verdict).toBe('WARN');
      expect(result.deviationPct).toBe(40);
    });

    it('returns REVIEW when deviation exceeds 50% (price too high)', () => {
      const result = service.evaluate(200, [100, 100, 100]);
      expect(result.verdict).toBe('REVIEW');
      expect(result.deviationPct).toBe(100);
    });

    it('returns REVIEW when deviation exceeds 50% downward (fat-finger 10 instead of 10000)', () => {
      const result = service.evaluate(10, [10000, 11000, 9500]);
      expect(result.verdict).toBe('REVIEW');
      expect(result.deviationPct).toBeLessThan(-50);
    });

    it('treats exactly 25% and exactly 50% as non-strict boundaries (spec: strictly greater)', () => {
      expect(service.evaluate(125, [100]).verdict).toBe('OK');
      expect(service.evaluate(150, [100]).verdict).toBe('WARN');
    });

    it('uses the median, not the mean, so one outlier supplier does not skew the reference', () => {
      // mean would be 2575, median is 100
      const result = service.evaluate(300, [100, 100, 10000, 100]);
      expect(result.referencePrice).toBe(100);
      expect(result.verdict).toBe('REVIEW');
    });

    it('computes the median of an even-sized list as the average of the middle pair', () => {
      const result = service.evaluate(150, [100, 200]);
      expect(result.referencePrice).toBe(150);
      expect(result.verdict).toBe('OK');
      expect(result.deviationPct).toBe(0);
    });

    it('falls back to the supplier own last price when there is no market (change > 60% = REVIEW)', () => {
      const result = service.evaluate(50, [], 1000);
      expect(result).toEqual({
        verdict: 'REVIEW',
        deviationPct: -95,
        basis: 'OWN_LAST',
        referencePrice: 1000,
      });
    });

    it('accepts own-price changes of 60% or less without flagging', () => {
      const result = service.evaluate(160, [], 100);
      expect(result.verdict).toBe('OK');
      expect(result.basis).toBe('OWN_LAST');
    });

    it('returns OK with basis NONE when there is no market and no own history', () => {
      const result = service.evaluate(123, []);
      expect(result).toEqual({
        verdict: 'OK',
        deviationPct: null,
        basis: 'NONE',
        referencePrice: null,
      });
    });

    it('ignores non-positive reference prices instead of dividing by zero', () => {
      expect(service.evaluate(100, [0, 0]).basis).toBe('NONE');
      expect(service.evaluate(100, [], 0).basis).toBe('NONE');
    });
  });

  describe('evaluateForItem', () => {
    it('builds the market from other suppliers ACTIVE listings only, excluding the caller', async () => {
      prisma.supplierListing.findMany.mockResolvedValue([
        { supplierPrice: 100 },
        { supplierPrice: 120 },
      ]);

      const result = await service.evaluateForItem('item1', 'supplier1', 220);

      expect(prisma.supplierListing.findMany).toHaveBeenCalledWith({
        where: {
          itemId: 'item1',
          status: 'ACTIVE',
          supplierId: { not: 'supplier1' },
        },
        select: { supplierPrice: true },
      });
      expect(result.verdict).toBe('REVIEW');
      expect(result.referencePrice).toBe(110);
    });

    it('falls back to ownLastPrice when no other supplier lists the item', async () => {
      prisma.supplierListing.findMany.mockResolvedValue([]);

      const result = await service.evaluateForItem('item1', 'supplier1', 200, 100);

      expect(result.basis).toBe('OWN_LAST');
      expect(result.verdict).toBe('REVIEW');
    });
  });

  describe('admin thresholds (settings registry)', () => {
    it('uses the registry defaults when nothing is stored', async () => {
      expect(await service.thresholds()).toEqual({ reviewPct: 50, warnPct: 25, ownChangePct: 60 });
    });

    it('applies thresholds passed by the caller', () => {
      const strict = { reviewPct: 20, warnPct: 5, ownChangePct: 10 };
      expect(service.evaluate(110, [100, 100, 100], null, strict).verdict).toBe('WARN');
      expect(service.evaluate(130, [100, 100, 100], null, strict).verdict).toBe('REVIEW');
      expect(service.evaluate(115, [], 100, strict).verdict).toBe('REVIEW');
    });
  });
});

