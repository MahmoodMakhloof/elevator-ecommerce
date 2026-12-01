import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, BadRequestException, NotFoundException, Logger } from "@nestjs/common";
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
import { WalletService } from "../wallet/wallet.service";
import { DepositStatus } from "@prisma/client";
import { toDecimal } from "../common/money.util";
import { COD_CLOSED_MESSAGE, DEPOSIT_CLOSED_MESSAGE } from "./dto/create-order.dto";
import { UploadedAssetService, parseOwnReceiptUrl } from "../upload/uploaded-asset.service";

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
    orderItem: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    supplierListing: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    subOrder: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn((fn: any) => fn(mockPrisma)),
    $queryRaw: jest.fn().mockResolvedValue([]),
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
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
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
            assertMonthlyCapInTx: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: WalletService,
          useValue: {
            applyEntryTx: jest
              .fn()
              .mockResolvedValue({ transactionId: 'wtx', balanceAfter: 0 }),
          },
        },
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

  it("refuses a no-op change to the status the order already has, and notifies nobody", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...baseOrder, status: "CANCELLED" });
    mockPrisma.order.update.mockClear();
    mockNotifications.notifyOrderStatusChanged.mockClear();

    await expect(
      service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN")
    ).rejects.toThrow(BadRequestException);

    expect(mockPrisma.order.update).not.toHaveBeenCalled();
    expect(mockNotifications.notifyOrderStatusChanged).not.toHaveBeenCalled();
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

  it("releases checkout reservations atomically when cancelling an order", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      status: "CONFIRMED",
      stockReservedAtCheckout: true,
    });
    mockPrisma.order.update.mockResolvedValue({});
    mockPrisma.orderItem.findMany.mockResolvedValue([
      {
        itemId: "item-1",
        quantity: 3,
        reservedSupplierId: "trader-1",
      },
    ]);
    mockPrisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.updateStatus("order-1", "CANCELLED" as any, "admin-1", "ADMIN")
    ).resolves.toEqual({ message: "Order status updated successfully" });

    // Both status update and reservation release must happen inside the same transaction.
    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockPrisma.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { status: "CANCELLED" },
    });
    expect(mockPrisma.supplierListing.updateMany).toHaveBeenCalledWith({
      where: {
        itemId: "item-1",
        supplierId: "trader-1",
        reservedStock: { gte: 3 },
      },
      data: { reservedStock: { decrement: 3 } },
    });
    expect(mockPrisma.order.update).toHaveBeenLastCalledWith({
      where: { id: "order-1" },
      data: { stockReservedAtCheckout: false },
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
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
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
            assertMonthlyCapInTx: jest.fn().mockResolvedValue(undefined),
          },
        },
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

/**
 * Fake-order protection at checkout (BREAK-THE-SYSTEM case 3):
 *  - A customer auto-BLOCKED for repeated customer-fault delivery failures is
 *    refused before any pricing/assignment work happens.
 *  - COD orders above the customer's tiered cap don't get rejected; they're
 *    held pending a deposit (depositStatus PENDING) and suppliers are NOT
 *    notified / sub-orders NOT created until the deposit is settled.
 *  - Orders at or below the cap flow through normally.
 *  - The cap grows with the customer's successfully delivered orders.
 */
