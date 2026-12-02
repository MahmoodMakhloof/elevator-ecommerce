import { ConflictException } from "@nestjs/common";
import { DepositStatus } from "@prisma/client";
import { OrdersService } from "./orders.service";

/**
 * Loyalty discount allocation at checkout.
 *
 * The discount is funded from the platform margin only, and OrdersService
 * spreads it across the lines in proportion to each line's margin
 * contribution so that sub-order totals — and therefore supplier dues —
 * absorb it downstream. Nothing pinned that arithmetic: a drift in how the
 * shares are rounded would silently under- or over-bill by a few piastres
 * per order, and a share landing on a zero-margin line would sell that line
 * below what the supplier is paid.
 *
 * Every case asserts the conservation laws directly on the row that
 * `prisma.order.create` receives:
 *   Σ line.subtotal + shipping == order.total
 *   Σ shares == discount exactly (last line absorbs rounding)
 *   line.price == round2(line.subtotal / qty)
 *   line.adminMargin == line.price − line.internalSupplierPrice ≥ 0
 */
describe("OrdersService.create — loyalty discount allocation", () => {
  let service: OrdersService;
  let prisma: any;
  let pricingEngine: any;
  let loyaltyService: any;

  type Line = {
    itemId: string;
    finalPrice: number;
    internal: number;
    quantity: number;
  };

  const setup = (lines: Line[], discount: number, shippingCost = 0) => {
    prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "user-1", name: "Customer", trustStatus: "TRUSTED" }),
      },
      item: {
        findMany: jest
          .fn()
          .mockResolvedValue(lines.map((l) => ({ id: l.itemId, name: l.itemId, nameAr: null }))),
      },
      order: {
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: "order-1",
          orderNumber: data.orderNumber,
          total: data.total,
          orderItems: data.orderItems.create,
        })),
      },
      customerWallet: {
        findUnique: jest.fn().mockResolvedValue({ id: "w1", userId: "user-1", balance: 0 }),
      },
      supplierListing: {
        findUnique: jest.fn().mockResolvedValue({ stock: 100, reservedStock: 0 }),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      section: {
        findUnique: jest.fn().mockResolvedValue({ ordersEnabled: true, country: { code: "EG" } }),
      },
      // Store country gate (geo/store-countries.ts): Egypt ships.
      country: { findUnique: jest.fn().mockResolvedValue({ code: "EG", storeEnabled: true }) },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const byId = new Map(lines.map((l) => [l.itemId, l]));
    pricingEngine = {
      getItemPrice: jest.fn().mockImplementation(async (itemId: string) => {
        const l = byId.get(itemId)!;
        return {
          finalPrice: l.finalPrice,
          adminMargin: l.finalPrice - l.internal,
          stockAvailability: { totalStock: 100 },
        };
      }),
    };
    loyaltyService = {
      computeOrderDiscount: jest.fn().mockResolvedValue({ tier: "GOLD", discount }),
      assertMonthlyCapInTx: jest.fn().mockResolvedValue(undefined),
    };

    service = new OrdersService(
      prisma,
      { create: jest.fn(), notifyOrderCreated: jest.fn() } as any,
      { logOrderCreated: jest.fn() } as any,
      pricingEngine,
      { assignSupplierForItem: jest.fn() } as any,
      { createSubOrdersForOrder: jest.fn().mockResolvedValue({}) } as any,
      { findAll: jest.fn().mockResolvedValue([]) } as any,
      { createInvoiceForOrder: jest.fn() } as any,
      loyaltyService,
      { applyEntryTx: jest.fn() } as any,
      {} as any
    );

    (service as any).planSuppliersForOrder = jest.fn().mockResolvedValue(
      new Map(
        lines.map((l) => [l.itemId, { supplierId: "sup-1", internalSupplierPrice: l.internal }])
      )
    );
    (service as any).resolvePaymentHold = jest.fn().mockResolvedValue({
      depositStatus: DepositStatus.NOT_REQUIRED,
      depositPercent: 0,
      depositAmount: 0,
    });
    (service as any).alertIfAwaitingAssignment = jest.fn();

    return lines;
  };

  const checkout = async (lines: Line[]) => {
    await service.create("user-1", {
      items: lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
      shippingAddress: { street: "1", city: "Cairo" },
      destinationSectionId: "sec-1",
    } as any);
    const { data } = prisma.order.create.mock.calls[0][0];
    return {
      total: Number(data.total),
      shippingCost: Number(data.shippingCost),
      loyaltyDiscount: Number(data.loyaltyDiscount),
      adminMargin: data.adminMargin == null ? null : Number(data.adminMargin),
      internalSupplierPrice:
        data.internalSupplierPrice == null ? null : Number(data.internalSupplierPrice),
      lines: data.orderItems.create.map((oi: any) => ({
        itemId: oi.itemId,
        quantity: oi.quantity,
        price: Number(oi.price),
        subtotal: Number(oi.subtotal),
        internal: Number(oi.internalSupplierPrice),
        adminMargin: oi.adminMargin == null ? null : Number(oi.adminMargin),
      })),
    };
  };

  /** The laws every allocation must obey, whatever the numbers. */
  const assertConserved = (
    order: Awaited<ReturnType<typeof checkout>>,
    lines: Line[],
    discount: number
  ) => {
    const undiscounted = lines.reduce((acc, l) => acc + l.finalPrice * l.quantity, 0);
    const linesTotal = order.lines.reduce((acc, l) => acc + l.subtotal, 0);

    expect(order.loyaltyDiscount).toBe(discount);
    expect(linesTotal).toBeCloseTo(undiscounted - discount, 2);
    expect(order.total).toBeCloseTo(linesTotal + order.shippingCost, 2);

    for (const line of order.lines) {
      expect(line.price).toBeCloseTo(Math.round((line.subtotal / line.quantity) * 100) / 100, 2);
      expect(line.adminMargin).toBeCloseTo(line.price - line.internal, 2);
      expect(line.adminMargin!).toBeGreaterThanOrEqual(0);
    }

    // Order-level margin is what is left after paying every supplier.
    const cost = lines.reduce((acc, l) => acc + l.internal * l.quantity, 0);
    expect(order.internalSupplierPrice).toBeCloseTo(cost, 2);
    expect(order.adminMargin).toBeCloseTo(order.total - order.shippingCost - cost, 2);
  };

  it("splits the discount across lines in proportion to their margin contribution", async () => {
    // margin contributions: 2×50 = 100 and 1×20 = 20 → shares 25 and 5 of 30
    const lines = setup(
      [
        { itemId: "item-a", finalPrice: 200, internal: 150, quantity: 2 },
        { itemId: "item-b", finalPrice: 300, internal: 280, quantity: 1 },
      ],
      30,
      25
    );

    const order = await checkout(lines);

    assertConserved(order, lines, 30);
    expect(order.lines).toEqual([
      expect.objectContaining({ itemId: "item-a", subtotal: 375, price: 187.5, adminMargin: 37.5 }),
      expect.objectContaining({ itemId: "item-b", subtotal: 295, price: 295, adminMargin: 15 }),
    ]);
    expect(order.total).toBe(670); // 700 − 30; shipping is not charged at checkout
  });

  it("gives the rounding remainder to the last line so the shares sum to the discount exactly", async () => {
    // three equal contributions of 10 → 3.33, 3.33 and the remainder 3.34
    const lines = setup(
      [
        { itemId: "item-a", finalPrice: 110, internal: 100, quantity: 1 },
        { itemId: "item-b", finalPrice: 110, internal: 100, quantity: 1 },
        { itemId: "item-c", finalPrice: 110, internal: 100, quantity: 1 },
      ],
      10
    );

    const order = await checkout(lines);

    assertConserved(order, lines, 10);
    expect(order.lines.map((l) => l.subtotal)).toEqual([106.67, 106.67, 106.66]);
    expect(order.total).toBe(320);
  });

  it("never touches a zero-margin line — it cannot fund a discount", async () => {
    const lines = setup(
      [
        { itemId: "at-cost", finalPrice: 500, internal: 500, quantity: 1 },
        { itemId: "item-b", finalPrice: 200, internal: 150, quantity: 2 },
      ],
      40
    );

    const order = await checkout(lines);

    assertConserved(order, lines, 40);
    const atCost = order.lines.find((l) => l.itemId === "at-cost")!;
    expect(atCost.subtotal).toBe(500);
    expect(atCost.price).toBe(500);
    expect(atCost.adminMargin).toBe(0);
    expect(order.lines.find((l) => l.itemId === "item-b")!.subtotal).toBe(360);
  });

  it("refuses a line that would sell below the chosen supplier's cost, before reserving any stock", async () => {
    const lines = setup(
      [
        { itemId: "item-a", finalPrice: 200, internal: 150, quantity: 1 },
        { itemId: "below-cost", finalPrice: 90, internal: 100, quantity: 1 },
      ],
      0
    );

    await expect(checkout(lines)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(prisma.supplierListing.update).not.toHaveBeenCalled();
    expect(loyaltyService.computeOrderDiscount).not.toHaveBeenCalled();
  });

  it("keeps every line at or above supplier cost when the discount equals the whole margin", async () => {
    // margin guard upstream caps the discount at the margin; at that ceiling
    // each line must land exactly at cost, never below.
    const lines = setup(
      [
        { itemId: "item-a", finalPrice: 120, internal: 100, quantity: 3 },
        { itemId: "item-b", finalPrice: 250, internal: 200, quantity: 1 },
      ],
      110
    );

    const order = await checkout(lines);

    assertConserved(order, lines, 110);
    for (const line of order.lines) {
      expect(line.price).toBeCloseTo(line.internal, 2);
      expect(line.adminMargin).toBeCloseTo(0, 2);
    }
    expect(order.adminMargin).toBe(0);
  });

  it("leaves prices untouched when there is no discount", async () => {
    const lines = setup(
      [
        { itemId: "item-a", finalPrice: 200, internal: 150, quantity: 2 },
        { itemId: "item-b", finalPrice: 300, internal: 280, quantity: 1 },
      ],
      0,
      15
    );

    const order = await checkout(lines);

    assertConserved(order, lines, 0);
    expect(order.lines.map((l) => l.subtotal)).toEqual([400, 300]);
    expect(order.total).toBe(700); // shipping is not charged at checkout
  });

  /**
   * M12: computeOrderDiscount reads "used this month" before the transaction,
   * so two checkouts placed together could both spend the same remaining cap.
   * The cap must be re-checked under a lock inside the checkout transaction,
   * after the listing locks (one global lock order) and before the order row
   * is written.
   */
  describe("monthly cap re-check inside the checkout transaction", () => {
    const discounted = (): Line[] => [
      { itemId: "item-a", finalPrice: 200, internal: 150, quantity: 2 },
      { itemId: "item-b", finalPrice: 300, internal: 280, quantity: 1 },
    ];

    it("re-checks the cap on the transaction client with the applied discount, after the listing locks and before the order row", async () => {
      const lines = setup(discounted(), 30, 25);

      await checkout(lines);

      expect(loyaltyService.assertMonthlyCapInTx).toHaveBeenCalledTimes(1);
      const [txArg, userArg, amountArg] = loyaltyService.assertMonthlyCapInTx.mock.calls[0];
      // $transaction runs the callback with the prisma mock as the tx client.
      expect(txArg).toBe(prisma);
      expect(userArg).toBe("user-1");
      expect(Number(amountArg)).toBe(30);

      const capOrder = loyaltyService.assertMonthlyCapInTx.mock.invocationCallOrder[0];
      const lastListingLock = Math.max(...prisma.$queryRaw.mock.invocationCallOrder);
      expect(lastListingLock).toBeLessThan(capOrder);
      expect(capOrder).toBeLessThan(prisma.order.create.mock.invocationCallOrder[0]);
    });

    it("does not lock the customer row when no discount applies", async () => {
      const lines = setup(discounted(), 0, 25);

      await checkout(lines);

      expect(loyaltyService.assertMonthlyCapInTx).not.toHaveBeenCalled();
    });

    it("fails the checkout without writing the order or reserving stock when the cap was spent concurrently", async () => {
      const lines = setup(discounted(), 30, 25);
      loyaltyService.assertMonthlyCapInTx.mockRejectedValue(
        new ConflictException("خصم الولاء الشهري اتغيّر")
      );

      await expect(checkout(lines)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.order.create).not.toHaveBeenCalled();
      expect(prisma.supplierListing.update).not.toHaveBeenCalled();
    });
  });
});
