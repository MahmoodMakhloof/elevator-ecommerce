import { SubOrdersService } from "./sub-orders.service";
import { toDecimal } from "../common/money.util";

/**
 * Assignment re-pricing.
 *
 * An order is quoted at checkout with a class-based shipping estimate; each
 * sub-order is then re-priced from the supplier's real pickup section. Until
 * this fix the parent order kept the estimate, so the customer's page and the
 * amount the supplier was told to collect disagreed (12,715 vs 12,700) until
 * the supplier happened to pick a shipment size.
 *
 * Rules exercised here:
 *  - the parent is re-priced inside the assignment transaction, from the same
 *    per-sub-order shipping the suppliers are charged against;
 *  - the parent row is locked first;
 *  - nothing is re-priced while the order is still being split one sub-order
 *    at a time (the sum would be a partial and the total would bounce);
 *  - the customer is notified only when the total really moved (≥ 1 EGP).
 */
describe("Order re-pricing at assignment", () => {
  const parent = {
    id: "order",
    userId: "customer",
    orderNumber: "ORD-1",
    total: toDecimal(12715),
    shippingCost: toDecimal(115),
    destinationSectionId: "cairo",
  };

  let prisma: any;
  let notifications: any;
  let shipping: any;
  let service: SubOrdersService;

  /** 1 line, 1 live sub-order covering it: fully covered. */
  const covered = (lines = 1, subOrderLines = 1) => {
    prisma.orderItem.count.mockResolvedValue(lines);
    prisma.subOrderItem.count.mockResolvedValue(subOrderLines);
  };

  beforeEach(() => {
    prisma = {
      subOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: "sub",
          orderId: "order",
          status: "CONFIRMED",
          traderId: null,
          total: 1000,
          order: parent,
          subOrderItems: [{ orderItem: { itemId: "item", quantity: 2 } }],
        }),
        update: jest.fn().mockResolvedValue({ id: "sub" }),
        // Live sub-orders after the assignment write: real shipping = 100.
        findMany: jest.fn().mockResolvedValue([{ shippingCost: toDecimal(100) }]),
      },
      subOrderAssignment: { create: jest.fn() },
      traderProfile: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "trader", isActive: true, isVerified: true, pickupSectionId: "giza", sections: [] }),
      },
      supplierListing: {
        findFirst: jest.fn().mockResolvedValue({ id: "listing", stock: 10, supplierScore: 90, supplierPrice: 300 }),
        findMany: jest.fn().mockResolvedValue([{ supplierScore: 90 }]),
      },
      orderItem: { count: jest.fn().mockResolvedValue(1) },
      subOrderItem: { count: jest.fn().mockResolvedValue(1) },
      order: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(parent),
        findUnique: jest.fn().mockResolvedValue({
          paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED",
          depositAmount: 3179, paymentStatus: "PENDING", total: toDecimal(12700),
        }),
        update: jest.fn(),
      },
      invoice: {
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: any) => fn(prisma));
    notifications = {
      notifySubOrderAssigned: jest.fn(),
      notifySubOrderAccepted: jest.fn(),
      notifyOrderTotalAdjusted: jest.fn(),
    };
    shipping = { calculateSubOrderShippingCost: jest.fn().mockResolvedValue(100) };
    service = new SubOrdersService(
      prisma,
      notifications as any,
      { logSubOrderAccepted: jest.fn() } as any,
      {} as any,
      shipping,
      {} as any,
      {} as any,
      {} as any,
    );
    jest.spyOn(service as any, "decrementSubOrderStock").mockResolvedValue(undefined);
    jest.spyOn(service as any, "updateOrderStatusBasedOnSubOrders").mockResolvedValue(undefined);
  });

  it("rebuilds the customer total from the supplier's real shipping, in the same transaction", async () => {
    covered();

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    // 12,715 − 115 estimate + 100 real = 12,700 — the number the supplier collects.
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: "order" },
      data: { shippingCost: 100, total: 12700 },
    });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("locks the parent order before re-pricing it", async () => {
    covered();

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    expect(prisma.$queryRaw).toHaveBeenCalled();
    const sql = prisma.$queryRaw.mock.calls[0][0].join("?");
    expect(sql).toContain("FOR UPDATE");
  });

  it("keeps the issued invoice in step with the new total", async () => {
    covered();

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    expect(prisma.invoice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: "order", status: "ISSUED" },
        data: expect.objectContaining({ total: 12700 }),
      }),
    );
  });

  it("leaves the estimate alone while the order is still being split", async () => {
    // Two lines, only one of them in a sub-order so far.
    covered(2, 1);

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    expect(prisma.order.update).not.toHaveBeenCalled();
    expect(notifications.notifyOrderTotalAdjusted).not.toHaveBeenCalled();
  });

  it("tells the customer once when the total really moved", async () => {
    covered();

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    expect(notifications.notifyOrderTotalAdjusted).toHaveBeenCalledTimes(1);
    expect(notifications.notifyOrderTotalAdjusted).toHaveBeenCalledWith(
      "order",
      "ORD-1",
      "customer",
      12715,
      12700,
      9521, // 12,700 − the 3,179 deposit already confirmed
    );
  });

  it("stays quiet when re-pricing lands under a pound of the quoted total", async () => {
    covered();
    // Real shipping 114.40 vs the 115 estimate: 60 piastres is not news.
    prisma.subOrder.findMany.mockResolvedValue([{ shippingCost: toDecimal(114.4) }]);

    await service.assignSubOrderToTrader("sub", "trader", "automatic");

    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: "order" },
      data: { shippingCost: 114.4, total: 12714.4 },
    });
    expect(notifications.notifyOrderTotalAdjusted).not.toHaveBeenCalled();
  });
});
