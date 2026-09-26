import { SubOrdersService } from "./sub-orders.service";
import { toDecimal } from "../common/money.util";
import { ConflictException, ForbiddenException } from "@nestjs/common";
describe("Shipping finalization", () => {
  // Goods are 1,575; the order's standing shipping is 800 (the ceiling a
  // supplier's shipment-size choice may not push past), so total = 2,375.
  // This sub-order carries 550 of it, another live sub-order carries 250.
  let parent: any;
  let subShipping: Record<string, any>;
  let prisma: any;
  let shipping: any;
  let notifications: any;
  let activityLogs: any;
  let service: SubOrdersService;
  beforeEach(() => {
    parent = {
      id: "order",
      userId: "customer",
      user: { id: "customer" },
      orderNumber: "ORD",
      destinationSectionId: "cairo",
      total: toDecimal(2375),
      shippingCost: toDecimal(800),
      paymentMethod: "CASH_ON_DELIVERY",
      paymentStatus: "PENDING",
      depositStatus: "NOT_REQUIRED",
    };
    subShipping = { sub: toDecimal(550), other: toDecimal(250) };
    prisma = {
      subOrder: {
        findUnique: jest
          .fn()
          .mockImplementation(() =>
            Promise.resolve({
              id: "sub",
              orderId: "order",
              traderId: "trader",
              status: "ASSIGNED",
              sourceSectionId: "giza",
              shippingCost: subShipping.sub,
              order: parent,
            }),
          ),
        // Guarded status claim: one row moved unless a test says otherwise.
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockImplementation(({ data }) => {
          if (data.shippingCost !== undefined) {
            subShipping.sub = toDecimal(data.shippingCost);
          }
          return Promise.resolve({ id: "sub", order: { ...parent }, ...data });
        }),
        // Live sub-orders of the order, honouring an `id: { not }` filter.
        findMany: jest.fn().mockImplementation(({ where }: any) =>
          Promise.resolve(
            Object.entries(subShipping)
              .filter(([id]) => id !== where?.id?.not)
              .map(([id, shippingCost]) => ({ id, shippingCost })),
          ),
        ),
      },
      subOrderItem: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { orderItem: { itemId: "product", quantity: 2 } },
          ]),
      },
      order: {
        findUniqueOrThrow: jest.fn().mockImplementation(() => Promise.resolve(parent)),
        update: jest.fn(),
      },
      invoice: {
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "invoice",
            items: [
              { name: "منتج", lineTotal: 1575 },
              { name: "الشحن", lineTotal: 800 },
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
    activityLogs = { logSubOrderStatusChanged: jest.fn(), create: jest.fn() };
    service = new SubOrdersService(
      prisma,
      notifications as any,
      activityLogs as any,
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
  it("within the estimate: replaces the estimate and updates invoice shipping once in the same transaction", async () => {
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
          previousTotal: 2375,
          newTotal: 2325,
        }),
      }),
    );
  });

  it("stays quiet when the estimate turned out to be exact", async () => {
    // 550 + 250 = 800, the same as the estimate already on the order.
    shipping.calculateClassShippingCost.mockResolvedValue({
      cost: 550,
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

  /**
   * M7 — owner decision: "The shipping class can't raise a paid order's total
   * or go above the checkout estimate without admin approval."
   *
   * The supplier's class is kept for logistics, but the customer-facing
   * shipping is clamped so the order's shipping never passes the figure the
   * customer was quoted (and, for money already in hand, the total never
   * rises). The uncapped figure is recorded and admins are alerted.
   */
  describe("supplier-chosen class cannot raise what the customer pays", () => {
    const adminAlert = () =>
      notifications.create.mock.calls
        .map((call: any[]) => call[0])
        .find((n: any) => !n.userId && n.metadata?.reason === "SHIPPING_CLASS_CAPPED");

    it("paid order + pricier class: total unchanged, class kept, admins alerted", async () => {
      parent.paymentStatus = "PAID";
      // Standing shipping 750 (500 + 250), total 2,325; supplier picks LARGE = 700.
      parent.shippingCost = toDecimal(750);
      parent.total = toDecimal(2325);
      subShipping.sub = toDecimal(500);
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 700, shippingClass: "LARGE" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "LARGE",
      });

      const data = prisma.subOrder.update.mock.calls[0][0].data;
      expect(data.shippingClass).toBe("LARGE");
      expect(data.shippingCost).toBe(500);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: "order" },
        data: { shippingCost: 750, total: 2325 },
      });
      // The customer is not told anything moved, because it did not.
      expect(
        notifications.create.mock.calls.some((c: any[]) => c[0].userId === "customer"),
      ).toBe(false);
      expect(adminAlert()).toEqual(
        expect.objectContaining({
          type: "SYSTEM_ALERT",
          metadata: expect.objectContaining({
            orderId: "order",
            subOrderId: "sub",
            shippingClass: "LARGE",
            requestedShippingCost: 700,
            chargedShippingCost: 500,
            uncoveredShippingCost: 200,
            paymentLocked: true,
          }),
        }),
      );
      expect(activityLogs.create).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "subOrder",
          entityId: "sub",
          action: "shipping_class_capped",
          metadata: expect.objectContaining({ requestedShippingCost: 700, chargedShippingCost: 500 }),
        }),
      );
    });

    it("confirmed deposit + pricier class: total unchanged", async () => {
      parent.depositStatus = "CONFIRMED";
      parent.shippingCost = toDecimal(750);
      parent.total = toDecimal(2325);
      subShipping.sub = toDecimal(500);
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 900, shippingClass: "LARGE" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "LARGE",
      });

      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: "order" },
        data: { shippingCost: 750, total: 2325 },
      });
      expect(adminAlert().metadata.paymentLocked).toBe(true);
    });

    it("unpaid order + class above the estimate: shipping capped at the estimate", async () => {
      // Estimate 800; other sub-order 250 → this one may carry at most 550.
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 900, shippingClass: "LARGE" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "LARGE",
      });

      const data = prisma.subOrder.update.mock.calls[0][0].data;
      expect(data.shippingClass).toBe("LARGE");
      expect(data.shippingCost).toBe(550);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: "order" },
        data: { shippingCost: 800, total: 2375 },
      });
      expect(adminAlert().metadata).toEqual(
        expect.objectContaining({
          requestedShippingCost: 900,
          chargedShippingCost: 550,
          uncoveredShippingCost: 350,
          paymentLocked: false,
        }),
      );
    });

    it("cheaper class: the total goes down and no admin alert", async () => {
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 300, shippingClass: "SMALL" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "SMALL",
      });

      expect(prisma.subOrder.update.mock.calls[0][0].data.shippingCost).toBe(300);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: "order" },
        data: { shippingCost: 550, total: 2125 },
      });
      expect(adminAlert()).toBeUndefined();
      expect(activityLogs.create).not.toHaveBeenCalled();
    });

    it("cheaper class on a paid order is still allowed", async () => {
      parent.paymentStatus = "PAID";
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 300, shippingClass: "SMALL" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "SMALL",
      });

      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: "order" },
        data: { shippingCost: 550, total: 2125 },
      });
      expect(adminAlert()).toBeUndefined();
    });

    it("within the estimate: no cap and no admin alert", async () => {
      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "MEDIUM",
      });

      expect(prisma.subOrder.update.mock.calls[0][0].data.shippingCost).toBe(500);
      expect(adminAlert()).toBeUndefined();
      expect(activityLogs.create).not.toHaveBeenCalled();
    });

    it("reads the ceiling under the order row lock", async () => {
      shipping.calculateClassShippingCost.mockResolvedValue({ cost: 900, shippingClass: "LARGE" });

      await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", {
        shippingClass: "LARGE",
      });

      const lock = prisma.$queryRaw.mock.invocationCallOrder[0];
      const firstOrderRead = prisma.order.findUniqueOrThrow.mock.invocationCallOrder[0];
      expect(lock).toBeLessThan(firstOrderRead);
      expect(firstOrderRead).toBeLessThan(prisma.subOrder.update.mock.invocationCallOrder[0]);
    });
  });
});