describe("OrdersService.create — fake-order protection", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    user: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    order: { count: jest.fn(), create: jest.fn() },
    // Display names for out-of-stock rejections.
    item: { findMany: jest.fn() },
    supplierListing: {
      findMany: jest.fn(),
      findUnique: jest.fn().mockResolvedValue({
        id: "listing-1",
        itemId: "item-1",
        supplierId: "trader-1",
        supplierPrice: 100,
        shippingCost: 0,
        stock: 100,
        reservedStock: 0,
        supplierScore: 50,
        status: "ACTIVE",
        supplier: { isActive: true, isVerified: true },
      }),
      update: jest.fn().mockResolvedValue({}),
    },
    systemSetting: { findMany: jest.fn(), findUnique: jest.fn() },
    customerWallet: { findUnique: jest.fn().mockResolvedValue(null) },
    section: { findUnique: jest.fn().mockResolvedValue({ ordersEnabled: true, country: { code: "EG" } }) },
    // Store country gate (geo/store-countries.ts): Egypt ships.
    country: { findUnique: jest.fn().mockResolvedValue({ code: "EG", storeEnabled: true }) },
    $transaction: jest.fn((fn: any) => fn(mockPrisma)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };

  const mockPricingEngine = { getItemPrice: jest.fn() };
  const mockSubOrders = { createSubOrdersForOrder: jest.fn() };
  const mockInvoice = { createInvoiceForOrder: jest.fn() };
  const mockNotifications = {
    notifyOrderCreated: jest.fn(),
    create: jest.fn(),
  };
  const mockActivityLogs = { logOrderCreated: jest.fn() };
  // The default itemDto ships to shippingAddress.governorate "Cairo" — this
  // must name-match so destinationSectionId resolves (an order with no
  // resolvable destination is now rejected outright; see the "rejects an
  // order with no resolvable destination" test below for that path).
  const mockSections = {
    findAll: jest.fn().mockResolvedValue([{ id: 'section-cairo', name: 'Cairo', nameAr: 'القاهرة' }]),
  };
  const mockShippingCost = {
    calculateClassShippingCost: jest.fn().mockResolvedValue({ cost: 0 }),
  };

  const itemDto = {
    items: [{ itemId: "item-1", quantity: 1 }],
    shippingAddress: { governorate: "Cairo" },
    paymentMethod: "BANK_TRANSFER",
    bankTransferAmount: "FULL",
  } as any;

  const setItemPrice = (finalPrice: number) =>
    mockPricingEngine.getItemPrice.mockResolvedValue({
      finalPrice,
      adminMargin: Math.round(finalPrice * 0.2),
      stockAvailability: { totalStock: 100 },
    });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: mockPricingEngine },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: mockSubOrders },
        { provide: ShippingCostService, useValue: mockShippingCost },
        { provide: SectionsService, useValue: mockSections },
        { provide: InvoiceService, useValue: mockInvoice },
        {
          provide: LoyaltyService,
          useValue: {
            computeOrderDiscount: jest
              .fn()
              .mockResolvedValue({ tier: "BRONZE", discount: 0 }),
            assertMonthlyCapInTx: jest.fn().mockResolvedValue(undefined),
          },
        },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();

    // Defaults: NORMAL customer, no delivered history, policy defaults (cap 15k,
    // +10k/delivered, deposit 25%), one viable supplier for item-1.
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Customer",
      trustStatus: "NORMAL",
    });
    mockPrisma.order.count.mockResolvedValue(0);
    mockPrisma.item.findMany.mockResolvedValue([
      { id: "item-1", name: "Guide Shoe", nameAr: "حذاء دليل" },
    ]);
    mockPrisma.systemSetting.findMany.mockResolvedValue([]); // -> POLICY_DEFAULTS
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
    mockPrisma.customerWallet.findUnique.mockResolvedValue(null); // no debt by default
    // itemDto's shippingAddress.governorate "Cairo" must name-match by default —
    // an unresolved destination is now rejected outright (see the dedicated test).
    mockSections.findAll.mockResolvedValue([{ id: 'section-cairo', name: 'Cairo', nameAr: 'القاهرة' }]);
    mockPrisma.supplierListing.findMany.mockResolvedValue([
      {
        id: "listing-1",
        itemId: "item-1",
        supplierId: "trader-1",
        supplierPrice: 100,
        shippingCost: 0,
        stock: 100,
        supplierScore: 50,
        status: "ACTIVE",
        supplier: { isActive: true, isVerified: true },
      },
    ]);
    mockPrisma.order.create.mockImplementation(({ data }: any) =>
      Promise.resolve({
        id: "order-1",
        ...data,
        user: { name: "Customer" },
        orderItems: [],
      })
    );
  });

  it("refuses a BLOCKED customer before any pricing work", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Customer",
      trustStatus: "BLOCKED",
    });

    await expect(service.create("user-1", itemDto)).rejects.toBeInstanceOf(
      ForbiddenException
    );

    expect(mockPricingEngine.getItemPrice).not.toHaveBeenCalled();
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  // ── Verified pro discount (pricing-engine/pro-discount.ts) ─────────────
  // Montra waives part of its commission; the supplier is paid its normal
  // price and Montra's margin on the line is what was actually charged.
  const proPricing = {
    finalPrice: 1025,
    regularPrice: 1050,
    internalSupplierPrice: 1000,
    adminMargin: 25,
    proType: "TECHNICIAN",
    proDiscountPct: 50,
    proDiscount: 25,
    proCommissionBefore: 50,
    proSupplierCeiling: 1014.85,
    stockAvailability: { totalStock: 100 },
  };
  const listingAt = (supplierPrice: number) => ({
    id: "listing-1",
    itemId: "item-1",
    supplierId: "trader-1",
    supplierPrice,
    shippingCost: 0,
    stock: 100,
    supplierScore: 50,
    status: "ACTIVE",
    supplier: { isActive: true, isVerified: true },
  });

  it("prices a verified technician with the commission discount and records the audit", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Customer",
      trustStatus: "NORMAL",
      proVerifiedAt: new Date(),
      proType: "TECHNICIAN",
    });
    mockPricingEngine.getItemPrice.mockResolvedValue(proPricing);
    mockPrisma.supplierListing.findMany.mockResolvedValue([listingAt(1000)]);

    await service.create("user-1", itemDto);

    expect(mockPricingEngine.getItemPrice).toHaveBeenCalledWith("item-1", "user-1", { proType: "TECHNICIAN" });
    const data = mockPrisma.order.create.mock.calls[0][0].data;
    expect(data.proPricing).toBe(true);
    expect(data.proType).toBe("TECHNICIAN");
    expect(data.proDiscount).toBe(25);
    expect(data.total).toBe(1025);
    const line = data.orderItems.create[0];
    expect(line.price).toBe(1025);
    // Supplier paid its normal price; Montra's margin is what was charged.
    expect(line.internalSupplierPrice).toBe(1000);
    expect(line.adminMargin).toBe(25);
    expect(line.regularPrice).toBe(1050);
    expect(line.proDiscountPct).toBe(50);
    expect(line.commissionBefore).toBe(50);
  });

  it("never plans a supplier above the pro ceiling (Montra keeps its minimum margin)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Customer",
      trustStatus: "NORMAL",
      proVerifiedAt: new Date(),
      proType: "TECHNICIAN",
    });
    mockPricingEngine.getItemPrice.mockResolvedValue(proPricing);
    // 1020 is below the pro price (1025) but above the ceiling (1014.85).
    mockPrisma.supplierListing.findMany.mockResolvedValue([listingAt(1020)]);

    await expect(service.create("user-1", itemDto)).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("an unverified applicant is priced as a regular customer", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Customer",
      trustStatus: "NORMAL",
      proVerifiedAt: null,
      proType: "COMPANY",
    });
    setItemPrice(1000);

    await service.create("user-1", itemDto);

    expect(mockPricingEngine.getItemPrice).toHaveBeenCalledWith("item-1", "user-1", { proType: null });
    const data = mockPrisma.order.create.mock.calls[0][0].data;
    expect(data.proPricing).toBeUndefined();
    expect(data.orderItems.create[0].regularPrice).toBeUndefined();
  });

  it("refuses cash on delivery before any pricing work", async () => {
    await expect(
      service.create("user-1", { ...itemDto, paymentMethod: "CASH_ON_DELIVERY" }),
    ).rejects.toThrow(COD_CLOSED_MESSAGE);
    expect(mockPricingEngine.getItemPrice).not.toHaveBeenCalled();
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it.each([
    ["zero", 0],
    ["negative", -3],
    ["fractional", 1.5],
  ])("rejects a %s quantity before any pricing work", async (_label, quantity) => {
    await expect(
      service.create("user-1", { ...itemDto, items: [{ itemId: "item-1", quantity }] })
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPricingEngine.getItemPrice).not.toHaveBeenCalled();
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects the same item twice in one order", async () => {
    await expect(
      service.create("user-1", {
        ...itemDto,
        items: [
          { itemId: "item-1", quantity: 1 },
          { itemId: "item-1", quantity: 2 },
        ],
      })
    ).rejects.toThrow(/only once/);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("holds a FULL order as a 100% transfer and does NOT start fulfillment", async () => {
    setItemPrice(10000);

    await service.create("user-1", itemDto);

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.paymentMethod).toBe("BANK_TRANSFER");
    expect(created.depositStatus).toBe("PENDING");
    expect(created.depositPercent).toBe(1);
    expect(created.depositAmount).toBe(10000);
    expect(created.status).toBe("PENDING");
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
    expect(mockNotifications.notifyOrderCreated).not.toHaveBeenCalled();
  });

  it("holds a DEPOSIT order for 25% on any order size", async () => {
    setItemPrice(1000); // well under the old COD cap: the deposit still applies

    const result = await service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" });

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.depositStatus).toBe("PENDING");
    expect(created.depositPercent).toBe(0.25);
    expect(created.depositAmount).toBe(250);
    expect(result.deposit.balance).toBe(750);
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("refuses DEPOSIT while the admin has deposits switched off", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_enabled", value: "0" }]);
    setItemPrice(10000);

    await expect(
      service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" }),
    ).rejects.toThrow(DEPOSIT_CLOSED_MESSAGE);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockInvoice.createInvoiceForOrder).not.toHaveBeenCalled();
  });

  // A fractional total (piastres) rounds the FULL hold up or down to the
  // nearest whole pound. Whatever direction the rounding goes, a FULL order
  // is fully prepaid: the balance the courier collects must read exactly 0,
  // never a negative "top-up" from a deposit that rounded above the total.
  it("reads a FULL order's cash balance as exactly 0, even when the total isn't a whole pound", async () => {
    setItemPrice(1234.56); // rounds up to a 1235 EGP hold

    const result = await service.create("user-1", itemDto);

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.depositAmount).toBe(1235);
    expect(result.deposit.balance).toBe(0);
  });

  // Same rounding hazard on the DEPOSIT side: the balance must always be the
  // non-negative remainder of the (fractional) total minus the (whole-pound)
  // deposit, never negative.
  it("computes a non-negative cash balance for a DEPOSIT order whose total isn't a whole pound", async () => {
    setItemPrice(1234.56); // 25% of 1234.56 = 308.64 -> rounds to 309

    const result = await service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" });

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.depositAmount).toBe(309);
    expect(result.deposit.balance).toBe(925.56);
    expect(result.deposit.balance).toBeGreaterThanOrEqual(0);
  });

  it("uses deposit + cash-balance wording for a DEPOSIT order", async () => {
    setItemPrice(50000);

    const result = await service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" });

    expect(result.deposit.percent).toBe(0.25);
    expect(result.deposit.amount).toBe(12500);
    expect(result.deposit.balance).toBe(37500);
    expect(result.deposit.message).toContain("عربون 25%");
    expect(result.deposit.message).toContain("37500");
    expect(result.deposit.message).toContain("عند الاستلام");
    expect(result.deposit.message).not.toContain("يتجاوز");
    expect(mockNotifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "بانتظار تأكيد العربون",
        message: expect.stringContaining("37500"),
      }),
    );
  });

  it("rejects an order into a governorate closed for parts orders", async () => {
    setItemPrice(10000);
    mockPrisma.section.findUnique.mockResolvedValueOnce({ ordersEnabled: false });

    await expect(
      service.create("user-1", { ...itemDto, destinationSectionId: "closed-section" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("refuses checkout to a country where the store is not available", async () => {
    setItemPrice(10000);
    mockPrisma.country.findUnique.mockResolvedValueOnce({ code: "EG", storeEnabled: false });

    await expect(
      service.create("user-1", { ...itemDto, destinationSectionId: "open-section" }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: "STORE_NOT_AVAILABLE" }) });
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("allows an order into a governorate open for parts orders", async () => {
    setItemPrice(10000);
    mockPrisma.section.findUnique.mockResolvedValueOnce({ ordersEnabled: true });

    await service.create("user-1", { ...itemDto, destinationSectionId: "open-section" });

    expect(mockPrisma.order.create).toHaveBeenCalled();
  });

  it("rejects an order whose shippingAddress.governorate matches no known section, instead of silently giving free shipping", async () => {
    setItemPrice(10000);

    await expect(
      service.create("user-1", {
        items: itemDto.items,
        shippingAddress: { governorate: "Atlantis" }, // matches nothing in mockSections
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    // Never reached shipping-cost calculation with a 0-cost fallback.
    expect(mockShippingCost.calculateClassShippingCost).not.toHaveBeenCalled();
  });

  // A 100% bank-transfer hold is a voluntary full prepayment, not a COD-cap
  // deposit: nothing was exceeded and it isn't a عربون, so it must not reuse
  // the tiered-deposit wording.
  it("uses full-prepayment wording (not عربون) for a 100% bank transfer", async () => {
    setItemPrice(10000);

    const result = await service.create("user-1", {
      ...itemDto,
      paymentMethod: "BANK_TRANSFER",
      bankTransferAmount: "FULL",
    });

    expect(result.deposit.percent).toBe(1);
    expect(result.deposit.message).not.toContain("عربون");
    expect(result.deposit.message).toContain("التحويل البنكي");

    expect(mockNotifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "بانتظار تأكيد التحويل البنكي",
        message: expect.not.stringContaining("عربون"),
      })
    );
  });

});

/**
 * resolvePaymentHold decides how much the platform holds before releasing
 * fulfillment: the whole total (FULL) or the configured deposit (DEPOSIT).
 */
describe("bank transfer at checkout", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    systemSetting: { findMany: jest.fn(), findUnique: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
        {
          provide: WalletService,
          useValue: { applyEntryTx: jest.fn().mockResolvedValue({ transactionId: "wtx", balanceAfter: 0 }) },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "0.25" }]);
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
  });

  it("holds a FULL bank transfer as a 100% deposit without reading settings", async () => {
    const result = await service.resolvePaymentHold(toDecimal(10000), "FULL");
    expect(result).toEqual({ depositStatus: DepositStatus.PENDING, depositPercent: 1, depositAmount: 10000 });
    expect(mockPrisma.systemSetting.findMany).not.toHaveBeenCalled();
  });

  it("holds a DEPOSIT at the configured percent, on small orders too", async () => {
    expect(await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).toEqual({
      depositStatus: DepositStatus.PENDING,
      depositPercent: 0.25,
      depositAmount: 2500,
    });
    expect((await service.resolvePaymentHold(toDecimal(1000), "DEPOSIT")).depositAmount).toBe(250);
  });

  it("refuses DEPOSIT when deposits are switched off", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_enabled", value: "0" }]);
    await expect(service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).rejects.toThrow(DEPOSIT_CLOSED_MESSAGE);
  });

  it("refuses DEPOSIT when the configured percent is 0", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "0" }]);
    await expect(service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses DEPOSIT when a tiny configured percent rounds the hold down to 0 EGP", async () => {
    // 0.001 is > 0 (policy stays "enabled"), but 0.001 * 400 = 0.4, which rounds
    // to a 0-pound deposit — a PENDING hold for nothing is worse than no hold.
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "0.001" }]);
    await expect(service.resolvePaymentHold(toDecimal(400), "DEPOSIT")).rejects.toThrow(DEPOSIT_CLOSED_MESSAGE);
  });

  it("refuses a missing FULL/DEPOSIT choice", async () => {
    await expect(service.resolvePaymentHold(toDecimal(10000), undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("clamps a misconfigured order_deposit_percent below 1 so a DEPOSIT can never read as paid-in-full", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "1" }]);
    const result = await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");
    expect(result.depositPercent).toBe(0.99);
    expect(result.depositAmount).toBe(9900);
  });

  it("logs a warning with the configured and clamped values when the clamp traps a value", async () => {
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "1.5" }]);

    await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("1.5"));
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("0.99"));
    warnSpy.mockRestore();
  });

  it("does not warn when order_deposit_percent is within bounds", async () => {
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

/**
 * Admin settles a held large-order deposit. CONFIRM/WAIVE both release the held
 * fulfillment (sub-orders + supplier assignment happen now, not at checkout);
 * a non-pending order can't be settled twice.
 */
describe("OrdersService.settleDeposit", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    order: { findUnique: jest.fn(), update: jest.fn() },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    notification: { createMany: jest.fn() },
  };
  const mockSubOrders = { createSubOrdersForOrder: jest.fn() };
  const mockNotifications = { create: jest.fn() };
  const mockActivityLogs = { logOrderStatusChanged: jest.fn() };

  const pendingOrder = {
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "user-1",
    status: "PENDING",
    depositStatus: "PENDING",
    depositAmount: 12500,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: mockSubOrders },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.order.update.mockResolvedValue({});
  });

  it("confirms a pending deposit and releases fulfillment", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...pendingOrder });

    await service.settleDeposit("order-1", "admin-1", "CONFIRM");

    const update = mockPrisma.order.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: "order-1", depositStatus: "PENDING", status: { notIn: ["CANCELLED", "DELIVERED"] } });
    expect(update.data.depositStatus).toBe("CONFIRMED");
    expect(update.data.status).toBe("CONFIRMED");
    expect(update.data.depositConfirmedBy).toBe("admin-1");
    expect(update.data.depositConfirmedAt).toBeInstanceOf(Date);
    expect(mockSubOrders.createSubOrdersForOrder).toHaveBeenCalledWith("order-1");
  });

  it("does not revive a cancelled order", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...pendingOrder, status: "CANCELLED" });
    await expect(service.settleDeposit("order-1", "admin-1", "CONFIRM")).rejects.toThrow(BadRequestException);
    expect(mockPrisma.order.update).not.toHaveBeenCalled();
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("rejects a concurrent payment-state change before fulfillment", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...pendingOrder });
    mockPrisma.order.update.mockRejectedValueOnce({ code: "P2025" });
    await expect(service.settleDeposit("order-1", "admin-1", "CONFIRM")).rejects.toThrow("Payment state changed");
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("waives a pending deposit and still releases fulfillment", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({ ...pendingOrder });

    await service.settleDeposit("order-1", "admin-1", "WAIVE");

    expect(mockPrisma.order.update.mock.calls[0][0].data.depositStatus).toBe("WAIVED");
    expect(mockSubOrders.createSubOrdersForOrder).toHaveBeenCalledWith("order-1");
  });

  it("refuses to settle an order whose deposit is not pending", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...pendingOrder,
      depositStatus: "CONFIRMED",
    });

    await expect(
      service.settleDeposit("order-1", "admin-1", "CONFIRM")
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("throws NotFound for a missing order", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(null);

    await expect(
      service.settleDeposit("missing", "admin-1", "CONFIRM")
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

/**
 * settleDeposit also handles the offline-receipt flow: an admin can CONFIRM,
 * WAIVE, or REJECT a submitted bank-transfer receipt. CONFIRM/WAIVE release
 * fulfillment; REJECT sends the order back to awaiting payment. A CONFIRM on
 * a depositPercent >= 1 order (the whole total was paid by transfer) also
 * settles paymentStatus to PAID.
 */
describe("settleDeposit with receipts", () => {
  let service: OrdersService;

  const prisma: any = {
    order: { findUnique: jest.fn(), update: jest.fn() },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    notification: { createMany: jest.fn() },
  };
  const subOrdersService = { createSubOrdersForOrder: jest.fn() };
  const mockNotifications = { create: jest.fn() };
  const mockActivityLogs = { logOrderStatusChanged: jest.fn() };
  const mockInvoiceService = { createInvoiceForOrder: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: subOrdersService },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: mockInvoiceService },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    prisma.user.findMany.mockResolvedValue([]);
    prisma.order.update.mockResolvedValue({});
    mockInvoiceService.createInvoiceForOrder.mockResolvedValue({});
  });

  const orderId = "order-1";
  const adminId = "admin-1";
  const base = {
    id: orderId,
    orderNumber: "ORD-1",
    userId: "user-1",
    status: "PENDING",
    depositStatus: "RECEIPT_SUBMITTED",
    depositAmount: 2500,
    depositPercent: 0.25,
  };

  it("CONFIRM from RECEIPT_SUBMITTED releases fulfillment", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ depositStatus: "CONFIRMED", status: "CONFIRMED" }),
      })
    );
    expect(subOrdersService.createSubOrdersForOrder).toHaveBeenCalledWith(orderId);
  });

  it("leaves paymentStatus PENDING when only a partial deposit was taken", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositPercent: 0.25 });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ paymentStatus: "PAID" }) })
    );
  });

  it("marks the order PAID when the transfer covered the whole total", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositPercent: 1 });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paymentStatus: "PAID" }),
      })
    );
  });

  it("REJECT returns the order to PENDING with a reason and releases nothing", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "PENDING" });

    await service.settleDeposit(orderId, adminId, "REJECT", "الإيصال غير واضح");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          depositStatus: "PENDING",
          paymentReceiptUrl: null,
          paymentReceiptRejectedReason: "الإيصال غير واضح",
        }),
      })
    );
    expect(subOrdersService.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("REJECT requires a reason", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    await expect(service.settleDeposit(orderId, adminId, "REJECT")).rejects.toThrow(
      BadRequestException
    );
  });

  it("REJECT is refused when no receipt is awaiting review", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "PENDING" });
    await expect(
      service.settleDeposit(orderId, adminId, "REJECT", "سبب")
    ).rejects.toThrow(BadRequestException);
  });

});

