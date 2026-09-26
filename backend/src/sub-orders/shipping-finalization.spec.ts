import { SubOrdersService } from "./sub-orders.service";
import { toDecimal } from "../common/money.util";
import { ConflictException, ForbiddenException } from "@nestjs/common";
describe("Shipping finalization", () => {
  const parent = {
    id: "order",
    userId: "customer",
    user: { id: "customer" },
    orderNumber: "ORD",
    destinationSectionId: "cairo",
    total: toDecimal(1675),
    shippingCost: toDecimal(100),
    paymentMethod: "CASH_ON_DELIVERY",
  };
  let prisma: any;
  let shipping: any;
  let notifications: any;
  let service: SubOrdersService;
  beforeEach(() => {
    prisma = {
      subOrder: {
        findUnique: jest
          .fn()
          .mockResolvedValue({
            id: "sub",
            orderId: "order",
            traderId: "trader",
            status: "ASSIGNED",
            sourceSectionId: "giza",
            order: parent,
          }),
        // Guarded status claim: one row moved unless a test says otherwise.
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: "sub", order: { ...parent }, ...data }),
          ),
        findMany: jest
          .fn()
          .mockResolvedValue([
            { shippingCost: toDecimal(500) },
            { shippingCost: toDecimal(250) },
          ]),
      },
      subOrderItem: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { orderItem: { itemId: "product", quantity: 2 } },
          ]),
      },
      order: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(parent),
        update: jest.fn(),
      },
      invoice: {
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "invoice",
            items: [
              { name: "منتج", lineTotal: 1575 },
              { name: "الشحن", lineTotal: 100 },
            ],
          },
        ]),
        update: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: any) => fn(prisma));
    shipping = {
      calculateClassShippingCost: jest
        .fn()
        .mockResolvedValue({ cost: 500, shippingClass: "MEDIUM" }),
    };
    notifications = {
      notifySubOrderStatusChanged: jest.fn(),
      create: jest.fn(),
    };
    service = new SubOrdersService(
      prisma,
      notifications as any,
      { logSubOrderStatusChanged: jest.fn() } as any,
      {} as any,
      shipping,
      {} as any,
      { updateInvoiceStatusByOrder: jest.fn() } as any,
      {} as any,
    );
    jest
      .spyOn(service as any, "updateOrderStatusBasedOnSubOrders")
      .mockResolvedValue(undefined);
  });
  it("replaces the estimate and updates invoice shipping once in the same transaction", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.subOrder.update.mock.calls[0][0].data.shippingCost).toBe(500);
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: "order" },
      data: { shippingCost: 750, total: 2325 },
    });
    const invoice = prisma.invoice.update.mock.calls[0][0].data.items;
    expect(invoice.filter((line: any) => line.name === "الشحن")).toHaveLength(
      1,
    );
    expect(
      invoice.reduce((sum: number, line: any) => sum + line.lineTotal, 0),
    ).toBe(2325);
    expect(
      prisma.order.update.mock.calls[0][0].data.adminMargin,
    ).toBeUndefined();
  });
  /**
   * The estimate quoted at checkout is replaced by the real figure when the
   * supplier picks a shipment size, which silently rewrote the issued invoice
   * and moved what the customer owes at the door. For a COD marketplace the
   * buyer has to be told, or they agreed to one number and are asked for
   * another on their doorstep.
   */
  it("tells the customer when finalising shipping moves what they owe", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "customer",
        metadata: expect.objectContaining({
          orderId: "order",
          previousTotal: 1675,
          newTotal: 2325,
        }),
      }),
    );
  });

  it("stays quiet when the estimate turned out to be exact", async () => {
    // Two shipments of 50 = 100, the same as the estimate already on the order.
    prisma.subOrder.findMany.mockResolvedValue([
      { shippingCost: toDecimal(50) },
      { shippingCost: toDecimal(50) },
    ]);
    shipping.calculateClassShippingCost.mockResolvedValue({
      cost: 50,
      shippingClass: "MEDIUM",
    });

    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });

    expect(notifications.create).not.toHaveBeenCalled();
  });

  it("claims the status with a guarded updateMany before writing", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });
    expect(prisma.subOrder.updateMany).toHaveBeenCalledWith({
      where: { id: "sub", status: "ASSIGNED" },
      data: { status: "SHIPPED" },
    });
  });
  it("409s and writes nothing when the status moved underneath it", async () => {
    prisma.subOrder.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "MEDIUM",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.subOrder.update).not.toHaveBeenCalled();
    expect(prisma.order.update).not.toHaveBeenCalled();
  });
  it("keeps the parent unpaid while another shipment is outstanding", async () => {
    prisma.subOrder.count = jest.fn().mockResolvedValue(1);
    await (service as any).logPaymentForDeliveredBalance(
      "sub",
      { ...parent, orderId: "order", total: 1000 },
      "trader",
    );
    expect(prisma.order.update).not.toHaveBeenCalled();
  });
  it("marks the parent paid once all shipments are complete", async () => {
    prisma.subOrder.count = jest.fn().mockResolvedValue(0);
    await (service as any).logPaymentForDeliveredBalance(
      "sub",
      { ...parent, orderId: "order", total: 1000 },
      "trader",
    );
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: "order" },
      data: { paymentStatus: "PAID" },
    });
  });

  describe("delivery settles any order with a balance at the door", () => {
    const deliver = async (order: Record<string, unknown>) => {
      prisma.subOrder.count = jest.fn().mockResolvedValue(0);
      prisma.subOrder.findUnique.mockResolvedValue({ id: "sub", orderId: "order", status: "SHIPPED", traderId: "trader", order: { ...parent, ...order } });
      prisma.subOrder.update.mockResolvedValue({ id: "sub", order: { ...parent, ...order } });
      (service as any).commissionService = { accrueCommission: jest.fn() };
      jest.spyOn(service as any, "applyReliabilityEvent").mockResolvedValue(undefined);
      await service.updateSubOrderStatus("sub", "trader", "DELIVERED", "user");
    };

    it("marks a confirmed DEPOSIT bank-transfer order PAID on delivery", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED", paymentStatus: "PENDING" });
      expect(prisma.order.update).toHaveBeenCalledWith({ where: { id: "order" }, data: { paymentStatus: "PAID" } });
    });

    it("leaves a FULL order that is already PAID alone", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" });
      expect(prisma.order.update).not.toHaveBeenCalledWith({ where: { id: "order" }, data: { paymentStatus: "PAID" } });
    });
  });

  it("tells a COD customer the full new total is due at the door", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("المتبقي اللي هتدفعه عند الاستلام 2325 ج") }),
    );
  });

  it("does not ask a customer who prepaid in full for money at the door", async () => {
    prisma.order.findUniqueOrThrow.mockResolvedValue({
      ...parent, paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED",
      depositAmount: 1675, paymentStatus: "PAID",
    });
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" });
    const call = notifications.create.mock.calls.find((c: any[]) => c[0]?.metadata?.reason === "SHIPPING_FINALIZED");
    expect(call[0].message).not.toContain("عند الاستلام");
  });

  it("does not calculate or write shipping for another trader", async () => {
    await expect(
      service.updateSubOrderStatus("sub", "other", "SHIPPED", "user", {
        shippingClass: "MEDIUM",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(shipping.calculateClassShippingCost).not.toHaveBeenCalled();
    expect(prisma.subOrder.update).not.toHaveBeenCalled();
  });
});
