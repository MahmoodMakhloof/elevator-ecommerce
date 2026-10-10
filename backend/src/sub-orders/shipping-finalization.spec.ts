import { SubOrdersService } from "./sub-orders.service";
import { toDecimal } from "../common/money.util";
import { ConflictException, ForbiddenException } from "@nestjs/common";

/**
 * Shipping a sub-order (2026-10-05, deferred shipping): the supplier's shipment
 * size is priced from the platform rate table into `deliveryFee`, billed on a
 * separate SHIPPING invoice paid to the courier at delivery. The order total,
 * its `shippingCost` and the CLIENT invoice are never touched.
 */
describe("Shipping finalization", () => {
  let parent: any;
  let prisma: any;
  let shipping: any;
  let notifications: any;
  let activityLogs: any;
  let invoices: any;
  let service: SubOrdersService;
  beforeEach(() => {
    parent = {
      id: "order",
      userId: "customer",
      user: { id: "customer" },
      orderNumber: "ORD",
      destinationSectionId: "cairo",
      total: toDecimal(1575),
      shippingCost: toDecimal(0),
      paymentMethod: "BANK_TRANSFER",
      paymentStatus: "PAID",
      depositStatus: "CONFIRMED",
    };
    prisma = {
      subOrder: {
        findUnique: jest.fn().mockImplementation(() =>
          Promise.resolve({
            id: "sub",
            orderId: "order",
            traderId: "trader",
            status: "ASSIGNED",
            sourceSectionId: "giza",
            shippingCost: toDecimal(0),
            order: parent,
            subOrderItems: [{ orderItem: { itemId: "product", quantity: 2 } }],
          }),
        ),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          deliveryFee: toDecimal(500),
          orderId: "order",
          order: { orderNumber: "ORD", userId: "customer" },
        }),
        // Guarded status claim: one row moved unless a test says otherwise.
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: "sub", order: { ...parent }, ...data }),
        ),
      },
      order: {
        findUniqueOrThrow: jest.fn().mockImplementation(() => Promise.resolve(parent)),
        update: jest.fn(),
      },
      invoice: { updateMany: jest.fn(), update: jest.fn() },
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
    activityLogs = { logSubOrderStatusChanged: jest.fn(), create: jest.fn() };
    invoices = {
      updateInvoiceStatusByOrder: jest.fn(),
      upsertShippingInvoice: jest.fn().mockResolvedValue({ id: "ship-inv" }),
      markShippingInvoicePaid: jest.fn().mockResolvedValue(undefined),
    };
    service = new SubOrdersService(
      prisma,
      notifications as any,
      activityLogs as any,
      {} as any,
      shipping,
      {} as any,
      invoices as any,
      {} as any,
    );
    jest
      .spyOn(service as any, "updateOrderStatusBasedOnSubOrders")
      .mockResolvedValue(undefined);
  });

  it("prices the shipment into deliveryFee from the chosen size, never into the order", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });
    expect(shipping.calculateClassShippingCost).toHaveBeenCalledWith(
      {
        destinationSectionId: "cairo",
        sourceSectionId: "giza",
        items: [{ itemId: "product", quantity: 2 }],
      },
      "MEDIUM",
    );
    const data = prisma.subOrder.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: "SHIPPED", shippingClass: "MEDIUM", deliveryFee: 500 });
    expect(data.deliveryFeeSetAt).toBeInstanceOf(Date);
    expect(data.shippingCost).toBeUndefined();
    expect(prisma.order.update).not.toHaveBeenCalled();
    expect(prisma.invoice.update).not.toHaveBeenCalled();
    expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
  });

  it("falls back to the suggested size when none is given (admin path)", async () => {
    shipping.calculateClassShippingCost.mockResolvedValue({ cost: 120, shippingClass: "SMALL" });
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "admin");
    expect(shipping.calculateClassShippingCost.mock.calls[0][1]).toBeUndefined();
    expect(prisma.subOrder.update.mock.calls[0][0].data).toMatchObject({
      shippingClass: "SMALL",
      deliveryFee: 120,
    });
  });

  it("issues the shipping invoice and tells the customer the fee after the commit", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });
    expect(invoices.upsertShippingInvoice).toHaveBeenCalledWith("sub");
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "customer",
        link: "/invoice/ship-inv",
        metadata: expect.objectContaining({ subOrderId: "sub", deliveryFee: 500, reason: "DELIVERY_FEE_SET" }),
      }),
    );
    expect(prisma.subOrder.update.mock.invocationCallOrder[0]).toBeLessThan(
      invoices.upsertShippingInvoice.mock.invocationCallOrder[0],
    );
  });

  it("a failing shipping invoice does not fail the shipment; the customer is still told", async () => {
    invoices.upsertShippingInvoice.mockRejectedValue(new Error("boom"));
    await expect(
      service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" }),
    ).resolves.toBeDefined();
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ link: "/orders/order" }),
    );
  });

  it("rejects a size on any transition other than shipping", async () => {
    prisma.subOrder.findUnique.mockResolvedValue({
      id: "sub", orderId: "order", traderId: "trader", status: "SHIPPED", order: parent,
    });
    await expect(
      service.updateSubOrderStatus("sub", "trader", "DELIVERED", "user", { shippingClass: "MEDIUM" }),
    ).rejects.toThrow("حجم الشحنة بيتحدد وقت الشحن بس");
  });

  it("claims the status with a guarded updateMany before writing", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
      shippingClass: "MEDIUM",
    });
    expect(prisma.subOrder.updateMany).toHaveBeenCalledWith({
      where: { id: "sub", status: "ASSIGNED", traderId: "trader" },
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
    expect(invoices.upsertShippingInvoice).not.toHaveBeenCalled();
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

    it("settles the shipping invoice: the courier collected the fee", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" });
      expect(invoices.markShippingInvoicePaid).toHaveBeenCalledWith("sub");
    });

    it("a failing shipping-invoice settlement does not fail the delivery", async () => {
      invoices.markShippingInvoicePaid.mockRejectedValue(new Error("boom"));
      await expect(
        deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" }),
      ).resolves.toBeUndefined();
    });

    it("leaves a FULL order that is already PAID alone", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" });
      expect(prisma.order.update).not.toHaveBeenCalledWith({ where: { id: "order" }, data: { paymentStatus: "PAID" } });
    });
  });

  it("tells the supplier in Arabic when the order has no delivery governorate", async () => {
    parent.destinationSectionId = null;
    await expect(
      service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" }),
    ).rejects.toThrow("محافظة التسليم مش متحددة على الطلب — كلّم الإدارة");
    expect(prisma.subOrder.update).not.toHaveBeenCalled();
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

  describe("re-pick and admin override", () => {
    const shipped = (extra: Record<string, unknown> = {}) =>
      prisma.subOrder.findUnique.mockImplementation(() =>
        Promise.resolve({
          id: "sub",
          orderId: "order",
          traderId: "trader",
          status: "SHIPPED",
          sourceSectionId: "giza",
          shippingClass: "SMALL",
          deliveryFee: toDecimal(200),
          deliveryFeeOverriddenAt: null,
          order: parent,
          subOrderItems: [{ orderItem: { itemId: "product", quantity: 2 } }],
          ...extra,
        }),
      );

    it("refuses a supplier re-pick once an admin overrode the fee", async () => {
      shipped({ deliveryFeeOverriddenAt: new Date() });
      await expect(service.repickDeliveryFee("sub", "trader", "LARGE", "trader-user")).rejects.toThrow(
        "سعر الشحن اتحدد من الإدارة — كلّم الإدارة لو محتاج تغيّره",
      );
      expect(prisma.subOrder.updateMany).not.toHaveBeenCalled();
      expect(invoices.upsertShippingInvoice).not.toHaveBeenCalled();
    });

    it("audits a re-pick with the previous and next class and fee", async () => {
      shipped();
      await service.repickDeliveryFee("sub", "trader", "MEDIUM", "trader-user");
      expect(activityLogs.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "trader-user",
          entityId: "sub",
          action: "delivery_fee_repicked",
          metadata: expect.objectContaining({
            previousClass: "SMALL",
            nextClass: "MEDIUM",
            previous: 200,
            next: 500,
          }),
        }),
      );
      expect(invoices.upsertShippingInvoice).toHaveBeenCalledWith("sub");
      expect(notifications.create).toHaveBeenCalledTimes(1);
    });

    it("does not re-notify the customer when a re-pick leaves the fee unchanged", async () => {
      shipped({ deliveryFee: toDecimal(500), shippingClass: "LARGE" });
      await service.repickDeliveryFee("sub", "trader", "MEDIUM", "trader-user");
      expect(invoices.upsertShippingInvoice).toHaveBeenCalledWith("sub");
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it("an admin override stamps deliveryFeeOverriddenAt", async () => {
      shipped();
      await service.overrideDeliveryFee("sub", "admin", 350, "dispute");
      const data = prisma.subOrder.updateMany.mock.calls[0][0].data;
      expect(data.deliveryFee).toBe(350);
      expect(data.deliveryFeeOverriddenAt).toBeInstanceOf(Date);
      expect(notifications.create).toHaveBeenCalledTimes(1);
    });

    it("does not re-notify the customer when an override keeps the same fee", async () => {
      shipped();
      await service.overrideDeliveryFee("sub", "admin", 200, "confirm");
      expect(invoices.upsertShippingInvoice).toHaveBeenCalledWith("sub");
      expect(notifications.create).not.toHaveBeenCalled();
    });
  });
});
