import { SubOrdersService } from "./sub-orders.service";

/** «تعذّر التوفير»: the assigned supplier hands a sub-order back; it is re-sourced or queued. */

function makeService(opts: { status?: string; traderId?: string | null; best?: any; automatic?: boolean; history?: any[] } = {}) {
  const service = Object.create(SubOrdersService.prototype) as any;
  const tx: any = {
    $queryRaw: jest.fn(async (..._a: any[]) => []),
    subOrder: {
      findUnique: jest.fn(async (..._a: any[]) => ({ traderId: opts.traderId === undefined ? "t1" : opts.traderId, status: opts.status ?? "ASSIGNED" })),
      update: jest.fn(async (..._a: any[]) => ({})),
    },
    subOrderAssignment: {
      findFirst: jest.fn(async (..._a: any[]) => ({ id: "as1" })),
      update: jest.fn(async (..._a: any[]) => ({})),
    },
  };
  const prisma: any = {
    $transaction: jest.fn(async (cb: any) => cb(tx)),
    subOrder: {
      findUnique: jest.fn(async (..._a: any[]) => ({
        id: "so1",
        traderId: null,
        order: { destinationSectionId: "sec1", userId: "cust1" },
        subOrderItems: [{ orderItem: { id: "oi1", itemId: "i1", quantity: 2, price: 100 } }],
        assignmentHistory: opts.history ?? [{ traderId: "t1", status: "REJECTED" }, { traderId: "t0", status: "CANCELLED" }],
      })),
    },
  };
  const selector = { rankForGroup: jest.fn(async (..._a: any[]) => (opts.best === undefined ? [] : [opts.best])) };
  service.prisma = prisma;
  service.logger = { log: jest.fn(), error: jest.fn(), warn: jest.fn() };
  Object.defineProperty(service, "selector", { get: () => selector });
  service.withdrawAssignmentInTx = jest.fn(async (..._a: any[]) => ({ traderId: "t1", orderId: "o1", orderNumber: "ORD-1", previousStatus: "ASSIGNED" }));
  service.cancelShippingInvoiceSafely = jest.fn(async (..._a: any[]) => undefined);
  service.isAutomaticAssignment = jest.fn(async (..._a: any[]) => opts.automatic ?? true);
  service.assignSubOrderToTrader = jest.fn(async (..._a: any[]) => undefined);
  service.updateOrderStatusBasedOnSubOrders = jest.fn(async (..._a: any[]) => undefined);
  service.activityLogsService = { create: jest.fn(async (..._a: any[]) => ({})) };
  service.notificationsService = { create: jest.fn(async (..._a: any[]) => ({})) };
  return { service, tx, prisma, selector };
}

describe("SubOrdersService.cannotSource («تعذّر التوفير»)", () => {
  it("withdraws, records REJECTED with the reason, and re-sources to the next eligible supplier (refusers excluded)", async () => {
    const { service, tx, selector } = makeService({ best: { supplierId: "t2", eligible: true, reason: "FALLBACK" } });
    const out = await service.cannotSource("so1", "t1", "u1", "  نفد المخزون  ");
    expect(out).toEqual({ subOrderId: "so1", reassigned: true, needsSourcing: false });
    expect(service.withdrawAssignmentInTx).toHaveBeenCalledWith(tx, "so1", "نفد المخزون");
    expect(tx.subOrder.update.mock.calls[0][0].data).toMatchObject({ rejectionReason: "نفد المخزون", rejectionCount: { increment: 1 } });
    expect(tx.subOrderAssignment.update).toHaveBeenCalledWith({ where: { id: "as1" }, data: { status: "REJECTED" } });
    expect(selector.rankForGroup.mock.calls[0][1]).toEqual({ destinationSectionId: "sec1", excludeSupplierIds: ["t1", "t0"] });
    expect(service.assignSubOrderToTrader).toHaveBeenCalledWith("so1", "t2", "automatic", undefined, undefined, { reason: "FALLBACK" });
    // Admin + supplier notices; the customer is not told about a seamless swap.
    const to = service.notificationsService.create.mock.calls.map((c: any[]) => c[0].userId ?? c[0].traderId ?? "admin");
    expect(to).toEqual(["admin", "t1"]);
  });

  it("nobody else eligible: stays in the needs-sourcing queue; admins and the customer are told (no supplier name)", async () => {
    const { service } = makeService({ best: { supplierId: "t3", eligible: false } });
    const out = await service.cannotSource("so1", "t1", "u1", "غير متوفر");
    expect(out).toEqual({ subOrderId: "so1", reassigned: false, needsSourcing: true });
    expect(service.assignSubOrderToTrader).not.toHaveBeenCalled();
    const calls = service.notificationsService.create.mock.calls.map((c: any[]) => c[0]);
    expect(calls[0].metadata).toMatchObject({ needsSourcing: true });
    const customer = calls.find((c: any) => c.userId === "cust1");
    expect(customer.message).toContain("ORD-1");
  });

  it("manual assignment mode never auto-assigns", async () => {
    const { service, selector } = makeService({ automatic: false, best: { supplierId: "t2", eligible: true } });
    const out = await service.cannotSource("so1", "t1", "u1", "x");
    expect(out.needsSourcing).toBe(true);
    expect(selector.rankForGroup).not.toHaveBeenCalled();
  });

  it("refuses another supplier's sub-order, a shipped one, and an empty reason", async () => {
    await expect(makeService({ traderId: "t9" }).service.cannotSource("so1", "t1", "u1", "x")).rejects.toThrow("not assigned to you");
    await expect(makeService({ status: "SHIPPED" }).service.cannotSource("so1", "t1", "u1", "x")).rejects.toThrow("SHIPPED");
    await expect(makeService().service.cannotSource("so1", "t1", "u1", "  ")).rejects.toThrow("Reason is required");
  });
});
