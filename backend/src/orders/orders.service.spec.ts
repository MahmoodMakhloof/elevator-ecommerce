import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, BadRequestException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";
import { SubOrdersService } from "../sub-orders/sub-orders.service";
import { ShippingCostService } from "../shipping/shipping-cost.service";
import { SectionsService } from "../sections/sections.service";
import { InvoiceService } from "../payments/invoice.service";
import { LoyaltyService } from "../loyalty/loyalty.service";

/**
 * Regression tests for the order-status state machine and authorization
 * hardening (BUG-02). These guard against a customer driving their own order to
 * a terminal/paid state and against illegal status jumps.
 */
describe("OrdersService.updateStatus", () => {
  let service: OrdersService;

  const mockPrisma = {
    order: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    subOrder: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  const mockNotifications = { notifyOrderStatusChanged: jest.fn() };
  const mockActivityLogs = { logOrderStatusChanged: jest.fn() };

  const baseOrder = {
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "user-1",
    traderId: null,
    status: "CONFIRMED",
    orderItems: [],
    subOrders: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: {} },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        {
          provide: LoyaltyService,
          useValue: {
            // Default: BRONZE customer, no discount — keeps legacy pricing
            // expectations intact. Tests that exercise loyalty override this.
            computeOrderDiscount: jest
              .fn()
              .mockResolvedValue({ tier: "BRONZE", discount: 0 }),
          },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.subOrder.count.mockResolvedValue(0);
  });

  it("rejects a CUSTOMER trying to change their own order status", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...baseOrder });

    await expect(
      service.updateStatus("order-1", "DELIVERED" as any, "user-1", "CUSTOMER")
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(mockPrisma.order.update).not.toHaveBeenCalled();
  });

  it("rejects an illegal transition out of a terminal state (CANCELLED -> SHIPPED)", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      status: "CANCELLED",
    });

    await expect(
      service.updateStatus("order-1", "SHIPPED" as any, "admin-1", "ADMIN")
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrisma.order.update).not.toHaveBeenCalled();
  });

  it("rejects a backward transition (DELIVERED -> PENDING)", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      status: "DELIVERED",
    });

    await expect(
      service.updateStatus("order-1", "PENDING" as any, "admin-1", "ADMIN")
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrisma.order.update).not.toHaveBeenCalled();
  });

  it("allows a valid forward transition for ADMIN (CONFIRMED -> SHIPPED)", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      status: "CONFIRMED",
    });
    mockPrisma.order.update.mockResolvedValue({});

    await expect(
      service.updateStatus("order-1", "SHIPPED" as any, "admin-1", "ADMIN")
    ).resolves.toEqual({ message: "Order status updated successfully" });

    expect(mockPrisma.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "SHIPPED" },
    });
  });
});

/**
 * Regression tests for supplier selection during order creation.
 * planSuppliersForOrder must never pick a listing whose trader is
 * deactivated or unverified, even if it is the cheapest ACTIVE listing —
 * mirroring PricingEngineService.getItemPrice, which already excludes such
 * suppliers from the public price and stock.
 */
describe("OrdersService.planSuppliersForOrder", () => {
  let service: OrdersService;

  const mockPrisma = {
    supplierListing: {
      findMany: jest.fn(),
    },
  };

  const makeListing = (overrides: Record<string, any>) => ({
    id: "listing-x",
    itemId: "item-1",
    supplierId: "trader-x",
    supplierPrice: 100,
    shippingCost: 0,
    stock: 10,
    leadTimeDays: 2,
    supplierScore: 50,
    status: "ACTIVE",
    supplier: { isActive: true, isVerified: true },
    ...overrides,
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: {} },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        {
          provide: LoyaltyService,
          useValue: {
            // Default: BRONZE customer, no discount — keeps legacy pricing
            // expectations intact. Tests that exercise loyalty override this.
            computeOrderDiscount: jest
              .fn()
              .mockResolvedValue({ tier: "BRONZE", discount: 0 }),
          },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
  });

  const plan = (items: { itemId: string; quantity: number }[]) =>
    (service as any).planSuppliersForOrder(items) as Promise<
      Map<string, { supplierId: string; listingId: string; internalSupplierPrice: number }>
    >;

  it("skips a cheaper ACTIVE listing from a deactivated supplier and picks the verified one", async () => {
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      makeListing({
        id: "listing-dead",
        supplierId: "trader-dead",
        supplierPrice: 100, // cheaper, but its trader is disabled
        supplier: { isActive: false, isVerified: false },
      }),
      makeListing({
        id: "listing-alive",
        supplierId: "trader-alive",
        supplierPrice: 200,
        supplier: { isActive: true, isVerified: true },
      }),
    ]);

    const result = await plan([{ itemId: "item-1", quantity: 1 }]);

    expect(result.get("item-1")).toEqual(
      expect.objectContaining({
        supplierId: "trader-alive",
        listingId: "listing-alive",
        internalSupplierPrice: 200,
      })
    );
  });

  it("skips an active-but-unverified supplier the same way", async () => {
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      makeListing({
        id: "listing-unverified",
        supplierId: "trader-unverified",
        supplierPrice: 100,
        supplier: { isActive: true, isVerified: false },
      }),
      makeListing({
        id: "listing-alive",
        supplierId: "trader-alive",
        supplierPrice: 200,
      }),
    ]);

    const result = await plan([{ itemId: "item-1", quantity: 1 }]);

    expect(result.get("item-1")?.supplierId).toBe("trader-alive");
  });

  it("returns no plan entry when every ACTIVE listing belongs to a disabled supplier", async () => {
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      makeListing({
        id: "listing-dead",
        supplierId: "trader-dead",
        supplier: { isActive: false, isVerified: false },
      }),
    ]);

    const result = await plan([{ itemId: "item-1", quantity: 1 }]);

    expect(result.get("item-1")).toBeUndefined();
    expect(result.size).toBe(0);
  });
});
