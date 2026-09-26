import { Test } from "@nestjs/testing";
import { LoyaltyService } from "./loyalty.service";
import { PrismaService } from "../prisma/prisma.service";

/**
 * LoyaltyService unit tests — tier computation, the loss-proof margin guard,
 * and the monthly cap. Prisma is mocked; settings come from LOYALTY_DEFAULTS
 * (no rows) unless a test injects rows.
 */
describe("LoyaltyService", () => {
  let service: LoyaltyService;
  let prisma: {
    systemSetting: { findMany: jest.Mock };
    order: { aggregate: jest.Mock };
  };

  /** deliveredValue → first aggregate call; monthlyUsed → second (when reached). */
  const mockAggregates = (deliveredValue: number, monthlyUsed = 0) => {
    prisma.order.aggregate.mockImplementation(({ where }: any) =>
      where.loyaltyDiscount
        ? Promise.resolve({ _sum: { loyaltyDiscount: monthlyUsed } })
        : Promise.resolve({ _sum: { total: deliveredValue } })
    );
  };

  beforeEach(async () => {
    prisma = {
      systemSetting: { findMany: jest.fn().mockResolvedValue([]) },
      order: { aggregate: jest.fn() },
    };

    const module = await Test.createTestingModule({
      providers: [LoyaltyService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get(LoyaltyService);
  });

  describe("getProfile — tiers and progress", () => {
    it("is BRONZE below the silver threshold, with progress toward SILVER", async () => {
      mockAggregates(20000);
      const p = await service.getProfile("u1");
      expect(p.tier).toBe("BRONZE");
      expect(p.discountPercent).toBe(0);
      expect(p.nextTier).toBe("SILVER");
      expect(p.amountToNextTier).toBe(30000); // 50000 - 20000
      expect(p.progressToNextTier).toBeCloseTo(0.4);
    });

    it("is SILVER at 50k+ with 1% and progress toward GOLD", async () => {
      mockAggregates(80000);
      const p = await service.getProfile("u1");
      expect(p.tier).toBe("SILVER");
      expect(p.discountPercent).toBe(1);
      expect(p.nextTier).toBe("GOLD");
      expect(p.amountToNextTier).toBe(70000); // 150000 - 80000
      expect(p.progressToNextTier).toBeCloseTo(0.3); // (80k-50k)/(150k-50k)
    });

    it("is GOLD at 150k+ with 2% and no next tier", async () => {
      mockAggregates(200000);
      const p = await service.getProfile("u1");
      expect(p.tier).toBe("GOLD");
      expect(p.discountPercent).toBe(2);
      expect(p.nextTier).toBeNull();
      expect(p.amountToNextTier).toBeNull();
    });

    it("forces BRONZE / 0% when the program is disabled", async () => {
      prisma.systemSetting.findMany.mockResolvedValue([
        { key: "loyalty_enabled", value: "0" },
      ]);
      mockAggregates(500000);
      const p = await service.getProfile("u1");
      expect(p.enabled).toBe(false);
      expect(p.tier).toBe("BRONZE");
      expect(p.discountPercent).toBe(0);
    });
  });

  describe("computeOrderDiscount — loss-proof guard", () => {
    it("gives tierPercent × itemsTotal when well under the margin guard", async () => {
      mockAggregates(200000); // GOLD, 2%
      const r = await service.computeOrderDiscount("u1", 10000, 500);
      // byTier = 200, guard = 250 → 200
      expect(r.tier).toBe("GOLD");
      expect(r.discount).toBe(200);
    });

    it("never exceeds half the order margin (banded large order)", async () => {
      mockAggregates(200000); // GOLD, 2%
      const r = await service.computeOrderDiscount("u1", 300000, 6500);
      // byTier = 6000, guard = 3250 → 3250: platform always keeps ≥ half its margin
      expect(r.discount).toBe(3250);
    });

    it("respects the remaining monthly cap", async () => {
      mockAggregates(200000, 4900); // GOLD, 4900 of 5000 cap already used
      const r = await service.computeOrderDiscount("u1", 10000, 500);
      // byTier = 200, guard = 250, capRemaining = 100 → 100
      expect(r.discount).toBe(100);
    });

    it("returns zero for BRONZE customers", async () => {
      mockAggregates(1000);
      const r = await service.computeOrderDiscount("u1", 10000, 500);
      expect(r.tier).toBe("BRONZE");
      expect(r.discount).toBe(0);
    });

    it("returns zero when margin is zero (no funding source)", async () => {
      mockAggregates(200000);
      const r = await service.computeOrderDiscount("u1", 10000, 0);
      expect(r.discount).toBe(0);
    });

    it("returns zero when the program is disabled", async () => {
      prisma.systemSetting.findMany.mockResolvedValue([
        { key: "loyalty_enabled", value: "0" },
      ]);
      mockAggregates(200000);
      const r = await service.computeOrderDiscount("u1", 10000, 500);
      expect(r.discount).toBe(0);
    });
  });

  describe("assertMonthlyCapInTx — concurrent checkouts", () => {
    const tx = () => ({
      $queryRaw: jest.fn().mockResolvedValue([]),
      order: { aggregate: jest.fn() },
    });

    /** SQL text of a tagged-template $queryRaw call. */
    const sqlOf = (call: any[]) => (Array.isArray(call[0]) ? call[0].join("?") : String(call[0]));

    it("locks the user row and re-reads the spent total with a locking read", async () => {
      const t = tx();
      t.$queryRaw
        .mockResolvedValueOnce([]) // user row lock
        .mockResolvedValueOnce([{ used: 4000 }]);
      await expect(service.assertMonthlyCapInTx(t as any, "u1", 1000)).resolves.toBeUndefined();
      expect(t.$queryRaw).toHaveBeenCalledTimes(2);
      expect(sqlOf(t.$queryRaw.mock.calls[0])).toMatch(/FROM users[\s\S]*FOR UPDATE/);
      // Under REPEATABLE READ the checkout's snapshot was taken by an earlier
      // plain read, so a plain aggregate here could miss an order another
      // checkout just committed. A locking read always sees the latest rows.
      expect(sqlOf(t.$queryRaw.mock.calls[1])).toMatch(/SUM\(loyaltyDiscount\)[\s\S]*FOR SHARE/);
      expect(t.order.aggregate).not.toHaveBeenCalled();
      expect(prisma.order.aggregate).not.toHaveBeenCalled();
    });

    it("409s when a concurrent order already used the rest of the cap", async () => {
      const t = tx();
      // Default cap 5000; another checkout committed 4500 in the meantime.
      t.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ used: "4500.00" }]);
      // Customer-facing: Egyptian Arabic, and tells them to retry (the
      // discount is recomputed on the next attempt).
      await expect(service.assertMonthlyCapInTx(t as any, "u1", 1000)).rejects.toThrow(
        /خصم الولاء الشهري[\s\S]*حاول تاني/
      );
    });

    it("is a no-op for an order with no discount", async () => {
      const t = tx();
      await service.assertMonthlyCapInTx(t as any, "u1", 0);
      expect(t.$queryRaw).not.toHaveBeenCalled();
    });
  });
});
