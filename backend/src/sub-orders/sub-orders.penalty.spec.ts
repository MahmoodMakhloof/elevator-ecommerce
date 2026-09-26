import { SubOrdersService } from "./sub-orders.service";

describe("SubOrdersService — failed-delivery wallet penalty", () => {
  it("applies a DEBIT of the configured penalty amount on customer-fault failure", async () => {
    const walletService = { applyEntry: jest.fn().mockResolvedValue({ balanceAfter: -500 }) };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue({ key: "wallet_penalty_failed_delivery_egp", value: "500" }) },
    };
    await service.applyFailedDeliveryPenalty("u1", "so1");
    expect(walletService.applyEntry).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", type: "DEBIT", reason: "PENALTY_FAILED_DELIVERY", amount: 500, reference: "so1", createdById: "SYSTEM" }),
    );
  });

  it("does nothing when the penalty setting is 0", async () => {
    const walletService = { applyEntry: jest.fn() };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = { systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: "0" }) } };
    await service.applyFailedDeliveryPenalty("u1", "so1");
    expect(walletService.applyEntry).not.toHaveBeenCalled();
  });
});

/**
 * A supplier's customer-fault delivery-failure report used to debit the
 * customer's wallet and feed the trust auto-block on the supplier's word
 * alone. It is now held as PENDING_REVIEW until an admin confirms it.
 */
describe("SubOrdersService — customer-fault penalty needs admin review", () => {
  const makeService = (failure: any = null) => {
    const service = Object.create(SubOrdersService.prototype) as any;
    const shipped = {
      id: "so1",
      orderId: "o1",
      traderId: "t1",
      status: "SHIPPED",
      reScheduledAt: null,
      order: { userId: "u1", orderNumber: "ORD-1" },
    };
    const prisma: any = {
      subOrder: {
        findUnique: jest.fn().mockImplementation(async (args: any) =>
          args?.select?.deliveryFailureReason
            ? { deliveryFailureReason: failure, order: { userId: "u1" } }
            : shipped
        ),
        update: jest.fn().mockImplementation(async ({ data }: any) => ({ ...shipped, ...data })),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    service.prisma = prisma;
    service.logger = { log: jest.fn(), error: jest.fn(), warn: jest.fn() };
    service.claimSubOrderStatus = jest.fn();
    service.applyCustomerTrustEvent = jest.fn();
    service.applyFailedDeliveryPenalty = jest.fn();
    service.applyReliabilityEvent = jest.fn();
    service.notifyAdminsOfDeliveryFailure = jest.fn();
    service.activityLogsService = { logSubOrderStatusChanged: jest.fn() };
    service.notificationsService = { notifySubOrderStatusChanged: jest.fn() };
    service.updateOrderStatusBasedOnSubOrders = jest.fn();
    return { service, prisma };
  };

  it("a supplier's report is recorded PENDING_REVIEW with no penalty or trust event", async () => {
    const { service, prisma } = makeService();
    await service.reportDeliveryFailure("so1", "t1", "CLIENT_NOT_AVAILABLE");
    expect(service.applyCustomerTrustEvent).not.toHaveBeenCalled();
    expect(service.applyFailedDeliveryPenalty).not.toHaveBeenCalled();
    const data = prisma.subOrder.update.mock.calls[0][0].data;
    expect(data.deliveryFailureReason.penaltyStatus).toBe("PENDING_REVIEW");
  });

  it("an admin-recorded failure applies the penalty immediately", async () => {
    const { service } = makeService();
    await service.reportDeliveryFailure("so1", "t1", "CLIENT_REFUSED", undefined, {
      reportedByAdmin: true,
    });
    expect(service.applyCustomerTrustEvent).toHaveBeenCalledWith("u1");
    expect(service.applyFailedDeliveryPenalty).toHaveBeenCalledWith("u1", "so1");
  });

  it("admin CONFIRM applies the penalty and trust event once", async () => {
    const { service, prisma } = makeService({ reason: "CLIENT_REFUSED", penaltyStatus: "PENDING_REVIEW" });
    const res = await service.reviewCustomerFaultPenalty("so1", "admin-1", "CONFIRM");
    expect(res.penaltyStatus).toBe("APPLIED");
    expect(service.applyCustomerTrustEvent).toHaveBeenCalledWith("u1");
    expect(service.applyFailedDeliveryPenalty).toHaveBeenCalledWith("u1", "so1");
    expect(prisma.subOrder.update.mock.calls[0][0].data.deliveryFailureReason.penaltyStatus).toBe("APPLIED");
  });

  it("admin DISMISS leaves the customer untouched", async () => {
    const { service } = makeService({ reason: "CLIENT_REFUSED", penaltyStatus: "PENDING_REVIEW" });
    const res = await service.reviewCustomerFaultPenalty("so1", "admin-1", "DISMISS");
    expect(res.penaltyStatus).toBe("DISMISSED");
    expect(service.applyCustomerTrustEvent).not.toHaveBeenCalled();
    expect(service.applyFailedDeliveryPenalty).not.toHaveBeenCalled();
  });

  it("refuses a second decision", async () => {
    const { service } = makeService({ reason: "CLIENT_REFUSED", penaltyStatus: "APPLIED" });
    await expect(
      service.reviewCustomerFaultPenalty("so1", "admin-1", "CONFIRM")
    ).rejects.toThrow(/awaiting review/);
    expect(service.applyFailedDeliveryPenalty).not.toHaveBeenCalled();
  });
});
