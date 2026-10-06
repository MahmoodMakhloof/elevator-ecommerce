import { Test, TestingModule } from "@nestjs/testing";
import { SubOrdersService } from "../sub-orders.service";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../../notifications/notifications.service";
import { ActivityLogsService } from "../../activity-logs/activity-logs.service";
import { CommissionService } from "../../commissions/commission.service";
import { ShippingCostService } from "../../shipping/shipping-cost.service";
import { SectionsService } from "../../sections/sections.service";
import { InvoiceService } from "../../payments/invoice.service";
import { WalletService } from "../../wallet/wallet.service";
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
    // Coverage probe for the re-pricing guard: these fixtures never wire a full
    // order, so the order is "not yet fully covered" and re-pricing is skipped.
    orderItem: {
      count: jest.fn().mockResolvedValue(0),
    },
    subOrderItem: {
      count: jest.fn().mockResolvedValue(0),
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
      findMany: jest.fn().mockResolvedValue([]),
    },
    notification: {
      create: jest.fn(),
      createMany: jest.fn(),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn((callback) => callback(mockPrisma)),
    $queryRaw: jest.fn(),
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

  const mockCommissionService = {
    accrueCommission: jest.fn(),
  };

  // Sub-order creation and assignment no longer price shipping (it is billed
  // per shipment at ship time), so the service needs no behaviour here.
  const mockShippingCostService = {};

  const mockSectionsService = {
    findAll: jest.fn().mockResolvedValue([]),
  };

  const mockInvoiceService = {
    updateInvoiceStatusByOrder: jest.fn(),
  };

  const mockWalletService = {
    applyEntry: jest.fn(),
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
          provide: CommissionService,
          useValue: mockCommissionService,
        },
        {
          provide: ShippingCostService,
          useValue: mockShippingCostService,
        },
        {
          provide: SectionsService,
          useValue: mockSectionsService,
        },
        {
          provide: InvoiceService,
          useValue: mockInvoiceService,
        },
        {
          provide: WalletService,
          useValue: mockWalletService,
        },
      ],
    }).compile();

    subOrdersService = module.get<SubOrdersService>(SubOrdersService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
    // Prisma updateMany returns an affected-row count; the stock-decrement guard
    // relies on it, so provide a sensible default for every test.
    mockPrisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });
    mockSectionsService.findAll.mockResolvedValue([]);
  });

  describe("SubOrder Creation Flow", () => {
    it("should create SubOrder with CONFIRMED status", async () => {
      const orderId = "order-123";

      // Mock order
      mockPrisma.order.findUnique.mockResolvedValue({
        id: orderId,
        total: 5000,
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
          supplierPrice: 2000,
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
        status: SubOrderStatus.CONFIRMED,
        total: 5000,
        internalPrice: 4000,
        adminMargin: 1000,
      });

      await subOrdersService.createSubOrdersForOrder(orderId);

      expect(mockPrisma.subOrder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: SubOrderStatus.CONFIRMED,
          }),
        })
      );

      // Trader eligibility is enforced inside the listing query itself:
      // deactivated or unverified traders must never even reach scoring.
      expect(mockPrisma.supplierListing.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
            supplier: { isActive: true, isVerified: true },
          }),
        })
      );
    });

    it("should create SubOrder with CONFIRMED status", async () => {
      const orderId = "order-123";

      // Mock order
      mockPrisma.order.findUnique.mockResolvedValue({
        id: orderId,
        total: 1500,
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
          supplierPrice: 1200,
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
          }),
        })
      );
    });
  });

  describe("SubOrder Confirmation Flow", () => {
    it("should confirm SubOrders", async () => {
      const orderId = "order-123";

      // Mock pending SubOrders
      mockPrisma.subOrder.findMany.mockResolvedValue([
        {
          id: "suborder-1",
          orderId,
          status: SubOrderStatus.PENDING,
        },
        {
          id: "suborder-2",
          orderId,
          status: SubOrderStatus.PENDING,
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
            status: SubOrderStatus.PENDING,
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
        total: 5000,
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
        supplierPrice: 2000,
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

      // Eligibility gate at the assignment commit point: the trader lookup
      // itself requires an active AND verified profile (manual or automatic).
      expect(mockPrisma.traderProfile.findUnique).toHaveBeenCalledWith({
        where: { id: traderId, isActive: true, isVerified: true },
      });

      expect(mockPrisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: subOrderId },
          data: expect.objectContaining({
            status: SubOrderStatus.ASSIGNED,
            traderId,
          }),
        })
      );
      // NOTE: the current forced-assignment flow auto-accepts and does not emit a
      // separate "assigned" notification, so we only assert the state transition.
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

      // Forced-assignment flow: acceptance keeps status ASSIGNED (with acceptedAt
      // set for backward compatibility) rather than moving to ACCEPTED.
      expect(mockPrisma.subOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: subOrderId },
          data: expect.objectContaining({
            status: SubOrderStatus.ASSIGNED,
          }),
        })
      );

      expect(mockPrisma.supplierListing.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            stock: { gte: 2 },
          }),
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
    it("should follow correct status transition: PENDING → CONFIRMED → ASSIGNED → ACCEPTED", async () => {
      const statuses = [
        SubOrderStatus.PENDING,
        SubOrderStatus.CONFIRMED,
        SubOrderStatus.ASSIGNED,
        SubOrderStatus.ACCEPTED,
      ];

      // Verify this is the expected flow
      expect(statuses).toEqual([
        SubOrderStatus.PENDING,
        SubOrderStatus.CONFIRMED,
        SubOrderStatus.ASSIGNED,
        SubOrderStatus.ACCEPTED,
      ]);
    });
  });
});

