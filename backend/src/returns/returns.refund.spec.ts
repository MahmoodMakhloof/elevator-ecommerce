import { Test, TestingModule } from "@nestjs/testing";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";
import { ReturnStatus, ReturnType } from "@prisma/client";

/**
 * Money back to the customer on a refund return.
 *
 * Completion already reversed the platform commission and restored the
 * supplier's stock — correctly and atomically — but moved nothing back to the
 * buyer: no wallet entry, no refund record, no paymentStatus change. The
 * customer-facing return promise had no financial completion at all.
 *
 * The credit is deliberately INSIDE the completion transaction: a refund
 * return must never be able to read COMPLETED while the money stayed put.
 * (Commission reversal stays non-fatal by contrast — it is replayable, and it
 * is the platform's own ledger rather than the customer's money.)
 */
describe("ReturnsService customer refund", () => {
  let service: ReturnsService;
  let prisma: any;
  let wallet: any;

  const returnId = "ret-1";
  const traderId = "trader-1";
  const actorUserId = "trader-user-1";

  const baseReturn: Record<string, any> = {
    id: returnId,
    traderId,
    userId: "customer-1",
    orderId: "order-1",
    returnType: ReturnType.REFUND_ONLY,
    status: ReturnStatus.PROCESSING,
    returnNumber: "RET-1",
    commissionReversedAt: null,
    completedAt: null,
    reviewedAt: new Date(),
    approvedAt: new Date(),
    notes: null,
    returnItems: [
      {
        id: "ri-1",
        orderItemId: "oi-1",
        quantity: 2,
        orderItem: { id: "oi-1", itemId: "item-1", price: 100, quantity: 5 },
      },
    ],
  };

  const build = async (overrides: Record<string, any> = {}) => {
    // Refunds only return money the customer actually paid.
    const returnRow: any = { ...baseReturn, order: { id: "order-1", paymentStatus: "PAID" }, ...overrides };
    const updated: any = { ...returnRow, status: ReturnStatus.COMPLETED };

    prisma = {
      returnRequest: {
        findUnique: jest.fn().mockResolvedValue(returnRow),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue(updated),
      },
      supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      customerWallet: {
        upsert: jest.fn().mockResolvedValue({ id: "wallet-1", userId: returnRow.userId }),
      },
      returnRequestItem: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    wallet = {
      applyEntryTx: jest
        .fn()
        .mockResolvedValue({ transactionId: "wtx-1", balanceAfter: 200 }),
      recordWalletAudit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: OrdersService, useValue: {} },
        {
          provide: CommissionService,
          useValue: {
            reverseCommissionForReturn: jest.fn().mockResolvedValue({ reversed: 50 }),
            reverseHeldCreditForReturn: jest.fn().mockResolvedValue({ reversed: 0 }),
            checkCreditLimit: jest.fn(),
          },
        },
        { provide: WalletService, useValue: wallet },
      ],
    }).compile();

    service = module.get<ReturnsService>(ReturnsService);
  };

  it("credits the buyer's wallet with the refunded value on REFUND_ONLY", async () => {
    await build();

    await service.adminUpdateReturnStatus(returnId, actorUserId, { status: ReturnStatus.COMPLETED });

    expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
    const [tx, walletId, params] = wallet.applyEntryTx.mock.calls[0];

    // Same transaction as the completion — not a follow-up write.
    expect(tx).toBe(prisma);
    expect(walletId).toBe("wallet-1");
    expect(params).toEqual(
      expect.objectContaining({
        type: "CREDIT",
        reason: "REFUND",
        amount: 200, // 2 × 100, the same basis the commission reversal uses
        createdById: actorUserId,
      }),
    );
  });

  it("keys the credit on the return so a replayed completion cannot double-pay", async () => {
    await build();

    await service.adminUpdateReturnStatus(returnId, actorUserId, { status: ReturnStatus.COMPLETED });

    const { idempotencyKey } = wallet.applyEntryTx.mock.calls[0][2];
    expect(idempotencyKey).toEqual(expect.stringContaining(returnId));
  });

  it("credits nothing on an EXCHANGE — the sale still stands", async () => {
    await build({ returnType: ReturnType.EXCHANGE });

    await service.adminUpdateReturnStatus(returnId, actorUserId, { status: ReturnStatus.COMPLETED });

    expect(wallet.applyEntryTx).not.toHaveBeenCalled();
  });

  it("refuses to complete the return if the refund cannot be credited", async () => {
    await build();
    wallet.applyEntryTx.mockRejectedValue(new Error("wallet locked"));

    await expect(
      service.adminUpdateReturnStatus(returnId, actorUserId, { status: ReturnStatus.COMPLETED }),
    ).rejects.toThrow("wallet locked");
  });
});
