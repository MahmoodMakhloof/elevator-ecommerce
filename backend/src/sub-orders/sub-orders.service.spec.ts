import { SubOrdersService, selectionLineOf, selectionSummaryOf } from "./sub-orders.service";

/**
 * ONE supplier selection (docs/SUPPLIER_SELECTION.md) through every
 * SubOrdersService path: sub-order creation, the parked retry, the
 * confirmed/timeout reassignment, the admin's candidate list and the
 * assignment record (why the supplier was chosen).
 *
 * (The accept/reject specs that lived here went with acceptSubOrder /
 * rejectSubOrder: no route has called them since forced assignment.)
 */
describe("SubOrdersService — one supplier selection", () => {
  let service: SubOrdersService;
  let prisma: any;
  let mode: string | null;
  let created: any[];

  const supplier = (id: string, over: Record<string, any> = {}) => ({
    id,
    companyName: `Co ${id}`,
    isActive: true,
    isVerified: true,
    reliabilityScore: 100,
    commissionBalance: 0,
    creditLimit: null,
    sections: [],
    ...over,
  });
  const listing = (supplierId: string, itemId: string, over: Record<string, any> = {}, sup: Record<string, any> = {}) => ({
    id: `l-${supplierId}-${itemId}`,
    supplierId,
    itemId,
    supplierPrice: 100,
    stock: 10,
    reservedStock: 0,
    supplierScore: 50,
    updatedAt: new Date(),
    status: "ACTIVE",
    supplier: supplier(supplierId, sup),
    ...over,
  });
  const orderItem = (id: string, itemId: string, over: Record<string, any> = {}) => ({
    id,
    itemId,
    quantity: 2,
    price: 150,
    subtotal: 300,
    pricedSupplierId: "P",
    pricedSupplierPrice: 100,
    reservedSupplierId: null,
    ...over,
  });

  beforeEach(() => {
    mode = null;
    created = [];
    prisma = {
      order: { findUnique: jest.fn() },
      subOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(async ({ data }: any) => {
          const row = { id: `so-${created.length + 1}`, ...data };
          created.push(row);
          return row;
        }),
        update: jest.fn(),
      },
      supplierListing: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      systemSetting: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(async ({ where }: any) => (where.key === "order_assignment_mode" && mode ? { key: where.key, value: mode } : null)),
      },
      traderProfile: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      subOrderAssignment: { create: jest.fn() },
      orderItem: { update: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };
    service = new SubOrdersService(
      prisma,
      { notifySubOrderAssigned: jest.fn(), notifySubOrderAccepted: jest.fn() } as any,
      { create: jest.fn(), logSubOrderAccepted: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any
    );
    (service as any).updateOrderStatusBasedOnSubOrders = jest.fn().mockResolvedValue(undefined);
  });

  describe("createSubOrdersForOrder", () => {
    const order = (items: any[], over: Record<string, any> = {}) => ({
      id: "o1",
      status: "CONFIRMED",
      destinationSectionId: "zone-cairo",
      shippingEstimateDetail: null,
      orderItems: items,
      ...over,
    });

    it("priced supplier first, next cheapest eligible supplier for the rest; one sub-order per supplier", async () => {
      prisma.order.findUnique.mockResolvedValue(
        order([orderItem("oi1", "a"), orderItem("oi2", "b", { pricedSupplierId: "Q" })])
      );
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("P", "a"),
        listing("F", "a", { supplierPrice: 90 }), // cheaper, but a's price was built on P
        listing("Q", "b", { stock: 1 }), // priced supplier of b: not enough stock
        listing("F2", "b", { supplierPrice: 120 }),
        listing("F1", "b", { supplierPrice: 110 }),
      ]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);

      await service.createSubOrdersForOrder("o1");

      expect(created.map((c) => [c.subOrderItems.create.map((x: any) => x.orderItemId), c.internalPrice, c.adminMargin])).toEqual([
        [["oi1"], 200, 100],
        [["oi2"], 220, 80],
      ]);
      expect(assign.mock.calls.map((c: any[]) => [c[0], c[1], c[2], c[5]])).toEqual([
        ["so-1", "P", "automatic", { reason: "PRICED" }],
        ["so-2", "F1", "automatic", { reason: "FALLBACK" }],
      ]);
    });

    it("skips an out-of-coverage or unreliable supplier", async () => {
      prisma.order.findUnique.mockResolvedValue(order([orderItem("oi1", "a")]));
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("P", "a", {}, { sections: [{ sectionId: "zone-cairo", isActive: false }] }),
        listing("U", "a", { supplierPrice: 80 }, { reliabilityScore: 10 }),
        listing("F", "a", { supplierPrice: 120 }),
      ]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      await service.createSubOrdersForOrder("o1");
      expect(assign.mock.calls.map((c: any[]) => c[1])).toEqual(["F"]);
    });

    it("no eligible supplier → the line waits on one unassigned needs-sourcing sub-order", async () => {
      prisma.order.findUnique.mockResolvedValue(
        order([orderItem("oi1", "a"), orderItem("oi2", "b", { subtotal: 50 })])
      );
      prisma.supplierListing.findMany.mockResolvedValue([listing("P", "a"), listing("P", "b", {}, { reliabilityScore: 5 })]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);

      await service.createSubOrdersForOrder("o1");

      expect(created).toHaveLength(2);
      expect(created[1]).toEqual(
        expect.objectContaining({ traderId: null, status: "CONFIRMED", total: 50, subOrderItems: { create: [{ orderItemId: "oi2" }] } })
      );
      expect(assign.mock.calls.map((c: any[]) => c[0])).toEqual(["so-1"]);
    });

    it("manual assignment mode: sub-orders are grouped by the recommendation but nobody is assigned", async () => {
      mode = "manual";
      prisma.order.findUnique.mockResolvedValue(order([orderItem("oi1", "a")]));
      prisma.supplierListing.findMany.mockResolvedValue([listing("P", "a")]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      await service.createSubOrdersForOrder("o1");
      expect(created).toHaveLength(1);
      expect(assign).not.toHaveBeenCalled();
    });

    it("is idempotent: an order that already has sub-orders gets none", async () => {
      prisma.order.findUnique.mockResolvedValue(order([orderItem("oi1", "a")]));
      prisma.subOrder.findMany.mockResolvedValue([{ id: "existing", traderId: "P", status: "ASSIGNED" }]);
      await service.createSubOrdersForOrder("o1");
      expect(prisma.subOrder.create).not.toHaveBeenCalled();
    });

    it("honours the checkout reservation (the persisted decision) while its supplier stays eligible", async () => {
      prisma.order.findUnique.mockResolvedValue(order([orderItem("oi1", "a", { reservedSupplierId: "F" })]));
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("P", "a"),
        listing("F", "a", { supplierPrice: 110, stock: 2, reservedStock: 2 }),
      ]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      await service.createSubOrdersForOrder("o1");
      expect(assign.mock.calls.map((c: any[]) => [c[1], c[5]])).toEqual([["F", { reason: "FALLBACK" }]]);
    });
  });

  describe("assignParkedSubOrders / assignConfirmedSubOrders (group form)", () => {
    const parked = (over: Record<string, any> = {}) => ({
      id: "so-p",
      traderId: null,
      status: "CONFIRMED",
      order: { destinationSectionId: null },
      subOrderItems: [{ orderItem: orderItem("oi1", "a") }, { orderItem: orderItem("oi2", "b", { pricedSupplierId: "P", pricedSupplierPrice: 40, price: 60, subtotal: 120 }) }],
      assignmentHistory: [],
      ...over,
    });

    it("parked retry assigns the whole sub-order to the top eligible supplier", async () => {
      prisma.subOrder.findMany.mockResolvedValue([parked()]);
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("P", "a", {}, { reliabilityScore: 5 }), // priced, but unreliable
        listing("P", "b", { supplierPrice: 40 }, { reliabilityScore: 5 }),
        listing("G", "a", { supplierPrice: 120 }),
        listing("G", "b", { supplierPrice: 50 }),
        listing("H", "a", { supplierPrice: 110 }), // cannot take b
      ]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      expect(await service.assignParkedSubOrders()).toEqual({ found: 1, assigned: 1 });
      expect(assign).toHaveBeenCalledWith("so-p", "G", "automatic", undefined, undefined, { reason: "FALLBACK" });
    });

    it("parked retry leaves the sub-order for an admin when nobody is eligible, and does nothing in manual mode", async () => {
      prisma.subOrder.findMany.mockResolvedValue([parked()]);
      prisma.supplierListing.findMany.mockResolvedValue([listing("P", "a", { stock: 0 }), listing("P", "b", { supplierPrice: 40 })]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      expect(await service.assignParkedSubOrders()).toEqual({ found: 1, assigned: 0 });
      mode = "manual";
      expect(await service.assignParkedSubOrders()).toEqual({ found: 0, assigned: 0 });
      expect(assign).not.toHaveBeenCalled();
    });

    it("confirmed/timeout reassignment excludes suppliers that timed out on or rejected the sub-order", async () => {
      prisma.subOrder.findMany.mockResolvedValue([parked({ assignmentHistory: [{ traderId: "P" }] })]);
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("P", "a"),
        listing("P", "b", { supplierPrice: 40 }),
        listing("G", "a", { supplierPrice: 120 }),
        listing("G", "b", { supplierPrice: 50 }),
      ]);
      const assign = jest.spyOn(service, "assignSubOrderToTrader").mockResolvedValue(undefined);
      await service.assignConfirmedSubOrders("o1");
      expect(assign).toHaveBeenCalledWith("so-p", "G", "automatic", undefined, undefined, { reason: "FALLBACK" });
    });
  });

  describe("getAvailableTradersForSubOrder (admin candidates)", () => {
    it("lists candidates in selection order with why: priced first, soft-gated ones overridable, no-stock ones hidden", async () => {
      prisma.subOrder.findUnique.mockResolvedValue({
        id: "so-1",
        total: 300,
        traderId: null,
        order: { destinationSectionId: "z" },
        subOrderItems: [{ orderItem: orderItem("oi1", "a") }],
      });
      prisma.supplierListing.findMany.mockResolvedValue([
        listing("C", "a", { supplierPrice: 90 }, { sections: [{ sectionId: "z", isActive: false }] }),
        listing("F", "a", { supplierPrice: 95 }),
        listing("P", "a", { supplierPrice: 100 }),
        listing("N", "a", { supplierPrice: 50, stock: 1 }),
      ]);
      prisma.traderProfile.findMany.mockResolvedValue([{ id: "P", companyName: "Priced Co", user: { id: "u", name: "n", email: "e" } }]);

      const list = await service.getAvailableTradersForSubOrder("so-1");

      expect(list.map((t: any) => [t.id, t.rank, t.recommended, t.eligible, t.selectionReason, t.traderCost, t.platformMargin, t.skips.map((s: any) => s.code)])).toEqual([
        ["P", 1, true, true, "PRICED", 200, 100, []],
        ["F", 2, false, true, "FALLBACK", 190, 110, []],
        ["C", 3, false, false, "FALLBACK", 180, 120, ["OUT_OF_COVERAGE"]],
      ]);
      expect(list[0].companyName).toBe("Priced Co");
      expect(list[0].reasonLabel.ar).toBe("صاحب السعر المعروض للعميل");
      expect(list[2].skips[0].ar).toBe("محافظة التوصيل خارج نطاق تغطيته");
    });
  });

  describe("assignSubOrderToTrader records why", () => {
    const setUp = () => {
      prisma.subOrder.findUnique.mockResolvedValue({
        id: "so-1",
        orderId: "o1",
        status: "CONFIRMED",
        total: 300,
        subOrderItems: [{ orderItem: orderItem("oi1", "a") }],
      });
      prisma.traderProfile.findUnique.mockResolvedValue({ id: "F", isActive: true, isVerified: true, sections: [] });
      prisma.supplierListing.findFirst.mockResolvedValue({ supplierPrice: 110 });
      prisma.supplierListing.findMany.mockResolvedValue([{ supplierScore: 50 }]);
    };

    it("a manual assignment is MANUAL with the admin's note", async () => {
      setUp();
      await service.assignSubOrderToTrader("so-1", "F", "manual", "admin-1", undefined, { note: " the recommended supplier is unreachable " });
      expect(prisma.subOrderAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ traderId: "F", status: "ACCEPTED", selectionReason: "MANUAL", selectionNote: "the recommended supplier is unreachable" }),
      });
    });

    it("an automatic assignment keeps the selector's reason and no note", async () => {
      setUp();
      await service.assignSubOrderToTrader("so-1", "F", "automatic", undefined, undefined, { reason: "FALLBACK", note: "ignored" });
      expect(prisma.subOrderAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ selectionReason: "FALLBACK", selectionNote: null }),
      });
    });
  });

  describe("helpers", () => {
    it("selectionLineOf uses the customer unit price as the cost ceiling", () => {
      expect(selectionLineOf(orderItem("oi1", "a", { price: "149.5000", reservedSupplierId: "F" }) as any)).toEqual({
        lineId: "oi1",
        itemId: "a",
        quantity: 2,
        pricedSupplierId: "P",
        pricedSupplierPrice: 100,
        ceiling: 149.5,
        reservedSupplierId: "F",
      });
    });

    it("selectionSummaryOf: the live assignment's reason, or needs sourcing while unassigned", () => {
      expect(
        selectionSummaryOf({
          traderId: "F",
          status: "ASSIGNED",
          assignmentHistory: [
            { traderId: "F", status: "ACCEPTED", selectionReason: "MANUAL", selectionNote: "why" },
            { traderId: "P", status: "CANCELLED", selectionReason: "PRICED" },
          ],
        })
      ).toEqual({ reason: "MANUAL", label: { ar: "إسناد يدوي من الإدارة", en: "Manual assignment by an admin" }, note: "why", needsSourcing: false });
      expect(selectionSummaryOf({ traderId: null, status: "CONFIRMED", assignmentHistory: [] })).toEqual({
        reason: null,
        label: { ar: "يحتاج توفير مورّد", en: "Needs sourcing" },
        note: null,
        needsSourcing: true,
      });
      expect(selectionSummaryOf({ traderId: "F", status: "ASSIGNED", assignmentHistory: [{ traderId: "F", status: "ACCEPTED" }] }).reason).toBeNull();
    });
  });
});