describe("OrdersService.submitPaymentReceipt", () => {
  // The origin check compares against BACKEND_URL. Pin it off here so a
  // developer's .env (http://localhost:4422) cannot decide these tests; the
  // test that exercises the check sets its own value.
  const savedBackendUrl = process.env.BACKEND_URL;
  beforeEach(() => {
    delete process.env.BACKEND_URL;
  });
  afterAll(() => {
    if (savedBackendUrl === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = savedBackendUrl;
  });

  let service: OrdersService;

  const prisma: any = {
    order: { findUnique: jest.fn(), update: jest.fn() },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    notification: { createMany: jest.fn() },
  };
  const mockSubOrders = { createSubOrdersForOrder: jest.fn() };
  const mockNotifications = { create: jest.fn() };
  const mockActivityLogs = { logOrderStatusChanged: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: mockSubOrders },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    prisma.user.findMany.mockResolvedValue([]);
  });

  const orderId = "order-1";
  const userId = "user-1";
  const base = { id: orderId, userId, orderNumber: "ORD-1", depositStatus: "PENDING" };

  it("404s when the order belongs to another customer", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, userId: "someone-else" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "/api/v1/files/receipts/1-ab.png", "TRX-9")
    ).rejects.toThrow(NotFoundException);
  });

  it("rejects a receipt once the deposit is already CONFIRMED", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "/api/v1/files/receipts/1-ab.png", "TRX-9")
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a receipt when no money was ever required", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "NOT_REQUIRED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "/api/v1/files/receipts/1-ab.png", "TRX-9")
    ).rejects.toThrow(BadRequestException);
  });

  it("moves PENDING to RECEIPT_SUBMITTED and records the receipt", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });

    await service.submitPaymentReceipt(userId, orderId, "/api/v1/files/receipts/1-ab.png", "TRX-9");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: orderId, depositStatus: "PENDING", status: { notIn: ["CANCELLED", "DELIVERED"] } },
        data: expect.objectContaining({
          depositStatus: "RECEIPT_SUBMITTED",
          paymentReceiptUrl: "/api/v1/files/receipts/1-ab.png",
          paymentReceiptRef: "TRX-9",
          paymentReceiptRejectedReason: null,
        }),
      })
    );
  });

  it("returns a minimal acknowledgement, never the raw order row", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({
      ...base,
      depositStatus: "RECEIPT_SUBMITTED",
      paymentStatus: "PENDING",
      traderId: "trader-1",
      adminMargin: 20,
      internalSupplierPrice: 80,
      paymentReceiptUrl: "/api/v1/files/receipts/1-ab.png",
    });
    const res = await service.submitPaymentReceipt(
      userId, orderId, "/api/v1/files/receipts/1-ab.png", "TRX-9"
    );
    expect(Object.keys(res).sort()).toEqual(
      ["depositStatus", "id", "orderNumber", "paymentReceiptAt", "paymentReceiptRef", "paymentStatus"].sort()
    );
  });

  it("refuses a receipt URL outside the private receipts store", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    for (const url of ["https://evil.example/r.png", "/uploads/r.png"]) {
      await expect(
        service.submitPaymentReceipt(userId, orderId, url, "TRX-9")
      ).rejects.toThrow(BadRequestException);
    }
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it("refuses a receipt on a host other than BACKEND_URL", async () => {
    const prev = process.env.BACKEND_URL;
    process.env.BACKEND_URL = "https://api.montralift.com";
    try {
      prisma.order.findUnique.mockResolvedValue({ ...base });
      await expect(
        service.submitPaymentReceipt(
          userId, orderId, "https://evil.example/api/v1/files/receipts/1-ab.png"
        )
      ).rejects.toThrow(BadRequestException);
    } finally {
      if (prev === undefined) delete process.env.BACKEND_URL;
      else process.env.BACKEND_URL = prev;
    }
  });

  it("allows re-uploading over an already-submitted receipt", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "/api/v1/files/receipts/2-cd.png", "TRX-10")
    ).resolves.toBeDefined();
  });
});

