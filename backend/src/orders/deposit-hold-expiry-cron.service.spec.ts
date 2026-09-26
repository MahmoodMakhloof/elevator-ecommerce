import { DepositHoldExpiryCronService } from "./deposit-hold-expiry-cron.service";

/**
 * Checkout reserves a supplier's stock before the money is in. For a
 * deposit-held order that reservation was released only by an explicit
 * cancellation, and nothing ever cancelled one — so a customer who simply
 * never transferred the money parked a supplier's inventory forever, invisible
 * to everyone. Given that this feature exists precisely to defend against fake
 * orders, that was the wrong failure mode.
 */
describe("DepositHoldExpiryCronService", () => {
  let service: DepositHoldExpiryCronService;
  let prisma: any;
  let orders: any;
  let notifications: any;

  const staleOrder = {
    id: "order-1",
    orderNumber: "ORD-1",
    userId: "customer-1",
    depositAmount: 5000,
  };

  beforeEach(() => {
    prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([staleOrder]),
      },
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      notification: { createMany: jest.fn() },
    };
    orders = { updateStatus: jest.fn().mockResolvedValue({}) };
    notifications = { create: jest.fn() };

    service = new DepositHoldExpiryCronService(
      prisma,
      orders,
      notifications,
      // CronLockService stand-in: run the body directly.
      { withLock: (_n: string, _t: number, fn: any) => fn() } as any,
    );
  });

  it("cancels a hold that has run out of time, releasing the reservation", async () => {
    const result = await service.expireStaleDepositHolds();

    expect(orders.updateStatus).toHaveBeenCalledWith(
      "order-1",
      "CANCELLED",
      expect.any(String),
      "ADMIN",
    );
    expect(result).toEqual(expect.objectContaining({ expired: 1 }));
  });

  it("only considers orders still awaiting the transfer", async () => {
    await service.expireStaleDepositHolds();

    const where = prisma.order.findMany.mock.calls[0][0].where;
    expect(where.status).toBe("PENDING");
    // RECEIPT_SUBMITTED is excluded on purpose: the customer has paid and is
    // waiting on an admin, so cancelling would punish them for our queue.
    expect(where.depositStatus).toBe("PENDING");
    expect(where.createdAt.lt).toBeInstanceOf(Date);
  });

  it("tells the customer why their order went away", async () => {
    await service.expireStaleDepositHolds();

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "customer-1",
        title: "تم إلغاء طلبك لعدم وصول التحويل",
        message: expect.not.stringContaining("العربون"),
      }),
    );
  });

  it("does nothing at all when the hold window is disabled (0)", async () => {
    prisma.systemSetting.findUnique.mockResolvedValue({
      key: "order_deposit_hold_hours",
      value: "0",
    });

    const result = await service.expireStaleDepositHolds();

    expect(prisma.order.findMany).not.toHaveBeenCalled();
    expect(orders.updateStatus).not.toHaveBeenCalled();
    expect(result).toEqual(expect.objectContaining({ expired: 0 }));
  });

  it("keeps going when one order fails to cancel", async () => {
    prisma.order.findMany.mockResolvedValue([
      staleOrder,
      { ...staleOrder, id: "order-2", orderNumber: "ORD-2" },
    ]);
    orders.updateStatus
      .mockRejectedValueOnce(new Error("row locked"))
      .mockResolvedValueOnce({});

    const result = await service.expireStaleDepositHolds();

    expect(result).toEqual(expect.objectContaining({ expired: 1, failed: 1 }));
  });
});
