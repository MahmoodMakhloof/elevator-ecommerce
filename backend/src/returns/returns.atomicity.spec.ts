import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";
import { ReturnStatus, ReturnType } from "@prisma/client";

/**
 * Regression tests for return-completion atomicity documented in
 * audit report 08-delivery-notes-returns.md.
 *
 * These tests verify that:
 *   - Concurrent COMPLETED transitions reverse commission only once.
 *   - Concurrent COMPLETED transitions restore stock only once.
 *   - A second COMPLETED call after the first is idempotent.
 */

describe("ReturnsService completion atomicity", () => {
  let service: ReturnsService;
  let prisma: any;
  let commissionService: any;

  const returnId = "ret-1";
  const traderId = "trader-1";

  const baseReturn = {
    id: returnId,
    traderId,
    userId: "user-1",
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
        orderItem: { id: "oi-1", itemId: "item-1", price: 100 },
      },
    ],
  };

  beforeEach(() => {
    commissionService = {
      reverseCommissionForReturn: jest.fn().mockResolvedValue({ reversed: 50 }),
      checkCreditLimit: jest.fn(),
    };

    const updatedReturn: any = { ...baseReturn, status: ReturnStatus.COMPLETED };
    updatedReturn.returnItems = [...baseReturn.returnItems];

    prisma = {
      returnRequest: {
        findUnique: jest.fn().mockResolvedValue(baseReturn),
        update: jest.fn().mockResolvedValue(updatedReturn),
      },
      supplierListing: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      // Completion now credits the buyer's wallet in the same transaction.
      customerWallet: {
        upsert: jest.fn().mockResolvedValue({ id: "wallet-1", userId: "user-1" }),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    prisma.returnRequest.findUnique.mockResolvedValue(baseReturn);
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: OrdersService, useValue: {} },
        { provide: CommissionService, useValue: commissionService },
        {
          provide: WalletService,
          useValue: {
            applyEntryTx: jest
              .fn()
              .mockResolvedValue({ transactionId: 'wtx', balanceAfter: 0 }),
          },
        },
      ],
    }).compile();

    service = module.get<ReturnsService>(ReturnsService);
  });

  it("CRITICAL: completion reverses commission inside the transaction", async () => {
    await service.adminUpdateReturnStatus(
      returnId,
      { status: ReturnStatus.COMPLETED },
      'admin-1',
    );

    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledTimes(1);
    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledWith(
      expect.objectContaining({ returnRequestId: returnId, refundedValue: 200 }),
      prisma
    );
  });

  it("CRITICAL: completion restores stock inside the transaction", async () => {
    await service.adminUpdateReturnStatus(
      returnId,
      { status: ReturnStatus.COMPLETED },
      'admin-1',
    );

    expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { itemId: "item-1", supplierId: traderId },
        data: { stock: { increment: 2 } },
      })
    );
  });

  it("CRITICAL: second concurrent completion is idempotent and skips reversal/stock", async () => {
    // First call sees APPROVED and completes normally.
    await service.adminUpdateReturnStatus(
      returnId,
      { status: ReturnStatus.COMPLETED },
      'admin-1',
    );

    // Simulate retry: the row is now COMPLETED.
    const completedReturn = {
      ...baseReturn,
      status: ReturnStatus.COMPLETED,
      completedAt: new Date(),
      commissionReversedAt: new Date(),
    };
    prisma.returnRequest.findUnique.mockResolvedValue(completedReturn);

    const result = await service.adminUpdateReturnStatus(
      returnId,
      { status: ReturnStatus.COMPLETED },
      'admin-1',
    );

    expect(result.status).toBe(ReturnStatus.COMPLETED);
    // Only the first call performed side effects.
    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledTimes(1);
    expect(prisma.supplierListing.updateMany).toHaveBeenCalledTimes(1);
  });

  it("CRITICAL: locks return row with FOR UPDATE during completion", async () => {
    await service.adminUpdateReturnStatus(
      returnId,
      { status: ReturnStatus.COMPLETED },
      'admin-1',
    );

    const rawCalls = prisma.$queryRaw.mock.calls;
    const hasLock = rawCalls.some((call: any) => {
      const sql = String(call[0] || "").toLowerCase();
      return sql.includes("for update") && sql.includes("return_requests");
    });
    expect(hasLock).toBe(true);
  });

  it("HIGH: non-completion transitions do not reverse commission or restore stock", async () => {
    await service.updateReturnStatus(returnId, traderId, {
      status: ReturnStatus.PROCESSING,
    });

    expect(commissionService.reverseCommissionForReturn).not.toHaveBeenCalled();
    expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
