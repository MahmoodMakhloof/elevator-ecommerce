import { SubOrdersService } from "../sub-orders.service";

/**
 * Case-7 transparency: the client sees an estimated shipping cost at checkout
 * (before any supplier is assigned). We compute it with ShippingCostService's
 * no-source average-distance fallback and store it on each sub-order at
 * creation, so the assignment flow can later detect big deviations between what
 * the client saw and the real, supplier-specific cost.
 *
 * These specs isolate the relevant methods directly on the prototype (the full
 * module wiring lives in assignment-flow.spec.ts) so the private grouping and
 * assignment helpers can be stubbed.
 */
describe("createSubOrdersForOrder — estimated shipping", () => {
  const baseOrder = {
    id: "order-1",
    destinationSectionId: "sec-dest",
    orderItems: [
      { id: "oi-1", itemId: "item-1", quantity: 2, price: 100, subtotal: 200, item: {} },
    ],
  };

  function buildService(overrides: { destinationSectionId?: string | null } = {}) {
    const order = { ...baseOrder, ...overrides };
    const prisma: any = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      subOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: "so-1" }),
      },
      supplierListing: {
        findFirst: jest.fn().mockResolvedValue({ supplierPrice: 80 }),
      },
    };
    const shippingCostService: any = {
      calculateShippingCost: jest.fn().mockResolvedValue({ cost: 137.5, breakdown: {} }),
      calculateSubOrderShippingCost: jest.fn(),
    };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.shippingCostService = shippingCostService;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    // grouping helper returns a single-supplier grouping over all items
    service.createOptimalSubOrdersGrouping = jest
      .fn()
      .mockResolvedValue([{ traderId: "trader-1", orderItemIds: ["oi-1"], itemCount: 1 }]);
    // assignment is exercised elsewhere; neutralize the tail of the method
    service.assignSubOrderToTrader = jest.fn().mockResolvedValue(undefined);
    return { service, prisma, shippingCostService };
  }

  it("stores the no-source estimate on the created sub-order", async () => {
    const { service, prisma, shippingCostService } = buildService();
    await service.createSubOrdersForOrder("order-1");
    expect(shippingCostService.calculateShippingCost).toHaveBeenCalledWith({
      items: [{ itemId: "item-1", quantity: 2 }],
      destinationSectionId: "sec-dest",
    });
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 137.5 }),
      })
    );
  });

  it("stores 0 and continues when the order has no destination section", async () => {
    const { service, prisma, shippingCostService } = buildService({ destinationSectionId: null });
    await service.createSubOrdersForOrder("order-1");
    expect(shippingCostService.calculateShippingCost).not.toHaveBeenCalled();
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 0 }),
      })
    );
  });

  it("stores 0 and continues when estimation throws", async () => {
    const { service, prisma, shippingCostService } = buildService();
    shippingCostService.calculateShippingCost.mockRejectedValue(new Error("boom"));
    await service.createSubOrdersForOrder("order-1");
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 0 }),
      })
    );
  });
});

describe("assignSubOrderToTrader — shipping deviation alert", () => {
  function buildService() {
    const prisma: any = {
      // no systemSetting row → getNumericSetting falls back to default 0.25
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const notificationsService: any = { create: jest.fn().mockResolvedValue({}) };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.notificationsService = notificationsService;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { service, notificationsService };
  }

  const subOrder = (estimatedShippingCost: number) => ({
    id: "so-1",
    estimatedShippingCost,
    order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1" },
  });

  it("notifies the customer when final cost deviates more than the threshold", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(subOrder(100), 140); // +40% > 25%
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        type: "SYSTEM_ALERT",
        metadata: expect.objectContaining({ estimated: 100, final: 140 }),
      })
    );
    const message = notificationsService.create.mock.calls[0][0].message;
    expect(message).toContain("140");
    expect(message).toContain("100");
  });

  it("stays silent within the threshold", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(subOrder(100), 110); // +10% < 25%
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it("stays silent when there is no stored estimate", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(subOrder(0), 140);
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it("never throws when notification creation fails", async () => {
    const { service, notificationsService } = buildService();
    notificationsService.create.mockRejectedValue(new Error("notif down"));
    await expect(
      service.notifyShippingDeviation(subOrder(100), 140)
    ).resolves.toBeUndefined();
  });
});

describe("reportDeliveryFailure — shipping compensation on customer-fault cancel", () => {
  function buildService(reason: string) {
    const subOrder = {
      id: "so-1",
      traderId: "trader-1",
      orderId: "order-1",
      status: "SHIPPED",
      reScheduledAt: new Date(), // second failure → cancel branch
      shippingCost: 120,
      order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1", user: {} },
      trader: { user: {} },
    };
    const prisma: any = {
      subOrder: {
        findUnique: jest.fn().mockResolvedValue(subOrder),
        update: jest.fn().mockResolvedValue({ ...subOrder, status: "CANCELLED" }),
      },
    };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    service.activityLogsService = { logSubOrderStatusChanged: jest.fn() };
    service.notificationsService = { notifySubOrderStatusChanged: jest.fn() };
    service.updateOrderStatusBasedOnSubOrders = jest.fn();
    service.commissionService = {
      creditShippingCompensation: jest.fn().mockResolvedValue({ credited: 120 }),
    };
    return { service };
  }

  it("credits compensation for CLIENT_REFUSED", async () => {
    const { service } = buildService("CLIENT_REFUSED");
    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");
    expect(service.commissionService.creditShippingCompensation).toHaveBeenCalledWith({
      subOrderId: "so-1",
      traderId: "trader-1",
      orderId: "order-1",
      shippingCost: 120,
      reason: "CLIENT_REFUSED",
    });
  });

  it.each(["CLIENT_NOT_AVAILABLE", "PAYMENT_NOT_READY"])("credits for %s", async (reason) => {
    const { service } = buildService(reason);
    await service.reportDeliveryFailure("so-1", "trader-1", reason);
    expect(service.commissionService.creditShippingCompensation).toHaveBeenCalled();
  });

  it("does NOT credit for OTHER (not customer fault)", async () => {
    const { service } = buildService("OTHER");
    await service.reportDeliveryFailure("so-1", "trader-1", "OTHER");
    expect(service.commissionService.creditShippingCompensation).not.toHaveBeenCalled();
  });

  it("cancellation still succeeds when compensation throws", async () => {
    const { service } = buildService("CLIENT_REFUSED");
    service.commissionService.creditShippingCompensation.mockRejectedValue(new Error("db down"));
    const result = await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");
    expect(result.status).toBe("CANCELLED");
  });
});
