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
