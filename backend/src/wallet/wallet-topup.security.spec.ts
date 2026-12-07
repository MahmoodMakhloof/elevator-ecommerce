import { ConflictException } from "@nestjs/common";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";
import { WalletTopupStatus } from "@prisma/client";

/**
 * Regression tests for wallet top-up / credit fixes documented in
 * audit report 04-payments-wallet-paymob.md.
 *
 * These tests verify:
 *   - confirmTopup is idempotent (FOR UPDATE + status guard)
 *   - manualCredit/manualDebit deduplicate calls with the same idempotency key
 *   - rejectTopup runs outside a transaction and can race with confirmTopup
 */

describe("WalletTopupService security fixes", () => {
  let prisma: any;
  let wallet: WalletService;
  let topupService: WalletTopupService;

  beforeEach(() => {
    prisma = createMockPrisma([
      "customerWallet",
      "walletTransaction",
      "walletTopup",
      "systemSetting",
      "activityLog",
      "notification",
      "user",
      "businessMember",
      "walletAdjustmentRequest",
    ]);
    prisma.$transaction = jest.fn(async (arg: any) =>
      typeof arg === "function" ? arg(prisma) : Promise.all(arg)
    );
    prisma.$queryRaw = jest.fn();

    wallet = new WalletService(prisma);
    topupService = new WalletTopupService(prisma, wallet, {} as any);
  });

  describe("confirmTopup", () => {
    it("HIGH: confirmTopup is idempotent — second confirm returns early without duplicating credit", async () => {
      prisma.walletTopup.findUnique = jest
        .fn()
        .mockResolvedValueOnce({
          id: "topup-1",
          walletId: "w1",
          amount: 1000,
          status: WalletTopupStatus.RECEIPT_SUBMITTED,
          proofImageUrl: "https://example.com/receipt.png",
        })
        .mockResolvedValueOnce({
          id: "topup-1",
          walletId: "w1",
          amount: 1000,
          status: WalletTopupStatus.CONFIRMED,
          proofImageUrl: "https://example.com/receipt.png",
        });

      prisma.$queryRaw.mockResolvedValue([{ id: "topup-1" }]);
      prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({
        id: "tx-1",
        ...data,
      }));
      prisma.customerWallet.update.mockResolvedValue({});
      prisma.walletTopup.update.mockResolvedValue({ id: "topup-1", status: "CONFIRMED" });

      // First confirm should succeed.
      await topupService.confirmTopup("topup-1", "finance-1");

      // Second confirm should throw because status is no longer PENDING.
      await expect(topupService.confirmTopup("topup-1", "finance-1")).rejects.toThrow(
        /Top-up must have a submitted receipt/
      );

      expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("manualCredit / manualDebit", () => {
    function mockIdempotencyTracking(prismaClient: any) {
      // Stores the full row, as the database does, so a replay can be
      // compared against the operation that first used the key.
      const rows = new Map<string, any>();
      prismaClient.walletTransaction.findUnique.mockImplementation(({ where }: any) => {
        return rows.get(where.idempotencyKey) ?? null;
      });
      prismaClient.walletTransaction.create.mockImplementation(({ data }: any) => {
        const row = { id: `tx-${Math.random()}`, ...data };
        if (data.idempotencyKey) rows.set(data.idempotencyKey, row);
        return row;
      });
    }

    it("CRITICAL: manualCredit with the same idempotencyKey creates only one ledger entry", async () => {
      prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
      prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
      mockIdempotencyTracking(prisma);
      prisma.customerWallet.update.mockResolvedValue({});

      const request = {
        amount: 500,
        reason: "COMPENSATION" as const,
        note: "Refund for complaint #1234",
        reference: "REF-1234",
        idempotencyKey: "idemp-1234",
      };

      await wallet.manualCredit("u1", request, "finance-1");
      await wallet.manualCredit("u1", request, "finance-1");

      expect(prisma.walletTransaction.findUnique).toHaveBeenCalledTimes(2);
      expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
      expect(prisma.customerWallet.update).toHaveBeenCalledTimes(1);
    });

    it("CRITICAL: manualDebit with the same idempotencyKey creates only one ledger entry", async () => {
      prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 10000 });
      prisma.$queryRaw.mockResolvedValue([{ balance: 10000 }]);
      mockIdempotencyTracking(prisma);
      prisma.customerWallet.update.mockResolvedValue({});

      const request = {
        amount: 200,
        reason: "PENALTY_FAILED_DELIVERY" as const,
        note: "No-show delivery penalty",
        reference: "PEN-5678",
        idempotencyKey: "idemp-5678",
      };

      await wallet.manualDebit("u1", request, "finance-1");
      await wallet.manualDebit("u1", request, "finance-1");

      expect(prisma.walletTransaction.findUnique).toHaveBeenCalledTimes(2);
      expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
    });

    it("a replayed key notifies the customer only once", async () => {
      prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
      prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
      mockIdempotencyTracking(prisma);
      prisma.customerWallet.update.mockResolvedValue({});
      const request = { amount: 100, reason: "COMPENSATION" as const, note: "n", idempotencyKey: "idemp-once" };
      const first: any = await wallet.manualCredit("u1", request, "finance-1");
      const again: any = await wallet.manualCredit("u1", request, "finance-1");
      expect(again.transactionId).toBe(first.transactionId);
      expect(again.replayed).toBe(true);
      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      expect(prisma.activityLog.create).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["another wallet", { userId: "u2" }],
      ["another amount", { amount: 999 }],
      ["another reason", { reason: "CASHBACK" }],
      ["another note", { note: "different" }],
      ["another actor", { actor: "finance-2" }],
    ])("409 when the same key is reused for %s", async (_label, change: any) => {
      prisma.customerWallet.upsert.mockImplementation(({ where }: any) =>
        Promise.resolve({ id: where.userId === "u2" ? "w2" : "w1", userId: where.userId, balance: 0 }),
      );
      prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
      mockIdempotencyTracking(prisma);
      prisma.customerWallet.update.mockResolvedValue({});
      const base = { amount: 100, reason: "COMPENSATION" as const, note: "n", idempotencyKey: "idemp-bound" };
      await wallet.manualCredit("u1", base, "finance-1");
      const { userId = "u1", actor = "finance-1", ...body } = change;
      await expect(wallet.manualCredit(userId, { ...base, ...body }, actor)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
    });

    it("CRITICAL: manualCredit auto-generates a deterministic idempotency key when omitted", async () => {
      prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
      prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
      mockIdempotencyTracking(prisma);
      prisma.customerWallet.update.mockResolvedValue({});

      const request = {
        amount: 1000,
        reason: "ADJUSTMENT" as const,
        note: "Opening balance",
        reference: "OPEN-001",
      };

      await wallet.manualCredit("u1", request, "finance-1");
      await wallet.manualCredit("u1", request, "finance-1");

      expect(prisma.walletTransaction.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("rejectTopup", () => {
    it("HIGH: rejectTopup uses a conditional update so it cannot overwrite a confirmed top-up", async () => {
      prisma.walletTopup.findUnique.mockResolvedValue({
        id: "topup-1",
        status: WalletTopupStatus.RECEIPT_SUBMITTED,
      });
      prisma.walletTopup.updateMany.mockResolvedValue({ count: 1 });

      await topupService.rejectTopup("topup-1", "finance-1", "Receipt unclear");

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.walletTopup.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: { in: ["PENDING", "RECEIPT_SUBMITTED"] } }),
          data: expect.objectContaining({ status: "REJECTED" }),
        })
      );
    });
  });
});
