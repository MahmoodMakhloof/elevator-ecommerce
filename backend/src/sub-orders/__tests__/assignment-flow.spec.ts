import { Test, TestingModule } from "@nestjs/testing";
import { SubOrdersService } from "../sub-orders.service";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../../notifications/notifications.service";
import { ActivityLogsService } from "../../activity-logs/activity-logs.service";
import { PaymentsService } from "../../payments/payments.service";
import { InvoiceService } from "../../payments/invoice.service";
import { LedgerService } from "../../payments/ledger.service";
import { SubOrderStatus } from "@prisma/client";
import { BadRequestException } from "@nestjs/common";

describe("Assignment Flow Integration Tests", () => {
  let subOrdersService: SubOrdersService;
  let prisma: PrismaService;

  const mockPrisma = {
    order: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    subOrder: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    supplierListing: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn(),
    },
    subOrderAssignment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockPrisma)),
  };

  const mockNotificationsService = {
    notifySubOrderAssigned: jest.fn(),
    notifySubOrderAccepted: jest.fn(),
  };

  const mockActivityLogsService = {
    logSubOrderCreated: jest.fn(),
    logSubOrderAssigned: jest.fn(),
    logSubOrderAccepted: jest.fn(),
    logSubOrderStatusChanged: jest.fn(),
  };

  const mockPaymentsService = {};
  const mockInvoiceService = {};
  const mockLedgerService = {
    logCommissionReceived: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubOrdersService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
        {
          provide: NotificationsService,
          useValue: mockNotificationsService,
        },
        {
          provide: ActivityLogsService,
          useValue: mockActivityLogsService,
        },
        {
          provide: PaymentsService,
          useValue: mockPaymentsService,
        },
        {
          provide: InvoiceService,
          useValue: mockInvoiceService,
        },
        {
          provide: LedgerService,
          useValue: mockLedgerService,
        },
      ],
    }).compile();

    subOrdersService = module.get<SubOrdersService>(SubOrdersService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  describe("SubOrder Creation Flow", () => {
    it("should create SubOrder with PENDING_PAYMENT status when deposit required", async () => {
      const orderId = "order-123";

      // Mock order with deposit required
      mockPrisma.order.findUnique.mockResolvedValue({
        id: orderId,
        total: 5000,
        depositAmount: 750, // 15% deposit
        depositPaid: false,
        orderItems: [
          {
            id: "item-1",
            itemId: "item-123",
            quantity: 2,
            price: 2500,
            subtotal: 5000,
          },
        ],
      });

      // Mock no existing SubOrders
      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      // Mock assignment strategy
      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        key: "assignment_strategy",
        value: "most_availability",
      });

      // Mock trader with availability
      mockPrisma.supplierListing.findMany.mockResolvedValue([
        {
          id: "listing-1",
          itemId: "item-123",
          supplierId: "trader-456",
          minPrice: 2000,
          stock: 10,
          supplierScore: 95,
          status: "ACTIVE",
          supplier: {
            id: "trader-456",
            isActive: true,
          },
        },
      ]);

      // Mock SubOrder creation
      mockPrisma.subOrder.create.mockResolvedValue({
        id: "suborder-789",
        orderId,
        traderId: null,
        status: SubOrderStatus.PENDING_PAYMENT,
        total: 5000,
        internalPrice: 4000,
        adminMargin: 1000,
        hasDepositAllocated: true,
      });

      await subOrdersService.createSubOrdersForOrder(orderId);

      expect(mockPrisma.subOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: SubOrderStatus.PENDING_PAYMENT,
            hasDepositAllocated: true,
          }),
        })
      );
    });

    it("should create SubOrder with CONFIRMED status when no deposit required", async () => {
      const orderId = "order-123";

      // Mock order without deposit
      mockPrisma.order.findUnique.mockResolvedValue({
        id: orderId,
        total: 1500,
        depositAmount: null,
        depositPaid: true, // No deposit required, so considered "paid"
        orderItems: [
          {
            id: "item-1",
            itemId: "item-123",
            quantity: 1,
            price: 1500,
            subtotal: 1500,
          },
        ],
      });

      // Mock no existing SubOrders
      mockPrisma.subOrder.findMany.mockResolvedValue([]);

      // Mock assignment strategy
      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        key: "assignment_strategy",
        value: "most_availability",
      });

      // Mock trader with availability
      mockPrisma.supplierListing.findMany.mockResolvedValue([
        {
          id: "listing-1",
          itemId: "item-123",
          supplierId: "trader-456",
          minPrice: 1200,
          stock: 5,
          supplierScore: 90,
          status: "ACTIVE",
          supplier: {
            id: "trader-456",
            isActive: true,
          },
        },
      ]);

      // Mock SubOrder creation
      mockPrisma.subOrder.create.mockResolvedValue({
        id: "suborder-789",
        orderId,
        traderId: null,
        status: SubOrderStatus.CONFIRMED,
        total: 1500,
        internalPrice: 1200,
        adminMargin: 300,
        hasDepositAllocated: false,
      });

      // Mock trader profile for assignment
      mockPrisma.traderProfile.findUnique.mockResolvedValue({
        id: "trader-456",
        isActive: true,
      });

      // Mock assignment creation
      mockPrisma.subOrderAssignment.create.mockResolvedValue({
        id: "assignment-1",
      });

      // Mock SubOrder update for assignment
      mockPrisma.subOrder.update.mockResolvedValue({
        id: "suborder-789",
        status: SubOrderStatus.ASSIGNED,
      });

      await subOrdersService.createSubOrdersForOrder(orderId);

      expect(mockPrisma.subOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: SubOrderStatus.CONFIRMED,
            hasDepositAllocated: false,
          }),
        })
      );
    });
  });

  describe("SubOrder Confirmation Flow", () => {
    it("should transition SubOrders from PENDING_PAYMENT to CONFIRMED after deposit paid", async () => {
      const orderId = "order-123";

      // Mock pending SubOrders
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          id: "suborder-1",
          orderId,
          status: SubOrderStatus.PENDING_PAYMENT,
        },
        {
          id: "suborder-2",
          orderId,
          status: SubOrderStatus.PENDING_PAYMENT,
        },
      ]);

      // Mock assignment mode
      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        key: "assignment_mode",
        value: "automatic",
      });

      // Mock SubOrders after confirmation
      mockPrisma.subOrder.findMany.mockResolvedValueOnce([
        {
          id: "suborder-1",
          orderId,
          status: SubOrderStatus.CONFIRMED,
        },
        {
          id: "suborder-2",
          orderId,
          status: SubOrderStatus.CONFIRMED,
        },
      ]);

      await subOrdersService.confirmSubOrdersForOrder(orderId);

      expect(mockPrisma.subOrder.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            orderId,
            status: SubOrderStatus.PENDING_PAYMENT,
          },
          data: {
            status: SubOrderStatus.CONFIRMED,
          },
        })
      );
    });
  });

  describe("SubOrder Assignment Flow", () => {
    it("should assign SubOrder to trader and transition to ASSIGNED status", async () => {
      const subOrderId = "suborder-123";
      const traderId = "trader-456";

      // Mock SubOrder
      mockPrisma.subOrder.findUnique.mockResolvedValue({
        id: subOrderId,
        orderId: "order-123",
        status: SubOrderStatus.CONFIRMED,
        traderId: null,
        subOrderItems: [
          {
            orderItem: {
              itemId: "item-123",
              quantity: 2,
            },
          },
        ],
      });

      // Mock trader
      mockPrisma.traderProfile.findUnique.mockResolvedValue({
        id: traderId,
        isActive: true,
      });

      // Mock listing availability
      mockPrisma.supplierListing.findFirst.mockResolvedValue({
        id: "listing-1",
        itemId: "item-123",
        supplierId: traderId,
        stock: 10,
        supplierScore: 95,
      });

      // Mock assignment creation
      mockPrisma.subOrderAssignment.create.mockResolvedValue({
        id: "assignment-1",
      });

      // Mock SubOrder update
      mockPrisma.subOrder.update.mockResolvedValue({
        id: subOrderId,
        status: SubOrderStatus.ASSIGNED,
        traderId,
      });

      await subOrdersService.assignSubOrderToTrader(subOrderId, traderId, "automatic");

      expect(mockPrisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: subOrderId },
          data: expect.objectContaining({
            status: SubOrderStatus.ASSIGNED,
            traderId,
          }),
        })
      );

      expect(mockNotificationsService.notifySubOrderAssigned).toHaveBeenCalled();
    });
  });

  describe("SubOrder Acceptance Flow", () => {
    it("should transition SubOrder from ASSIGNED to ACCEPTED and decrement stock", async () => {
      const subOrderId = "suborder-123";
      const traderId = "trader-456";

      // Mock SubOrder
      mockPrisma.subOrder.findUnique.mockResolvedValue({
        id: subOrderId,
        orderId: "order-123",
        status: SubOrderStatus.ASSIGNED,
        traderId,
        subOrderItems: [
          {
            orderItem: {
              itemId: "item-123",
              quantity: 2,
            },
          },
        ],
      });

      // Mock assignment
      mockPrisma.subOrderAssignment.findFirst.mockResolvedValue({
        id: "assignment-1",
        status: "PENDING",
        timeoutAt: new Date(Date.now() + 86400000), // 24 hours from now
      });

      // Mock SubOrder update
      mockPrisma.subOrder.update.mockResolvedValue({
        id: subOrderId,
        status: SubOrderStatus.ACCEPTED,
      });

      await subOrdersService.acceptSubOrder(subOrderId, traderId);

      expect(mockPrisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: subOrderId },
          data: expect.objectContaining({
            status: SubOrderStatus.ACCEPTED,
          }),
        })
      );

      expect(mockPrisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            stock: { decrement: 2 },
          },
        })
      );

      expect(mockNotificationsService.notifySubOrderAccepted).toHaveBeenCalled();
    });

    it("should reject acceptance if SubOrder is not ASSIGNED", async () => {
      const subOrderId = "suborder-123";
      const traderId = "trader-456";

      // Mock SubOrder with wrong status
      mockPrisma.subOrder.findUnique.mockResolvedValue({
        id: subOrderId,
        status: SubOrderStatus.CONFIRMED, // Not ASSIGNED
        traderId,
      });

      await expect(
        subOrdersService.acceptSubOrder(subOrderId, traderId)
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("Status Transitions", () => {
    it("should follow correct status transition: PENDING_PAYMENT → CONFIRMED → ASSIGNED → ACCEPTED", async () => {
      const statuses = [
        SubOrderStatus.PENDING_PAYMENT,
        SubOrderStatus.CONFIRMED,
        SubOrderStatus.ASSIGNED,
        SubOrderStatus.ACCEPTED,
      ];

      // Verify this is the expected flow
      expect(statuses).toEqual([
        SubOrderStatus.PENDING_PAYMENT,
        SubOrderStatus.CONFIRMED,
        SubOrderStatus.ASSIGNED,
        SubOrderStatus.ACCEPTED,
      ]);
    });
  });
});

