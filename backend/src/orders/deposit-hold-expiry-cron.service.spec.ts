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

    // The expiry query (the reminder query before it looks at the next 24 h only).
    const where = prisma.order.findMany.mock.calls.find((c: any[]) => c[0].where.createdAt.lt)[0].where;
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
        title: "أُلغي طلبك لعدم وصول التحويل",
        message: expect.not.stringContaining("العربون"),
      }),
    );
  });

  it("explains in Modern Standard Arabic what to do if the money was already sent", async () => {
    await service.expireStaleDepositHolds();

    const expiry = notifications.create.mock.calls.find((c: any[]) => c[0].metadata?.reason === "DEPOSIT_HOLD_EXPIRED")[0];
    expect(expiry.message).toContain("إذا حوّلت المبلغ، ارفع الإيصال من صفحة الطلب أو تواصل مع الدعم");
    expect(expiry.message).not.toContain("لغينا");
    // The push renders in the customer's language.
    expect(expiry.metadata.i18n.body).toBe("order.expired.body");
  });

  describe("payment reminders", () => {
    const H = 3_600_000;
    const now = new Date("2026-12-07T12:00:00Z");
    const row = (hoursAgo: number, extra: object = {}) => ({
      id: "order-9",
      orderNumber: "ORD-9",
      userId: "customer-9",
      status: "PENDING",
      depositStatus: "PENDING",
      depositAmount: 1500,
      walletPaidAmount: 500,
      createdAt: new Date(now.getTime() - hoursAgo * H),
      paymentReminder24At: null,
      paymentReminder3At: null,
      ...extra,
    });

    beforeEach(() => {
      prisma.order.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    });

    it("sends the 24 h reminder with the transfer still due and a WhatsApp fallback", async () => {
      prisma.order.findMany.mockResolvedValue([row(50)]);

      const sent = await service.sendPaymentReminders(72, now);

      expect(sent).toBe(1);
      expect(prisma.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { paymentReminder24At: now } }),
      );
      const n = notifications.create.mock.calls[0][0];
      expect(n.title).toBe("تذكير: أكمل دفع طلبك");
      expect(n.message).toContain("ORD-9");
      expect(n.message).toContain("1,000");
      expect(n.metadata.paymentDueAt).toBe(new Date(now.getTime() + 22 * H).toISOString());
      expect(n.metadata.whatsappFallback.template).toBe("montra_payment_due");
      expect(n.metadata.whatsappFallback.params).toEqual(["ORD-9", expect.stringContaining("1,000"), "22"]);
    });

    it("sends the 3 h reminder once the deadline is close", async () => {
      prisma.order.findMany.mockResolvedValue([row(70, { paymentReminder24At: new Date(now.getTime() - 20 * H) })]);

      await service.sendPaymentReminders(72, now);

      expect(prisma.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ paymentReminder3At: null }) }),
      );
      expect(notifications.create.mock.calls[0][0].metadata.stage).toBe(3);
    });

    it("never sends a stage another instance already claimed", async () => {
      prisma.order.findMany.mockResolvedValue([row(50)]);
      prisma.order.updateMany.mockResolvedValue({ count: 0 });

      expect(await service.sendPaymentReminders(72, now)).toBe(0);
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it("does nothing with the hold window disabled", async () => {
      expect(await service.sendPaymentReminders(0, now)).toBe(0);
      expect(prisma.order.findMany).not.toHaveBeenCalled();
    });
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
