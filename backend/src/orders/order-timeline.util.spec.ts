import { buildOrderTimeline, TimelineInput } from "./order-timeline.util";

const t = (min: number) => new Date(Date.UTC(2026, 8, 16, 10, min));

const base = (over: Partial<TimelineInput> = {}): TimelineInput => ({
  order: { id: "o1", status: "PROCESSING", createdAt: t(0), customerName: "Ali" },
  subOrders: [{ id: "s1", status: "ASSIGNED", createdAt: t(1), traderName: "B" }],
  logs: [],
  assignments: [],
  traderNames: { ta: "A", tb: "B" },
  ...over,
});

describe("buildOrderTimeline", () => {
  it("falls back to assignment rows for orders from before assignments were logged", () => {
    const res = buildOrderTimeline(
      base({ assignments: [{ subOrderId: "s1", assignedAt: t(2), traderName: "A" }] })
    );
    expect(res.events.map((e) => e.kind)).toEqual([
      "ORDER_PLACED",
      "SUB_ORDER_CREATED",
      "SUB_ORDER_ASSIGNED",
    ]);
    expect(res.journeys.subOrders[0].path.map((p) => [p.status, p.traderName])).toEqual([
      ["CONFIRMED", undefined],
      ["ASSIGNED", "A"],
    ]);
    expect(res.journeys.order).toEqual(["PROCESSING"]);
  });

  it("shows a reassignment once, as a move from one trader to the other", () => {
    const res = buildOrderTimeline(
      base({
        logs: [
          { createdAt: t(2), entityType: "subOrder", entityId: "s1", action: "assigned", metadata: { traderId: "ta", mode: "automatic" }, traderId: "ta", traderName: "A" },
          { createdAt: t(5), entityType: "subOrder", entityId: "s1", action: "assigned", metadata: { traderId: "tb", mode: "manual" }, userRole: "ADMIN", userName: "Admin", traderId: "tb", traderName: "B" },
          { createdAt: t(5), entityType: "subOrder", entityId: "s1", action: "reassigned", metadata: { fromTraderId: "ta", toTraderId: "tb", reason: "closer" }, userRole: "ADMIN", userName: "Admin" },
        ],
      })
    );
    const moves = res.events.filter((e) => e.kind.startsWith("SUB_ORDER_") && e.kind !== "SUB_ORDER_CREATED");
    expect(moves.map((e) => e.kind)).toEqual(["SUB_ORDER_ASSIGNED", "SUB_ORDER_REASSIGNED"]);
    expect(moves[0].actor.kind).toBe("SYSTEM");
    expect(moves[1]).toMatchObject({ fromTraderName: "A", toTraderName: "B", reason: "closer", actor: { kind: "ADMIN" } });
    expect(res.journeys.subOrders[0].path.map((p) => p.traderName)).toEqual([undefined, "A", "B"]);
  });

  it("returns the sub-order to CONFIRMED with no trader when the admin unassigns", () => {
    const res = buildOrderTimeline(
      base({
        logs: [
          { createdAt: t(2), entityType: "sub_order", entityId: "s1", action: "assigned", metadata: {}, traderId: "ta", traderName: "A" },
          { createdAt: t(3), entityType: "subOrder", entityId: "s1", action: "unassigned", metadata: { reason: "no answer" }, userRole: "ADMIN" },
          { createdAt: t(4), entityType: "subOrder", entityId: "s1", action: "status_changed", metadata: { oldStatus: "CONFIRMED", newStatus: "CANCELLED" }, userRole: "ADMIN" },
        ],
      })
    );
    expect(res.journeys.subOrders[0].path.map((p) => [p.status, p.traderName])).toEqual([
      ["CONFIRMED", undefined],
      ["ASSIGNED", "A"],
      ["CONFIRMED", undefined],
      ["CANCELLED", undefined],
    ]);
  });

  it("builds the order journey from logged status changes without repeats", () => {
    const res = buildOrderTimeline(
      base({
        order: { id: "o1", status: "DELIVERED", createdAt: t(0) },
        logs: [
          { createdAt: t(1), entityType: "order", entityId: "o1", action: "status_changed", metadata: { oldStatus: "PENDING", newStatus: "CONFIRMED" } },
          { createdAt: t(2), entityType: "order", entityId: "o1", action: "status_changed", metadata: { oldStatus: "CONFIRMED", newStatus: "CONFIRMED" } },
          { createdAt: t(3), entityType: "order", entityId: "o1", action: "status_changed", metadata: { oldStatus: "CONFIRMED", newStatus: "DELIVERED" } },
        ],
      })
    );
    expect(res.journeys.order).toEqual(["PENDING", "CONFIRMED", "DELIVERED"]);
  });
});