/**
 * Guard: order creation is blocked when the customer's wallet balance is
 * negative (unpaid penalty/forfeit debt). Independent of the trustStatus check.
 */
describe("OrdersService.assertWalletNotInDebt", () => {
  function make(walletBalance: number | null) {
    const service = Object.create(OrdersService.prototype) as any;
    service.prisma = {
      customerWallet: {
        findUnique: jest.fn().mockResolvedValue(
          walletBalance === null ? null : { id: "w1", userId: "u1", balance: walletBalance }
        ),
      },
    };
    return service;
  }

  it("throws when the wallet balance is negative", async () => {
    const service = make(-250);
    await expect(service.assertWalletNotInDebt("u1")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("allows when balance is zero or positive", async () => {
    await expect(make(0).assertWalletNotInDebt("u1")).resolves.toBeUndefined();
    await expect(make(500).assertWalletNotInDebt("u1")).resolves.toBeUndefined();
  });

  it("allows when the customer has no wallet yet", async () => {
    await expect(make(null).assertWalletNotInDebt("u1")).resolves.toBeUndefined();
  });
});


/**
 * Regression tests for the manual trader assignment stock reservation lifecycle.
 * manuallyAssignTrader must use effective availability (stock - reservedStock),
 * run the unreserve-old / create-assignment / reserve-new sequence inside a
 * transaction, and never drive reservedStock negative.
 */
describe("OrdersService.manuallyAssignTrader", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    order: {
      findUnique: jest.fn(),
    },
    orderItem: {
      findFirst: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn(),
    },
    orderAssignment: {
      findFirst: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    supplierListing: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((fn: any) => fn(mockPrisma)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };

  const mockNotifications = {};
  const mockActivityLogs = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: ActivityLogsService, useValue: mockActivityLogs },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();

    mockPrisma.systemSetting.findUnique.mockResolvedValue({ value: "60" });
    mockPrisma.orderAssignment.create.mockResolvedValue({
      id: "assignment-1",
      orderId: "order-1",
      itemId: "item-1",
      supplierId: "trader-2",
      status: "PENDING",
    });
  });

  it("creates an assignment and reserves stock using effective availability", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: "order-1",
      stockReservedAtCheckout: false,
      orderItems: [{ id: "oi-1", itemId: "item-1", quantity: 4 }],
    });
    mockPrisma.traderProfile.findUnique.mockResolvedValue({
      id: "trader-2",
      user: { id: "u2", name: "Trader Two" },
      supplierListings: [
        {
          id: "listing-2",
          itemId: "item-1",
          supplierId: "trader-2",
          supplierScore: 80,
          stock: 10,
          reservedStock: 5,
        },
        {
          provide: WalletService,
          useValue: {
            applyEntryTx: jest
              .fn()
              .mockResolvedValue({ transactionId: 'wtx', balanceAfter: 0 }),
          },
        },
      ],
    });
    mockPrisma.orderAssignment.findFirst.mockResolvedValue(null);
    mockPrisma.orderItem.findFirst.mockResolvedValue({
      id: "oi-1",
      itemId: "item-1",
      quantity: 4,
    });
    mockPrisma.supplierListing.findUnique.mockResolvedValue({
      stock: 10,
      reservedStock: 5,
    });

    const result = await service.manuallyAssignTrader(
      "order-1",
      "item-1",
      "trader-2",
      "admin-1"
    );

    expect(result.assignment.supplierId).toBe("trader-2");
    expect(result.wasChanged).toBe(false);
    // Available = 10 - 5 = 5, required = 4 -> should succeed and reserve.
    expect(mockPrisma.supplierListing.update).toHaveBeenCalledWith({
      where: { id: "listing-2" },
      data: { reservedStock: { increment: 4 } },
    });
  });

  it("rejects assignment when effective availability is insufficient", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: "order-1",
      stockReservedAtCheckout: false,
      orderItems: [{ id: "oi-1", itemId: "item-1", quantity: 7 }],
    });
    mockPrisma.traderProfile.findUnique.mockResolvedValue({
      id: "trader-2",
      user: { id: "u2", name: "Trader Two" },
      supplierListings: [
        {
          id: "listing-2",
          itemId: "item-1",
          supplierId: "trader-2",
          supplierScore: 80,
          stock: 10,
          reservedStock: 5,
        },
      ],
    });
    mockPrisma.orderAssignment.findFirst.mockResolvedValue(null);
    mockPrisma.orderItem.findFirst.mockResolvedValue({
      id: "oi-1",
      itemId: "item-1",
      quantity: 7,
    });
    mockPrisma.supplierListing.findUnique.mockResolvedValue({
      stock: 10,
      reservedStock: 5,
    });

    await expect(
      service.manuallyAssignTrader("order-1", "item-1", "trader-2", "admin-1")
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrisma.orderAssignment.create).not.toHaveBeenCalled();
    expect(mockPrisma.supplierListing.update).not.toHaveBeenCalled();
  });

  it("replaces a PENDING assignment atomically (unreserve old, reserve new)", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: "order-1",
      stockReservedAtCheckout: false,
      orderItems: [{ id: "oi-1", itemId: "item-1", quantity: 3 }],
    });
    mockPrisma.traderProfile.findUnique.mockResolvedValue({
      id: "trader-2",
      user: { id: "u2", name: "Trader Two" },
      supplierListings: [
        {
          id: "listing-2",
          itemId: "item-1",
          supplierId: "trader-2",
          supplierScore: 80,
          stock: 10,
          reservedStock: 2,
        },
      ],
    });
    mockPrisma.orderAssignment.findFirst.mockResolvedValue({
      id: "assignment-old",
      supplierId: "trader-1",
      status: "PENDING",
      supplier: { user: { id: "u1", name: "Trader One" } },
    });
    mockPrisma.orderItem.findFirst.mockResolvedValue({
      id: "oi-1",
      itemId: "item-1",
      quantity: 3,
    });
    mockPrisma.supplierListing.findUnique.mockResolvedValue({
      stock: 10,
      reservedStock: 2,
    });
    mockPrisma.supplierListing.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.manuallyAssignTrader(
      "order-1",
      "item-1",
      "trader-2",
      "admin-1"
    );

    expect(result.wasChanged).toBe(true);
    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockPrisma.supplierListing.updateMany).toHaveBeenCalledWith({
      where: {
        itemId: "item-1",
        supplierId: "trader-1",
        reservedStock: { gte: 3 },
      },
      data: { reservedStock: { decrement: 3 } },
    });
    expect(mockPrisma.orderAssignment.update).toHaveBeenCalledWith({
      where: { id: "assignment-old" },
      data: { status: "REJECTED", respondedAt: expect.any(Date) },
    });
    expect(mockPrisma.supplierListing.update).toHaveBeenCalledWith({
      where: { id: "listing-2" },
      data: { reservedStock: { increment: 3 } },
    });
  });

  it("refuses to replace an ACCEPTED assignment", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: "order-1",
      stockReservedAtCheckout: false,
      orderItems: [{ id: "oi-1", itemId: "item-1", quantity: 2 }],
    });
    mockPrisma.traderProfile.findUnique.mockResolvedValue({
      id: "trader-2",
      user: { id: "u2", name: "Trader Two" },
      supplierListings: [
        {
          id: "listing-2",
          itemId: "item-1",
          supplierId: "trader-2",
          supplierScore: 80,
          stock: 10,
          reservedStock: 0,
        },
      ],
    });
    mockPrisma.orderAssignment.findFirst.mockResolvedValue({
      id: "assignment-old",
      supplierId: "trader-1",
      status: "ACCEPTED",
      supplier: { user: { id: "u1", name: "Trader One" } },
    });
    mockPrisma.orderItem.findFirst.mockResolvedValue({
      id: "oi-1",
      itemId: "item-1",
      quantity: 2,
    });

    await expect(
      service.manuallyAssignTrader("order-1", "item-1", "trader-2", "admin-1")
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrisma.orderAssignment.create).not.toHaveBeenCalled();
  });
});

