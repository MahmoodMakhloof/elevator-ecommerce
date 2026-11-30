import { OrdersService } from "./orders.service";
import { PaymentMethod, DepositStatus } from "@prisma/client";

/**
 * Regression tests for stock reservation at checkout documented in
 * audit report 06-stock-inventory-listings.md.
 *
 * These tests verify that create():
 *   - checks available stock (physical stock minus reservations)
 *   - reserves stock by incrementing reservedStock inside the order transaction
 *   - stores the reserved supplier on each order item
 *   - blocks a concurrent order once available stock is exhausted
 */

describe("OrdersService.create stock reservation fixes", () => {
  let service: OrdersService;
  let prisma: any;
  let pricingEngine: any;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      item: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: "item-1", name: "Guide Shoe", nameAr: "حذاء دليل" },
          ]),
      },
      order: {
        create: jest.fn().mockResolvedValue({
          id: "order-1",
          orderNumber: "ORD-1",
          total: 1000,
          orderItems: [{ itemId: "item-1", quantity: 5 }],
        }),
      },
      customerWallet: {
        findUnique: jest.fn().mockResolvedValue({ id: "w1", userId: "user-1", balance: 0 }),
      },
      supplierListing: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      section: {
        findUnique: jest.fn().mockResolvedValue({ ordersEnabled: true, country: { code: "EG" } }),
      },
      // Store country gate (geo/store-countries.ts): Egypt ships.
      country: { findUnique: jest.fn().mockResolvedValue({ code: "EG", storeEnabled: true }) },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const notificationsService = { create: jest.fn(), notifyOrderCreated: jest.fn() } as any;
    const activityLogsService = { logOrderCreated: jest.fn() } as any;
    pricingEngine = {
      getItemPrice: jest.fn().mockResolvedValue({
        finalPrice: 200,
        adminMargin: 50,
        stockAvailability: { totalStock: 10 },
      }),
    } as any;
    const supplierAssign = { assignSupplierForItem: jest.fn() } as any;
    const subOrdersService = { createSubOrdersForOrder: jest.fn() } as any;
    const sectionsService = { findAll: jest.fn().mockResolvedValue([]) } as any;
    const invoiceService = { createInvoiceForOrder: jest.fn() } as any;
    const loyaltyService = {
      computeOrderDiscount: jest.fn().mockResolvedValue({ tier: null, discount: 0 }),
      assertMonthlyCapInTx: jest.fn().mockResolvedValue(undefined),
    } as any;
    const walletService = {
      applyEntryTx: jest
        .fn()
        .mockResolvedValue({ transactionId: "wtx", balanceAfter: 0 }),
    } as any;

    service = new OrdersService(
      prisma,
      notificationsService,
      activityLogsService,
      pricingEngine,
      supplierAssign,
      subOrdersService,
      sectionsService,
      invoiceService,
      loyaltyService,
      walletService,
      {} as any
    );

    // Default happy-path mocks
    prisma.user.findUnique.mockResolvedValue({ id: "user-1", name: "Customer", trustStatus: "TRUSTED" });
    prisma.supplierListing.findUnique.mockResolvedValue({ stock: 10, reservedStock: 0 });

    // Mock the private planSuppliersForOrder by overriding the method directly.
    (service as any).planSuppliersForOrder = jest.fn().mockResolvedValue(
      new Map([["item-1", { supplierId: "sup-1", internalSupplierPrice: 150 }]])
    );
    (service as any).resolvePaymentHold = jest.fn().mockResolvedValue({
      depositStatus: DepositStatus.NOT_REQUIRED,
      depositPercent: 0,
      depositAmount: 0,
    });
  });

  /**
   * Two shoppers checking out carts that share products in opposite order used
   * to grab the same row locks in opposite order, which is a textbook InnoDB
   * deadlock: MySQL kills one transaction, and because the retry loop only
   * recognised an orderNumber collision the loser surfaced a raw 500 instead of
   * simply trying again.
   */
  describe("lock ordering", () => {
    const multiItemPlan = new Map([
      ["item-a", { supplierId: "sup-1", internalSupplierPrice: 150 }],
      ["item-b", { supplierId: "sup-1", internalSupplierPrice: 150 }],
      ["item-c", { supplierId: "sup-1", internalSupplierPrice: 150 }],
    ]);

    const lockedItemsFor = async (cartOrder: string[]) => {
      (service as any).planSuppliersForOrder = jest
        .fn()
        .mockResolvedValue(multiItemPlan);
      prisma.item.findMany.mockResolvedValue(
        cartOrder.map((id) => ({ id, name: id, nameAr: id })),
      );
      prisma.$queryRaw.mockClear();

      await service.create("user-1", {
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankTransferAmount: "FULL",
        items: cartOrder.map((itemId) => ({ itemId, quantity: 1 })),
        destinationSectionId: "section-1",
      } as any);

      // $queryRaw is a tagged template: values land in the second argument on.
      return prisma.$queryRaw.mock.calls.map((call: any[]) => call[1]);
    };

    it("takes row locks in a deterministic order, whatever order the cart is in", async () => {
      const forward = await lockedItemsFor(["item-a", "item-b", "item-c"]);
      const reversed = await lockedItemsFor(["item-c", "item-b", "item-a"]);

      expect(forward).toEqual(["item-a", "item-b", "item-c"]);
      expect(reversed).toEqual(forward);
    });
  });

  it("CRITICAL: order creation checks available stock (stock - reservedStock)", async () => {
    prisma.supplierListing.findUnique.mockResolvedValue({ stock: 8, reservedStock: 3 });

    const error = await service
      .create("user-1", {
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankTransferAmount: "FULL",
        items: [{ itemId: "item-1", quantity: 6 }],
        destinationSectionId: "section-1",
      } as any)
      .catch((e) => e);

    // Arabic, names the product, and carries the machine-readable shortfall the
    // cart uses to highlight the offending line.
    expect(error.getResponse()).toMatchObject({
      code: "INSUFFICIENT_STOCK",
      unavailableItems: [
        { itemId: "item-1", name: "حذاء دليل", available: 5, requested: 6 },
      ],
    });
    expect(error.getResponse().message).toContain("حذاء دليل");
    expect(error.getResponse().message).not.toMatch(/[a-zA-Z]{3,}/);

    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("rejects in Arabic before pricing the cart when the item is fully out of stock", async () => {
    pricingEngine.getItemPrice.mockResolvedValue({
      finalPrice: 200,
      adminMargin: 50,
      stockAvailability: { totalStock: 0 },
    });

    const error = await service
      .create("user-1", {
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankTransferAmount: "FULL",
        items: [{ itemId: "item-1", quantity: 1 }],
      } as any)
      .catch((e) => e);

    expect(error.getResponse()).toMatchObject({
      code: "INSUFFICIENT_STOCK",
      unavailableItems: [
        { itemId: "item-1", name: "حذاء دليل", available: 0, requested: 1 },
      ],
    });
    expect(error.getResponse().message).toContain("غير متوفر في المخزون");
    // Failed at the pre-check: no transaction, no reservation attempt.
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.order.create).not.toHaveBeenCalled();
  });

  it("CRITICAL: order creation reserves stock by incrementing reservedStock", async () => {
    await service.create("user-1", {
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      bankTransferAmount: "FULL",
      items: [{ itemId: "item-1", quantity: 5 }],
      destinationSectionId: "section-1",
    } as any);

    expect(prisma.supplierListing.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { itemId_supplierId: { itemId: "item-1", supplierId: "sup-1" } },
      })
    );
    expect(prisma.supplierListing.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { itemId_supplierId: { itemId: "item-1", supplierId: "sup-1" } },
        data: { reservedStock: { increment: 5 } },
      })
    );
    expect(prisma.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stockReservedAtCheckout: true,
          orderItems: {
            create: expect.arrayContaining([
              expect.objectContaining({ reservedSupplierId: "sup-1" }),
            ]),
          },
        }),
      })
    );
  });

  it("CRITICAL: a concurrent checkout is blocked once available stock is reserved", async () => {
    // Stateful mock: each checkout sees the reservations accumulated by previous ones.
    const listings = new Map<string, { stock: number; reservedStock: number }>();
    listings.set("item-1:sup-1", { stock: 10, reservedStock: 0 });

    prisma.supplierListing.findUnique.mockImplementation(({ where }: any) => {
      return listings.get(`${where.itemId_supplierId.itemId}:${where.itemId_supplierId.supplierId}`);
    });
    prisma.supplierListing.update.mockImplementation(({ where, data }: any) => {
      const key = `${where.itemId_supplierId.itemId}:${where.itemId_supplierId.supplierId}`;
      const listing = listings.get(key)!;
      listing.reservedStock += data.reservedStock.increment;
      return Promise.resolve(listing);
    });

    const dto = {
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      bankTransferAmount: "FULL",
      items: [{ itemId: "item-1", quantity: 6 }],
      destinationSectionId: "section-1",
    } as any;

    await service.create("user-1", dto);

    // Second order for 6 units should see only 4 available (10 - 6) and fail.
    const error = await service.create("user-2", dto).catch((e) => e);
    expect(error.getResponse()).toMatchObject({
      code: "INSUFFICIENT_STOCK",
      unavailableItems: [
        { itemId: "item-1", name: "حذاء دليل", available: 4, requested: 6 },
      ],
    });
    // Lost the race rather than shopped a stale cart — the copy says so.
    expect(error.getResponse().message).toContain("لطلب آخر");

    expect(prisma.order.create).toHaveBeenCalledTimes(1);
  });
});
