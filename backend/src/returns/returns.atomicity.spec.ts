import { Test, TestingModule } from "@nestjs/testing";
import { ConflictException, ForbiddenException } from "@nestjs/common";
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
  let walletServiceMock: any;
  const adminUserId = "admin-1";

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
        orderItem: { id: "oi-1", itemId: "item-1", price: 100, quantity: 5 },
      },
    ],
  };

  beforeEach(() => {
    commissionService = {
      reverseCommissionForReturn: jest.fn().mockResolvedValue({ reversed: 50 }),
      reverseHeldCreditForReturn: jest.fn().mockResolvedValue({ reversed: 0 }),
      checkCreditLimit: jest.fn(),
    };

    walletServiceMock = {
      applyEntryTx: jest.fn().mockResolvedValue({ transactionId: "wtx-1", balanceAfter: 200 }),
      recordWalletAudit: jest.fn(),
    };

    const updatedReturn: any = { ...baseReturn, status: ReturnStatus.COMPLETED };
    updatedReturn.returnItems = [...baseReturn.returnItems];

    prisma = {
      returnRequest: {
        findUnique: jest.fn().mockResolvedValue(baseReturn),
        update: jest.fn().mockResolvedValue(updatedReturn),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      customerWallet: {
        upsert: jest.fn().mockResolvedValue({ id: "wallet-1" }),
      },
      supplierListing: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      returnRequestItem: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    prisma.returnRequest.findUnique.mockResolvedValue({
      ...baseReturn,
      order: { id: "order-1", paymentStatus: "PAID" },
    });
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReturnsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        { provide: OrdersService, useValue: {} },
        { provide: CommissionService, useValue: commissionService },
        { provide: WalletService, useValue: walletServiceMock },
      ],
    }).compile();

    service = module.get<ReturnsService>(ReturnsService);
  });

  it("CRITICAL: completion reverses commission inside the transaction", async () => {
    await service.adminUpdateReturnStatus(returnId, adminUserId, {
      status: ReturnStatus.COMPLETED,
    });

    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledTimes(1);
    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledWith(
      expect.objectContaining({ returnRequestId: returnId, refundedValue: 200 }),
      prisma
    );
  });

  it("CRITICAL: completion restores stock inside the transaction", async () => {
    await service.adminUpdateReturnStatus(returnId, adminUserId, {
      status: ReturnStatus.COMPLETED,
    });

    expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { itemId: "item-1", supplierId: traderId },
        data: { stock: { increment: 2 } },
      })
    );
  });

  it("CRITICAL: second concurrent completion is idempotent and skips reversal/stock", async () => {
    // First call sees APPROVED and completes normally.
    await service.adminUpdateReturnStatus(returnId, adminUserId, {
      status: ReturnStatus.COMPLETED,
    });

    // Simulate retry: the row is now COMPLETED.
    const completedReturn = {
      ...baseReturn,
      status: ReturnStatus.COMPLETED,
      completedAt: new Date(),
      commissionReversedAt: new Date(),
    };
    prisma.returnRequest.findUnique.mockResolvedValue(completedReturn);

    const result = await service.adminUpdateReturnStatus(returnId, adminUserId, {
      status: ReturnStatus.COMPLETED,
    });

    expect(result.status).toBe(ReturnStatus.COMPLETED);
    // Only the first call performed side effects.
    expect(commissionService.reverseCommissionForReturn).toHaveBeenCalledTimes(1);
    expect(prisma.supplierListing.updateMany).toHaveBeenCalledTimes(1);
  });

  it("CRITICAL: locks return row with FOR UPDATE during completion", async () => {
    await service.adminUpdateReturnStatus(returnId, adminUserId, {
      status: ReturnStatus.COMPLETED,
    });

    const rawCalls = prisma.$queryRaw.mock.calls;
    const hasLock = rawCalls.some((call: any) => {
      const sql = String(call[0] || "").toLowerCase();
      return sql.includes("for update") && sql.includes("return_requests");
    });
    expect(hasLock).toBe(true);
  });

  it("HIGH: a trader can never complete a return (403) — no money moves", async () => {
    await expect(
      service.updateReturnStatus(returnId, traderId, { status: ReturnStatus.COMPLETED })
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(commissionService.reverseCommissionForReturn).not.toHaveBeenCalled();
    expect(walletServiceMock.applyEntryTx).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("CRITICAL: a failed commission reversal aborts the completion (no half-commit)", async () => {
    commissionService.reverseCommissionForReturn.mockRejectedValue(new Error("ledger down"));
    await expect(
      service.adminUpdateReturnStatus(returnId, adminUserId, { status: ReturnStatus.COMPLETED })
    ).rejects.toThrow("ledger down");
    expect(prisma.returnRequest.update).not.toHaveBeenCalled();
    expect(walletServiceMock.recordWalletAudit).not.toHaveBeenCalled();
  });

  it("CRITICAL: REFUND_ONLY completion credits the customer wallet once, in the transaction", async () => {
    await service.adminUpdateReturnStatus(returnId, adminUserId, { status: ReturnStatus.COMPLETED });
    expect(walletServiceMock.applyEntryTx).toHaveBeenCalledWith(
      prisma,
      "wallet-1",
      expect.objectContaining({
        type: "CREDIT",
        reason: "REFUND",
        amount: 200,
        idempotencyKey: `return-refund:${returnId}`,
        createdById: adminUserId,
      })
    );
    expect(prisma.returnRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          refundMethod: "WALLET",
          refundReference: "wtx-1",
          refundAmount: 200,
        }),
      })
    );
  });

  it("HIGH: EXCHANGE completion neither refunds nor reverses commission", async () => {
    prisma.returnRequest.findUnique.mockResolvedValue({
      ...baseReturn,
      returnType: ReturnType.EXCHANGE,
      order: { id: "order-1", paymentStatus: "PAID" },
    });
    await service.adminUpdateReturnStatus(returnId, adminUserId, { status: ReturnStatus.COMPLETED });
    expect(commissionService.reverseCommissionForReturn).not.toHaveBeenCalled();
    expect(walletServiceMock.applyEntryTx).not.toHaveBeenCalled();
  });

  it("HIGH: a concurrent non-completion change is rejected with 409", async () => {
    prisma.returnRequest.findUnique.mockResolvedValue({ ...baseReturn, status: ReturnStatus.APPROVED });
    prisma.returnRequest.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.updateReturnStatus(returnId, traderId, { status: ReturnStatus.PROCESSING })
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("HIGH: non-completion transitions do not reverse commission or restore stock", async () => {
    prisma.returnRequest.findUnique.mockResolvedValue({ ...baseReturn, status: ReturnStatus.APPROVED });
    prisma.subOrder = { findFirst: jest.fn().mockResolvedValue(null) };
    await service.updateReturnStatus(returnId, traderId, {
      status: ReturnStatus.PROCESSING,
    });

    expect(commissionService.reverseCommissionForReturn).not.toHaveBeenCalled();
    expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