/**
 * Regression tests for releaseCheckoutReservations.
 */
describe("OrdersService.releaseCheckoutReservations", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    order: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    orderItem: {
      findMany: jest.fn(),
    },
    supplierListing: {
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((fn: any) => fn(mockPrisma)),
    $queryRaw: jest.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
  });

  it("guards reservedStock decrement so it never goes negative", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      stockReservedAtCheckout: true,
    });
    mockPrisma.orderItem.findMany.mockResolvedValue([
      {
        itemId: "item-1",
        quantity: 5,
        reservedSupplierId: "trader-1",
      },
    ]);
    mockPrisma.supplierListing.updateMany.mockResolvedValue({ count: 0 });

    await service.releaseCheckoutReservations("order-1");

    // Even when no row matched (reservedStock < quantity), the guard prevents a negative value.
    expect(mockPrisma.supplierListing.updateMany).toHaveBeenCalledWith({
      where: {
        itemId: "item-1",
        supplierId: "trader-1",
        reservedStock: { gte: 5 },
      },
      data: { reservedStock: { decrement: 5 } },
    });
    expect(mockPrisma.order.update).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { stockReservedAtCheckout: false },
    });
  });

  it("is a no-op when the order has no checkout reservation", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      stockReservedAtCheckout: false,
    });

    await service.releaseCheckoutReservations("order-1");

    expect(mockPrisma.orderItem.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.supplierListing.updateMany).not.toHaveBeenCalled();
  });
});

