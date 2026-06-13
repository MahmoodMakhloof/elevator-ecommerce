import { SubOrdersService } from "../sub-orders.service";

/**
 * Fake-order protection (BREAK-THE-SYSTEM case 3): delivery failures caused by
 * the CUSTOMER must hit the customer's failedDeliveries counter (auto-blocking
 * at the policy threshold) and must NOT damage the supplier's reliability
 * score. Only unattributed failures (OTHER) keep penalizing the trader;
 * SITE_NOT_READY is neutral.
 */
describe("SubOrdersService.reportDeliveryFailure attribution", () => {
  const prismaMock: any = {
    subOrder: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    user: {
      update: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn().mockResolvedValue(null), // defaults apply (threshold 3)
      findMany: jest.fn().mockResolvedValue([]),
    },
    order: {
      update: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const notificationsServiceMock: any = {
    create: jest.fn(),
    notifySubOrderStatusChanged: jest.fn(),
  };
  const activityLogsServiceMock: any = {
    logSubOrderStatusChanged: jest.fn(),
  };

  const makeService = () =>
    new SubOrdersService(
      prismaMock as any,
      notificationsServiceMock,
      activityLogsServiceMock,
      {} as any, // commission
      {} as any, // shipping
      {} as any, // sections
      {} as any // invoice
    );

  const shippedSubOrder = (overrides: Record<string, any> = {}) => ({
    id: "so-1",
    orderId: "order-1",
    traderId: "trader-1",
    status: "SHIPPED",
    reScheduledAt: null,
    order: { id: "order-1", userId: "customer-1", orderNumber: "ORD-1" },
    trader: { id: "trader-1", user: { id: "trader-user-1" } },
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.systemSetting.findUnique.mockResolvedValue(null);
    prismaMock.subOrder.update.mockResolvedValue({ id: "so-1" });
    prismaMock.user.update.mockResolvedValue({
      failedDeliveries: 1,
      orderingBlockedAt: null,
    });
    // applyReliabilityEvent reads + updates the trader profile
    prismaMock.traderProfile.findUnique.mockResolvedValue({
      id: "trader-1",
      reliabilityScore: 80,
    });
    prismaMock.traderProfile.update.mockResolvedValue({});
  });

  it("CLIENT_REFUSED: increments the customer counter and does NOT touch trader reliability", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(shippedSubOrder());
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");

    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "customer-1" },
        data: { failedDeliveries: { increment: 1 } },
        select: expect.anything(),
      })
    );
    // no reliability penalty path
    expect(prismaMock.traderProfile.update).not.toHaveBeenCalled();
  });

  it("OTHER: penalizes the trader and does NOT touch the customer", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(shippedSubOrder());
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "OTHER", "courier broke down");

    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.traderProfile.update).toHaveBeenCalled(); // −8 path ran
  });

  it("SITE_NOT_READY: neutral — neither customer counter nor trader penalty", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(shippedSubOrder());
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "SITE_NOT_READY");

    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.traderProfile.update).not.toHaveBeenCalled();
  });

  it("auto-blocks the customer when the counter reaches the threshold (default 3)", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(shippedSubOrder());
    prismaMock.user.update
      .mockResolvedValueOnce({ failedDeliveries: 3, orderingBlockedAt: null }) // increment result
      .mockResolvedValueOnce({}); // block write
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_NOT_AVAILABLE");

    expect(prismaMock.user.update).toHaveBeenCalledTimes(2);
    expect(prismaMock.user.update.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        where: { id: "customer-1" },
        data: expect.objectContaining({ orderingBlockedAt: expect.any(Date) }),
      })
    );
    // customer + admin notifications about the block
    expect(notificationsServiceMock.create).toHaveBeenCalled();
  });

  it("does not re-block an already-blocked customer", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(shippedSubOrder());
    prismaMock.user.update.mockResolvedValueOnce({
      failedDeliveries: 5,
      orderingBlockedAt: new Date("2026-01-01"),
    });
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");

    expect(prismaMock.user.update).toHaveBeenCalledTimes(1); // increment only
  });

  it("reschedule-then-fail branch (cancellation) also attributes customer-caused failures", async () => {
    prismaMock.subOrder.findUnique.mockResolvedValue(
      shippedSubOrder({ reScheduledAt: new Date() })
    );
    prismaMock.subOrder.update.mockResolvedValue({
      id: "so-1",
      order: { userId: "customer-1", orderNumber: "ORD-1" },
      trader: { user: {} },
    });
    prismaMock.order.findUnique.mockResolvedValue({
      id: "order-1",
      subOrders: [],
    });
    const service = makeService();

    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");

    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "customer-1" },
        data: { failedDeliveries: { increment: 1 } },
        select: expect.anything(),
      })
    );
    expect(prismaMock.traderProfile.update).not.toHaveBeenCalled();
  });
});
