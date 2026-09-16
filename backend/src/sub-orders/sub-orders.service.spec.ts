import { SubOrdersService } from "./sub-orders.service";
import { SubOrderStatus } from "@prisma/client";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

/**
 * Regression tests for SubOrder accept/reject atomicity documented in
 * audit report 06-stock-inventory-listings.md.
 *
 * These tests verify that:
 *   - timeout handling is performed inside the same transaction as status updates
 *   - acceptance decrements physical stock and converts the checkout reservation
 *   - rejection/timeout releases reserved stock and restores already-decremented stock
 */
describe("SubOrdersService accept/reject atomicity", () => {
  let service: SubOrdersService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      subOrder: { findUnique: jest.fn(), update: jest.fn() },
      subOrderAssignment: { findFirst: jest.fn(), update: jest.fn() },
      supplierListing: { updateMany: jest.fn() },
      orderItem: { update: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const notificationsService = {
      notifySubOrderAccepted: jest.fn(),
      notifySubOrderRejected: jest.fn(),
    } as any;
    const activityLogsService = {
      logSubOrderAccepted: jest.fn(),
      logSubOrderRejected: jest.fn(),
    } as any;
    const commissionService = {} as any;
    const shippingCostService = {} as any;
    const sectionsService = {} as any;
    const invoiceService = {} as any;
    const walletService = {} as any;

    service = new SubOrdersService(
      prisma,
      notificationsService,
      activityLogsService,
      commissionService,
      shippingCostService,
      sectionsService,
      invoiceService,
      walletService
    );

    // Stub out downstream workflow steps so the tests focus on accept/reject logic.
    (service as any).updateOrderStatusBasedOnSubOrders = jest
      .fn()
      .mockResolvedValue(undefined);
    (service as any).createNextSubOrder = jest.fn().mockResolvedValue(undefined);
    (service as any).applyReliabilityEvent = jest
      .fn()
      .mockResolvedValue(undefined);
  });

  const makeSubOrder = (overrides: Record<string, any> = {}) => ({
    id: "so-1",
    orderId: "order-1",
    status: SubOrderStatus.ASSIGNED,
    traderId: "trader-1",
    stockDecremented: false,
    subOrderItems: [
      { orderItem: { id: "oi-1", itemId: "item-1", quantity: 2, reservedSupplierId: "trader-1" } },
    ],
    ...overrides,
  });

  const makeAssignment = (overrides: Record<string, any> = {}) => ({
    id: "assign-1",
    subOrderId: "so-1",
    traderId: "trader-1",
    status: "PENDING",
    timeoutAt: new Date(Date.now() + 60_000),
    assignedAt: new Date(),
    ...overrides,
  });

  describe("acceptSubOrder", () => {
    it("decrements stock and converts the reservation atomically", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(makeSubOrder());
      prisma.subOrderAssignment.findFirst.mockResolvedValue(makeAssignment());
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      prisma.subOrder.update.mockResolvedValue({});

      await service.acceptSubOrder("so-1", "trader-1");

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.subOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "assign-1" },
          data: expect.objectContaining({ status: "ACCEPTED" }),
        })
      );
      // Physical stock is decremented with a race guard.
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            itemId: "item-1",
            supplierId: "trader-1",
            stock: { gte: 2 },
          },
          data: { stock: { decrement: 2 } },
        })
      );
      // Checkout reservation is converted at the same time.
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            itemId: "item-1",
            supplierId: "trader-1",
            reservedStock: { gte: 2 },
          },
          data: { reservedStock: { decrement: 2 } },
        })
      );
      // ...and marked converted, so cancelling the order cannot release it twice.
      expect(prisma.orderItem.update).toHaveBeenCalledWith({
        where: { id: "oi-1" },
        data: { reservedSupplierId: null },
      });
      expect(prisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "so-1" },
          data: expect.objectContaining({ stockDecremented: true }),
        })
      );
    });

    it("marks TIMEOUT and does not decrement stock when expired", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(makeSubOrder());
      prisma.subOrderAssignment.findFirst.mockResolvedValue(
        makeAssignment({ timeoutAt: new Date(Date.now() - 60_000) })
      );
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      prisma.subOrder.update.mockResolvedValue({});

      await expect(
        service.acceptSubOrder("so-1", "trader-1")
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.subOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "assign-1" },
          data: expect.objectContaining({ status: "TIMEOUT" }),
        })
      );
      expect(prisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "so-1" },
          data: expect.objectContaining({
            status: SubOrderStatus.CONFIRMED,
            traderId: null,
          }),
        })
      );
      const stockDecrementCalls = (
        prisma.supplierListing.updateMany.mock.calls as any[]
      ).filter((c) => c[0].data?.stock?.decrement);
      expect(stockDecrementCalls).toHaveLength(0);
    });

    it("is idempotent when stock was already decremented by forced assignment", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(
        makeSubOrder({ stockDecremented: true })
      );
      prisma.subOrderAssignment.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makeAssignment({ status: "ACCEPTED" }));

      await service.acceptSubOrder("so-1", "trader-1");

      const stockDecrementCalls = (
        prisma.supplierListing.updateMany.mock.calls as any[]
      ).filter((c) => c[0].data?.stock?.decrement);
      expect(stockDecrementCalls).toHaveLength(0);
    });

    it("throws ForbiddenException for the wrong trader", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(makeSubOrder());
      await expect(
        service.acceptSubOrder("so-1", "trader-2")
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when the SubOrder does not exist", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(null);
      await expect(
        service.acceptSubOrder("so-x", "trader-1")
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("rejectSubOrder", () => {
    it("releases the reservation when stock was not decremented", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(makeSubOrder());
      prisma.subOrderAssignment.findFirst.mockResolvedValue(makeAssignment());
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      prisma.subOrder.update.mockResolvedValue({});

      await service.rejectSubOrder("so-1", "trader-1", "out of stock");

      expect(prisma.subOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "assign-1" },
          data: expect.objectContaining({ status: "REJECTED" }),
        })
      );
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            itemId: "item-1",
            supplierId: "trader-1",
            reservedStock: { gte: 2 },
          },
          data: { reservedStock: { decrement: 2 } },
        })
      );
      const stockCalls = (
        prisma.supplierListing.updateMany.mock.calls as any[]
      ).filter((c) => c[0].data?.stock);
      expect(stockCalls).toHaveLength(0);
    });

    it("restores physical stock and clears stockDecremented when already decremented", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(
        makeSubOrder({ stockDecremented: true })
      );
      prisma.subOrderAssignment.findFirst.mockResolvedValue(makeAssignment());
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      prisma.subOrder.update.mockResolvedValue({});

      await service.rejectSubOrder("so-1", "trader-1", "out of stock");

      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { itemId: "item-1", supplierId: "trader-1" },
          data: { stock: { increment: 2 } },
        })
      );
      expect(prisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "so-1" },
          data: expect.objectContaining({ stockDecremented: false }),
        })
      );
    });

    it("marks TIMEOUT and restores stock when expired and already decremented", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(
        makeSubOrder({ stockDecremented: true })
      );
      prisma.subOrderAssignment.findFirst.mockResolvedValue(
        makeAssignment({ timeoutAt: new Date(Date.now() - 60_000) })
      );
      prisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
      prisma.subOrder.update.mockResolvedValue({});

      await expect(
        service.rejectSubOrder("so-1", "trader-1", "too late")
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.subOrderAssignment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "assign-1" },
          data: expect.objectContaining({ status: "TIMEOUT" }),
        })
      );
      expect(prisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { itemId: "item-1", supplierId: "trader-1" },
          data: { stock: { increment: 2 } },
        })
      );
    });

    it("throws BadRequestException when rejection reason is missing", async () => {
      prisma.subOrder.findUnique.mockResolvedValue(makeSubOrder());
      await expect(
        service.rejectSubOrder("so-1", "trader-1", "  ")
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