/**
 * The admin payment queue must surface both orders still awaiting a bank
 * transfer AND orders where the customer has already submitted a receipt to
 * review — not just PENDING. Newest submission first so the admin works the
 * freshest receipts, falling back to order creation time for orders with no
 * receipt yet.
 */
describe("OrdersService.findPendingDeposit", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    order: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.order.findMany.mockResolvedValue([]);
  });

  it("includes both PENDING and RECEIPT_SUBMITTED orders, newest submission first", async () => {
    await service.findPendingDeposit();

    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          depositStatus: { in: ["PENDING", "RECEIPT_SUBMITTED"] },
          status: { notIn: ["CANCELLED", "DELIVERED"] },
        },
        orderBy: [{ paymentReceiptAt: "desc" }, { createdAt: "desc" }],
      })
    );
  });

  it("returns a bare order array with walletPaid / transferDue (finance verifies only the transfer)", async () => {
    const orders = [{ id: "order-1", depositAmount: 500, walletPaidAmount: 120 }];
    mockPrisma.order.findMany.mockResolvedValue(orders);

    const result = await service.findPendingDeposit();

    expect(result).toEqual([{ id: "order-1", depositAmount: 500, walletPaidAmount: 120, walletPaid: 120, transferDue: 380 }]);
  });
});

