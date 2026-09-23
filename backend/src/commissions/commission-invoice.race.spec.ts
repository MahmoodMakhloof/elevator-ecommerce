import { CommissionInvoiceService } from "./commission-invoice.service";
import { CommissionInvoiceStatus } from "@prisma/client";

/**
 * Regression tests for commission invoice consistency documented in
 * audit report 05-commission-engine.md.
 *
 * These tests mock Prisma to prove:
 *   - markInvoicePaid atomically decrements trader.commissionBalance by the invoice
 *     amount so concurrent accruals are never overwritten.
 *   - markInvoicePaid locks the traderProfile row with SELECT ... FOR UPDATE.
 *   - generateInvoiceForTrader locks ACCRUED commission records inside the
 *     transaction so phantom records cannot be skipped from invoicing.
 */

describe("CommissionInvoiceService consistency regressions", () => {
  let service: CommissionInvoiceService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      commissionInvoice: {
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn().mockImplementation(({ data }) => ({ ...data, id: "inv-1" })),
        updateMany: jest.fn(),
      },
      commissionRecord: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
      commissionLedgerEntry: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      traderProfile: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const traderLedgerService = { updateLedgerForPeriod: jest.fn() } as any;
    const commissionService = { checkCreditLimit: jest.fn(), notifyTrader: jest.fn() } as any;
    const settingsService = {} as any;

    service = new CommissionInvoiceService(
      prisma,
      traderLedgerService,
      commissionService,
      settingsService
    );
  });

  describe("markInvoicePaid", () => {
    it("CRITICAL: atomically decrements trader.commissionBalance by invoice total", async () => {
      prisma.commissionInvoice.findUnique.mockResolvedValue({
        id: "inv-1",
        status: CommissionInvoiceStatus.ISSUED,
        totalCommission: 1000,
        traderId: "trader-1",
        trader: { id: "trader-1", companyName: "Trader A" },
      });

      // Ledger shows balance 1500 EGP because a new commission accrued after
      // the invoice was issued but before it was paid.
      prisma.commissionLedgerEntry.findFirst.mockResolvedValue({
        balanceAfter: 1500,
      });

      await service.markInvoicePaid("inv-1");

      // With atomic decrement the traderProfile balance is reduced by the
      // invoice amount, not overwritten with a stale absolute value.
      expect(prisma.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "trader-1" },
          data: { commissionBalance: { decrement: 1000 } },
        })
      );

      // Ledger entry still records the computed balanceAfter for audit purposes.
      expect(prisma.commissionLedgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            balanceBefore: 1500,
            balanceAfter: 500,
          }),
        })
      );
    });

    it("CRITICAL: serializes concurrent markInvoicePaid calls with FOR UPDATE on traderProfile", async () => {
      prisma.commissionInvoice.findUnique.mockResolvedValue({
        id: "inv-1",
        status: CommissionInvoiceStatus.ISSUED,
        totalCommission: 1000,
        traderId: "trader-1",
        trader: { id: "trader-1", companyName: "Trader A" },
      });
      prisma.commissionLedgerEntry.findFirst.mockResolvedValue({ balanceAfter: 1000 });

      await service.markInvoicePaid("inv-1");

      const calls = prisma.$queryRaw.mock.calls;
      const hasLock = calls.some((call: any) => {
        const raw = String(call[0]?.values?.[0] || call[0] || "").toLowerCase();
        return raw.includes("for update") && raw.includes("trader_profiles");
      });
      expect(hasLock).toBe(true);
    });

    it("CRITICAL: already-paid invoice is idempotent", async () => {
      const paidInvoice = {
        id: "inv-1",
        status: CommissionInvoiceStatus.PAID,
        totalCommission: 1000,
        traderId: "trader-1",
        trader: { id: "trader-1", companyName: "Trader A" },
      };
      prisma.commissionInvoice.findUnique.mockResolvedValue(paidInvoice);

      const result = await service.markInvoicePaid("inv-1");

      expect(result.status).toBe(CommissionInvoiceStatus.PAID);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe("generateInvoiceForTrader", () => {
    it("HIGH: locks ACCRUED commission records inside the transaction to prevent phantom reads", async () => {
      const commission = {
        id: "comm-1",
        traderId: "trader-1",
        status: "ACCRUED",
        margin: 500,
        reversedAmount: 0,
        accruedAt: new Date(),
        subOrder: null,
        projectOrder: null,
        orderId: "order-1",
      };

      prisma.$queryRaw.mockResolvedValue([{ id: "comm-1" }]);
      prisma.commissionRecord.findMany.mockResolvedValue([commission]);
      prisma.commissionInvoice.create.mockResolvedValue({
        id: "inv-1",
        invoiceNumber: "COMM-2024-001",
        totalCommission: 500,
        status: CommissionInvoiceStatus.DRAFT,
      });

      await service.generateInvoiceForTraderNow("trader-1");

      // The lock query must run inside the transaction before reading records.
      const lockCalls = prisma.$queryRaw.mock.calls.filter((call: any) => {
        const raw = String(call[0] || "").toLowerCase();
        return raw.includes("for update") && raw.includes("commission_records");
      });
      expect(lockCalls.length).toBeGreaterThan(0);

      // Records are read after locking, inside the same transaction callback.
      expect(prisma.commissionRecord.findMany).toHaveBeenCalled();
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
