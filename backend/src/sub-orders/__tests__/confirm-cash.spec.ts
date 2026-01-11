import { SubOrdersService } from "../sub-orders.service";

describe("SubOrdersService.confirmCashPaymentForSubOrder", () => {
  const ledgerServiceMock = {
    logPaymentReceived: jest.fn(),
    logCommissionReceived: jest.fn(),
    logSubOrderPayout: jest.fn(),
  };

  const invoiceServiceMock = {
    createSubOrderInvoice: jest.fn(),
  };

  const prismaMock: any = {
    subOrder: {
      findUnique: jest.fn(),
    },
    payment: {
      create: jest.fn(),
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
  const paymentsServiceMock: any = {};
  const commissionServiceMock: any = {};

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("logs payment, commission, and trader payout with correct amounts", async () => {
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
        payments: [],
        subOrders: [],
      },
      trader: {
        id: traderId,
        user: { id: "trader-user-1" },
      },
      status: "DELIVERED",
    });

    prismaMock.payment.create.mockResolvedValue({ id: "pay-1" });
    prismaMock.systemSetting.findUnique.mockResolvedValue({ value: "5" });
    prismaMock.order.update.mockResolvedValue({});
    prismaMock.order.findUnique.mockResolvedValue({
      total: 1000,
      payments: [{ amount: 800, status: "COMPLETED" }],
    });

    const service = new SubOrdersService(
      prismaMock as any,
      notificationsServiceMock,
      activityLogsServiceMock,
      paymentsServiceMock as any,
      invoiceServiceMock as any,
      ledgerServiceMock as any,
      commissionServiceMock as any
    );

    // Skip status side-effects for this unit test
    (service as any).updateSubOrderStatus = jest.fn();

    await service.confirmCashPaymentForSubOrder(subOrderId, traderId, userId);

    expect(ledgerServiceMock.logPaymentReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 800,
        orderId: "order-1",
      })
    );

    expect(ledgerServiceMock.logCommissionReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 50,
        subOrderId,
      })
    );

    expect(ledgerServiceMock.logSubOrderPayout).toHaveBeenCalledWith(
      expect.objectContaining({
        internalPrice: 950,
        subOrderId,
        traderId,
      })
    );
  });
});