/**
 * findOne must surface where to send a bank transfer whenever money is still
 * owed on the order (PENDING or a receipt awaiting review), so the customer's
 * own order page can render the same transfer instructions they got at
 * checkout. Once the deposit is settled one way or another, no bank details
 * are fetched — nothing is owed, so the setting lookup would be wasted work.
 */
describe("OrdersService.findOne — companyAccount", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    order: { findUnique: jest.fn() },
    subOrder: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn() },
    systemSetting: { findUnique: jest.fn() },
  };

  const baseOrder = {
    id: "order-1",
    userId: "user-1",
    status: "PENDING",
    orderItems: [],
    subOrders: [],
  };

  const bankDetails = { bankName: "بنك مصر", accountName: "Montra", accountNumber: "12345" };
  // The customer screen gets the normalised record: every field present, plus
  // isConfigured so a half-filled account is never shown as payable.
  const expectedAccount = {
    ...bankDetails,
    iban: "",
    instapay: "",
    instapayLink: "",
    notes: "",
    isConfigured: true,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UploadedAssetService, useValue: { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => { if (!parseOwnReceiptUrl(url)) throw new BadRequestException('Receipt must be an image uploaded through /upload/receipt'); return { asset: { id: 'asset-1' }, url }; }), markAttached: jest.fn(), claimExclusive: jest.fn() } },
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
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

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.subOrder.count.mockResolvedValue(0);
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      key: "platform_bank_details",
      value: JSON.stringify(bankDetails),
    });
  });

  it("attaches companyAccount when the deposit is still PENDING", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      depositStatus: "PENDING",
    });

    const result = await service.findOne("order-1", "user-1", "CUSTOMER");

    expect(result.companyAccount).toEqual(expectedAccount);
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledWith({
      where: { key: "platform_bank_details" },
    });
  });

  it("attaches companyAccount when a receipt is submitted and awaiting review", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      depositStatus: "RECEIPT_SUBMITTED",
    });

    const result = await service.findOne("order-1", "user-1", "CUSTOMER");

    expect(result.companyAccount).toEqual(expectedAccount);
  });

  it("does not fetch companyAccount once the deposit is settled", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      depositStatus: "CONFIRMED",
    });

    const result = await service.findOne("order-1", "user-1", "CUSTOMER");

    expect(result.companyAccount).toBeNull();
    expect(mockPrisma.systemSetting.findUnique).not.toHaveBeenCalled();
  });

  it("still preserves every existing field on the order", async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      ...baseOrder,
      depositStatus: "NOT_REQUIRED",
      orderNumber: "ORD-1",
    });

    const result = await service.findOne("order-1", "user-1", "CUSTOMER");

    expect(result.orderNumber).toBe("ORD-1");
    expect(result.status).toBe("PENDING");
  });
});
