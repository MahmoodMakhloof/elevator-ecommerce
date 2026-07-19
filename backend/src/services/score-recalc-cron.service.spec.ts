import { Test, TestingModule } from "@nestjs/testing";
import { CronLockService } from "../common/cron-lock.service";
import { ScoreRecalcCronService } from "./score-recalc-cron.service";
import { SupplierAssignService } from "./supplier-assign.service";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { SubOrderStatus } from "@prisma/client";

describe("ScoreRecalcCronService", () => {
  let service: ScoreRecalcCronService;
  let supplierAssign: SupplierAssignService;
  let subOrdersService: SubOrdersService;

  const mockTxClient = {
    $queryRaw: jest.fn(),
    orderAssignment: {
      update: jest.fn(),
      findMany: jest.fn(),
    },
    subOrderAssignment: {
      update: jest.fn(),
      findFirst: jest.fn(),
    },
    subOrder: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    orderItem: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    supplierListing: {
      updateMany: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
  };

  const mockPrisma = {
    orderAssignment: {
      findMany: jest.fn(),
    },
    subOrderAssignment: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockTxClient)),
  };

  const mockSupplierAssign = {
    assignSupplier: jest.fn(),
    recalcAllSupplierScores: jest.fn(),
  };

  const mockSubOrdersService = {
    assignConfirmedSubOrders: jest.fn(),
    restoreSubOrderStock: jest.fn(),
    releaseSubOrderReservation: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScoreRecalcCronService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: SupplierAssignService, useValue: mockSupplierAssign },
        { provide: SubOrdersService, useValue: mockSubOrdersService },
        { provide: CronLockService, useValue: { withLock: (_name: string, _ttl: number, fn: () => any) => fn() } },
      ],
    }).compile();

    service = module.get<ScoreRecalcCronService>(ScoreRecalcCronService);
    supplierAssign = module.get<SupplierAssignService>(SupplierAssignService);
    subOrdersService = module.get<SubOrdersService>(SubOrdersService);

    jest.clearAllMocks();

    // Default transaction-client mocks
    mockTxClient.$queryRaw.mockResolvedValue([]);
    mockTxClient.orderAssignment.update.mockResolvedValue({});
    mockTxClient.subOrderAssignment.update.mockResolvedValue({});
    mockTxClient.subOrder.update.mockResolvedValue({});
    mockTxClient.supplierListing.updateMany.mockResolvedValue({ count: 1 });
    mockTxClient.systemSetting.findUnique.mockResolvedValue({
      key: "order_assignment_mode",
      value: "automatic",
    });

    mockSupplierAssign.assignSupplier.mockResolvedValue({
      supplierId: "supplier-2",
      internalSupplierPrice: 80,
      listingId: "listing-2",
      supplierScore: 90,
      assignmentId: "assignment-2",
    });
    mockSupplierAssign.recalcAllSupplierScores.mockResolvedValue(0);
  });

  describe("handleTimeoutCheck", () => {
    it("skips when no expired order assignments exist", async () => {
      mockPrisma.orderAssignment.findMany.mockResolvedValue([]);

      await service.handleTimeoutCheck();

      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("processes expired assignment atomically with FOR UPDATE", async () => {
      const expiredAssignment = {
        id: "assignment-1",
        orderId: "order-1",
        itemId: "item-1",
        supplierId: "supplier-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        attemptOrder: 1,
      };

      mockPrisma.orderAssignment.findMany.mockResolvedValue([expiredAssignment]);
      mockTxClient.$queryRaw.mockResolvedValueOnce([
        {
          id: expiredAssignment.id,
          status: "PENDING",
          timeoutAt: expiredAssignment.timeoutAt,
        },
      ]);
      mockTxClient.orderItem.findFirst.mockResolvedValue({
        id: "order-item-1",
        itemId: "item-1",
        quantity: 3,
        price: 100,
      });
      mockTxClient.orderAssignment.findMany.mockResolvedValue([
        expiredAssignment,
      ]);

      await service.handleTimeoutCheck();

      // Locks the assignment row before mutating state
      const rawCall = mockTxClient.$queryRaw.mock.calls[0];
      expect(rawCall[0]).toEqual(
        expect.arrayContaining([
          expect.stringContaining("SELECT id, status, timeoutAt"),
          expect.stringContaining("FOR UPDATE"),
        ])
      );
      expect(rawCall[1]).toBe(expiredAssignment.id);

      // Marks timeout inside the transaction
      expect(mockTxClient.orderAssignment.update).toHaveBeenCalledWith({
        where: { id: expiredAssignment.id },
        data: { status: "TIMEOUT", respondedAt: expect.any(Date) },
      });

      // Unreserves old supplier stock with guard
      expect(mockTxClient.supplierListing.updateMany).toHaveBeenCalledWith({
        where: {
          itemId: "item-1",
          supplierId: "supplier-1",
          reservedStock: { gte: 3 },
        },
        data: { reservedStock: { decrement: 3 } },
      });

      // Reassigns inside the same transaction
      expect(mockSupplierAssign.assignSupplier).toHaveBeenCalledWith(
        "item-1",
        3,
        "order-1",
        {
          excludeSupplierIds: ["supplier-1"],
          attemptOrder: 2,
        },
        mockTxClient
      );

      // Reserves new supplier stock
      expect(mockTxClient.supplierListing.updateMany).toHaveBeenCalledWith({
        where: {
          itemId: "item-1",
          supplierId: "supplier-2",
        },
        data: { reservedStock: { increment: 3 } },
      });

      // Updates order item pricing
      expect(mockTxClient.orderItem.update).toHaveBeenCalledWith({
        where: { id: "order-item-1" },
        data: {
          internalSupplierPrice: 80,
          adminMargin: 20,
        },
      });
    });

    it("does nothing when the locked assignment is no longer pending", async () => {
      const expiredAssignment = {
        id: "assignment-1",
        orderId: "order-1",
        itemId: "item-1",
        supplierId: "supplier-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        attemptOrder: 1,
      };

      mockPrisma.orderAssignment.findMany.mockResolvedValue([expiredAssignment]);
      mockTxClient.$queryRaw.mockResolvedValueOnce([
        {
          id: expiredAssignment.id,
          status: "TIMEOUT", // Already processed by another cron run
          timeoutAt: expiredAssignment.timeoutAt,
        },
      ]);

      await service.handleTimeoutCheck();

      expect(mockTxClient.orderAssignment.update).not.toHaveBeenCalled();
      expect(mockTxClient.supplierListing.updateMany).not.toHaveBeenCalled();
    });

    it("logs and continues when reassignment fails", async () => {
      const expiredAssignment = {
        id: "assignment-1",
        orderId: "order-1",
        itemId: "item-1",
        supplierId: "supplier-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        attemptOrder: 1,
      };

      mockPrisma.orderAssignment.findMany.mockResolvedValue([expiredAssignment]);
      mockTxClient.$queryRaw.mockResolvedValueOnce([
        {
          id: expiredAssignment.id,
          status: "PENDING",
          timeoutAt: expiredAssignment.timeoutAt,
        },
      ]);
      mockTxClient.orderItem.findFirst.mockResolvedValue({
        id: "order-item-1",
        itemId: "item-1",
        quantity: 3,
        price: 100,
      });
      mockTxClient.orderAssignment.findMany.mockResolvedValue([
        expiredAssignment,
      ]);
      mockSupplierAssign.assignSupplier.mockRejectedValue(
        new Error("No available supplier")
      );

      const loggerSpy = jest
        .spyOn((service as any).logger, "error")
        .mockImplementation(() => {});

      await service.handleTimeoutCheck();

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          "Failed fallback reassignment for order order-1 item item-1"
        )
      );

      loggerSpy.mockRestore();
    });
  });

  describe("handleSubOrderTimeoutCheck", () => {
    it("skips when no expired SubOrder assignments exist", async () => {
      mockPrisma.subOrderAssignment.findMany.mockResolvedValue([]);

      await service.handleSubOrderTimeoutCheck();

      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("processes expired SubOrder assignment atomically with FOR UPDATE", async () => {
      const expiredAssignment = {
        id: "sub-assignment-1",
        subOrderId: "suborder-1",
        traderId: "trader-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        subOrder: {
          id: "suborder-1",
          orderId: "order-1",
          status: SubOrderStatus.ASSIGNED,
          stockDecremented: true,
          traderId: "trader-1",
          order: { id: "order-1" },
          subOrderItems: [
            {
              orderItem: {
                itemId: "item-1",
                quantity: 2,
                item: { id: "item-1", name: "Item 1" },
              },
            },
          ],
        },
      };

      mockPrisma.subOrderAssignment.findMany.mockResolvedValue([
        expiredAssignment,
      ]);
      mockTxClient.$queryRaw
        .mockResolvedValueOnce([
          {
            id: expiredAssignment.id,
            status: "PENDING",
            timeoutAt: expiredAssignment.timeoutAt,
          },
        ])
        .mockResolvedValueOnce([]);
      mockTxClient.subOrder.findUnique.mockResolvedValue({
        id: "suborder-1",
        status: SubOrderStatus.ASSIGNED,
        stockDecremented: true,
        traderId: "trader-1",
        subOrderItems: expiredAssignment.subOrder.subOrderItems,
      });

      await service.handleSubOrderTimeoutCheck();

      // Locks assignment and sub_order rows
      const rawCalls = mockTxClient.$queryRaw.mock.calls;
      expect(rawCalls[0][0]).toEqual(
        expect.arrayContaining([
          expect.stringContaining("SELECT id, status, timeoutAt"),
          expect.stringContaining("sub_order_assignments"),
          expect.stringContaining("FOR UPDATE"),
        ])
      );
      expect(rawCalls[1][0]).toEqual(
        expect.arrayContaining([
          expect.stringContaining("SELECT id, status, stockDecremented"),
          expect.stringContaining("sub_orders"),
          expect.stringContaining("FOR UPDATE"),
        ])
      );

      // Marks assignment TIMEOUT
      expect(mockTxClient.subOrderAssignment.update).toHaveBeenCalledWith({
        where: { id: expiredAssignment.id },
        data: { status: "TIMEOUT", respondedAt: expect.any(Date) },
      });

      // Restores physical stock because stockDecremented is true
      expect(mockSubOrdersService.restoreSubOrderStock).toHaveBeenCalledWith(
        mockTxClient,
        expect.objectContaining({ id: "suborder-1" }),
        "trader-1"
      );

      // Updates SubOrder to CONFIRMED
      expect(mockTxClient.subOrder.update).toHaveBeenCalledWith({
        where: { id: "suborder-1" },
        data: {
          status: SubOrderStatus.CONFIRMED,
          traderId: null,
          stockDecremented: false,
        },
      });

      // Triggers automatic reassignment inside the same transaction
      expect(mockSubOrdersService.assignConfirmedSubOrders).toHaveBeenCalledWith(
        "order-1",
        mockTxClient
      );
    });

    it("releases reservation when physical stock was not decremented", async () => {
      const expiredAssignment = {
        id: "sub-assignment-1",
        subOrderId: "suborder-1",
        traderId: "trader-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        subOrder: {
          id: "suborder-1",
          orderId: "order-1",
          status: SubOrderStatus.ASSIGNED,
          stockDecremented: false,
          traderId: "trader-1",
          order: { id: "order-1" },
          subOrderItems: [
            {
              orderItem: {
                itemId: "item-1",
                quantity: 2,
                item: { id: "item-1", name: "Item 1" },
              },
            },
          ],
        },
      };

      mockPrisma.subOrderAssignment.findMany.mockResolvedValue([
        expiredAssignment,
      ]);
      mockTxClient.$queryRaw
        .mockResolvedValueOnce([
          {
            id: expiredAssignment.id,
            status: "PENDING",
            timeoutAt: expiredAssignment.timeoutAt,
          },
        ])
        .mockResolvedValueOnce([]);
      mockTxClient.subOrder.findUnique.mockResolvedValue({
        id: "suborder-1",
        status: SubOrderStatus.ASSIGNED,
        stockDecremented: false,
        traderId: "trader-1",
        subOrderItems: expiredAssignment.subOrder.subOrderItems,
      });

      await service.handleSubOrderTimeoutCheck();

      expect(mockSubOrdersService.releaseSubOrderReservation).toHaveBeenCalledWith(
        mockTxClient,
        expect.objectContaining({ id: "suborder-1" }),
        "trader-1"
      );
      expect(mockSubOrdersService.restoreSubOrderStock).not.toHaveBeenCalled();
    });

    it("does nothing when the locked assignment is no longer pending", async () => {
      const expiredAssignment = {
        id: "sub-assignment-1",
        subOrderId: "suborder-1",
        traderId: "trader-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() - 1000),
        subOrder: {
          id: "suborder-1",
          orderId: "order-1",
          status: SubOrderStatus.ASSIGNED,
          stockDecremented: true,
          traderId: "trader-1",
          order: { id: "order-1" },
          subOrderItems: [],
        },
      };

      mockPrisma.subOrderAssignment.findMany.mockResolvedValue([
        expiredAssignment,
      ]);
      mockTxClient.$queryRaw.mockResolvedValueOnce([
        {
          id: expiredAssignment.id,
          status: "TIMEOUT", // Already processed
          timeoutAt: expiredAssignment.timeoutAt,
        },
      ]);

      await service.handleSubOrderTimeoutCheck();

      expect(mockTxClient.subOrderAssignment.update).not.toHaveBeenCalled();
      expect(mockTxClient.subOrder.update).not.toHaveBeenCalled();
    });
  });

  describe("handleScoreRecalculation", () => {
    it("recalculates supplier scores", async () => {
      mockSupplierAssign.recalcAllSupplierScores.mockResolvedValue(5);

      await service.handleScoreRecalculation();

      expect(mockSupplierAssign.recalcAllSupplierScores).toHaveBeenCalled();
    });
  });
});
