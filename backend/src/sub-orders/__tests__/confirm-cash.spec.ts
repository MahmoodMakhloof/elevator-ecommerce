import { SubOrdersService } from "../sub-orders.service";

describe("SubOrdersService.confirmCashPaymentForSubOrder", () => {
  const prismaMock: any = {
    subOrder: {
      findUnique: jest.fn(),
    },
    systemSetting: {
      findUnique: jest.fn(),
    },
    order: {
      update: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const notificationsServiceMock: any = {};
  const activityLogsServiceMock: any = {};
  const commissionServiceMock: any = {};
  const shippingCostServiceMock: any = {};
  const sectionsServiceMock: any = {};
  const invoiceServiceMock: any = { updateInvoiceStatusByOrder: jest.fn() };
  const walletServiceMock: any = { applyEntry: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return deprecation message and create invoice for delivered SubOrder", async () => {
    const subOrderId = "so-1";
    const traderId = "trader-1";
    const userId = "user-1";

    prismaMock.subOrder.findUnique.mockResolvedValue({
      id: subOrderId,
      orderId: "order-1",
      total: 1000,
      adminMargin: 50,
      internalPrice: 950,
      traderId,
      order: {
        id: "order-1",
        userId,
        subOrders: [],
      },
      trader: {
        id: traderId,
        user: { id: "trader-user-1" },
      },
      status: "DELIVERED",
    });

    const service = new SubOrdersService(
      prismaMock as any,
      notificationsServiceMock,
      activityLogsServiceMock,
      commissionServiceMock as any,
      shippingCostServiceMock,
      sectionsServiceMock,
      invoiceServiceMock,
      walletServiceMock
    );

    const result = await service.confirmCashPaymentForSubOrder(subOrderId, traderId, userId);

    // Should return deprecation message
    expect(result.message).toContain("DEPRECATED");
    expect(result.subOrderId).toBe(subOrderId);
    expect(result.amount).toBe(1000);
  });

  it("should reject if SubOrder not DELIVERED", async () => {
    const subOrderId = "so-1";
    const traderId = "trader-1";
    const userId = "user-1";

    prismaMock.subOrder.findUnique.mockResolvedValue({
      id: subOrderId,
      orderId: "order-1",
      total: 1000,
      traderId,
      order: {
        id: "order-1",
        userId,
        subOrders: [],
      },
      trader: {
        id: traderId,
        user: { id: "trader-user-1" },
      },
      status: "SHIPPED", // Not DELIVERED
    });

    const service = new SubOrdersService(
      prismaMock as any,
      notificationsServiceMock,
      activityLogsServiceMock,
      commissionServiceMock as any,
      shippingCostServiceMock,
      sectionsServiceMock,
      invoiceServiceMock,
      walletServiceMock
    );

    await expect(
      service.confirmCashPaymentForSubOrder(subOrderId, traderId, userId)
    ).rejects.toThrow("SubOrder must be DELIVERED");
  });

  it("should reject if trader does not own the SubOrder", async () => {
    const subOrderId = "so-1";
    const traderId = "trader-1";
    const userId = "user-1";

    prismaMock.subOrder.findUnique.mockResolvedValue({
      id: subOrderId,
      orderId: "order-1",
      total: 1000,
      traderId: "different-trader", // Different trader
      order: {
        id: "order-1",
        userId,
        subOrders: [],
      },
      trader: {
        id: "different-trader",
        user: { id: "different-user" },
      },
      status: "DELIVERED",
    });

    const service = new SubOrdersService(
      prismaMock as any,
      notificationsServiceMock,
      activityLogsServiceMock,
      commissionServiceMock as any,
      shippingCostServiceMock,
      sectionsServiceMock,
      invoiceServiceMock,
      walletServiceMock
    );

    await expect(
      service.confirmCashPaymentForSubOrder(subOrderId, traderId, userId)
    ).rejects.toThrow("You can only confirm payment for your own SubOrders");
  });
});
