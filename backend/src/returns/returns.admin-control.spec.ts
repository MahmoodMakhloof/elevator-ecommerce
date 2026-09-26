import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, BadRequestException, NotFoundException } from "@nestjs/common";
import { ReturnsService } from "./returns.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { OrdersService } from "../orders/orders.service";
import { CommissionService } from "../commissions/commission.service";
import { WalletService } from "../wallet/wallet.service";
import { ReturnStatus, ReturnType } from "@prisma/client";

/**
 * Who may finish a return, and who may call one off.
 *
 * COMPLETED is the only financially-impactful transition: it reverses the
 * platform's commission, restores the supplier's stock and refunds the buyer.
 * The supplier used to execute it on themselves, and admins had no PATCH route
 * for returns at all — only GET admin/all and GET admin/analytics — so a
 * stalled return was unresolvable by anyone. Customers likewise could open a
 * return but never withdraw it.
 *
 * Implements the 2026-09-16 decision: admin-only return completion.
 */
describe("ReturnsService admin control", () => {
  let service: ReturnsService;
  let prisma: any;
  let wallet: any;

  const traderId = "trader-1";
  const customerId = "customer-1";

  const build = async (overrides: Record<string, any> = {}) => {
    const row = {
      id: "ret-1",
      traderId,
      userId: customerId,
      orderId: "order-1",
      returnNumber: "RET-1",
      returnType: ReturnType.REFUND_ONLY,
      status: ReturnStatus.PROCESSING,
      commissionReversedAt: null,
      completedAt: null,
      reviewedAt: new Date(),
      approvedAt: new Date(),
      notes: null,
      returnGroupId: null,
      returnItems: [
        {
          id: "ri-1",
          orderItemId: "oi-1",
          quantity: 2,
          orderItem: { id: "oi-1", itemId: "item-1", price: 100, quantity: 5 },
        },
      ],
      // Refunds only return money the customer actually paid.
      order: { id: "order-1", paymentStatus: "PAID" },
      ...overrides,
    };

    prisma = {
      returnRequest: {
        findUnique: jest.fn().mockResolvedValue(row),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({ ...row, ...data }),
        ),
      },
      supplierListing: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      subOrder: { findFirst: jest.fn().mockResolvedValue(null) },
      customerWallet: {
        upsert: jest.fn().mockResolvedValue({ id: "wallet-1", userId: customerId }),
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

  describe("completion is admin-only", () => {
    it("refuses a supplier completing their own return", async () => {
      await build();

      await expect(
        service.updateReturnStatus("ret-1", traderId, { status: ReturnStatus.COMPLETED }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // No money moved and no stock restored on the refused call.
      expect(wallet.applyEntryTx).not.toHaveBeenCalled();
      expect(prisma.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it("lets an admin complete it, refunding the buyer", async () => {
      await build();

      await service.adminUpdateReturnStatus("ret-1", "admin-1", { status: ReturnStatus.COMPLETED });

      expect(wallet.applyEntryTx).toHaveBeenCalledTimes(1);
      expect(wallet.applyEntryTx.mock.calls[0][2]).toEqual(
        expect.objectContaining({ amount: 200, createdById: "admin-1" }),
      );
    });

    it("still lets the supplier drive the non-financial steps", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await service.updateReturnStatus("ret-1", traderId, { status: ReturnStatus.APPROVED });

      // A guarded write: only lands if nobody moved the return meanwhile.
      expect(prisma.returnRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: ReturnStatus.APPROVED }),
        }),
      );
    });

    it("does not tie an admin to the owning trader", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await expect(
        service.adminUpdateReturnStatus("ret-1", "admin-1", { status: ReturnStatus.REJECTED }),
      ).resolves.toBeDefined();
    });

    it("still blocks a supplier touching someone else's return", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await expect(
        service.updateReturnStatus("ret-1", "trader-other", { status: ReturnStatus.APPROVED }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("still enforces the state machine for an admin", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await expect(
        service.adminUpdateReturnStatus("ret-1", "admin-1", { status: ReturnStatus.COMPLETED }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("customer withdrawal", () => {
    it("lets the requester cancel while nobody has acted on it", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await service.cancelReturnByCustomer("ret-1", customerId);

      expect(prisma.returnRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: ReturnStatus.CANCELLED }),
        }),
      );
    });

    it("404s a different customer (no existence leak)", async () => {
      await build({ status: ReturnStatus.REQUESTED });

      await expect(
        service.cancelReturnByCustomer("ret-1", "customer-2"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("refuses once the supplier has started processing it", async () => {
      await build({ status: ReturnStatus.PROCESSING });

      await expect(
        service.cancelReturnByCustomer("ret-1", customerId),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.returnRequest.updateMany).not.toHaveBeenCalled();
    });
  });
});
