import {
  parseWindow,
  summarizeCabins,
  summarizeProjects,
  summarizeReturns,
  summarizeServices,
  trend,
  type ReturnRow,
  type ServiceRow,
} from "./operations-analytics.service";

const d = (iso: string) => new Date(iso);

describe("operations analytics", () => {
  describe("parseWindow", () => {
    it("accepts the supported windows and defaults everything else to 30", () => {
      expect(parseWindow("7")).toBe(7);
      expect(parseWindow(365)).toBe(365);
      expect(parseWindow(undefined)).toBe(30);
      expect(parseWindow("5000")).toBe(30);
      expect(parseWindow("abc")).toBe(30);
    });
  });

  describe("trend", () => {
    it("reports no change percentage without a baseline, instead of Infinity", () => {
      expect(trend(4, 0).changePct).toBeNull();
      expect(trend(15, 10).changePct).toBe(50);
    });
  });

  describe("summarizeReturns", () => {
    const item = (id: string, nameAr: string, cat: string) => ({
      orderItem: { item: { id, name: id, nameAr, category: { name: cat, nameAr: cat } } },
    });
    const rows: ReturnRow[] = [
      {
        orderId: "o1", status: "COMPLETED", returnType: "EXCHANGE", reason: "المقاس غلط.",
        isShippingError: false, requestedAt: d("2026-09-01T00:00:00Z"), completedAt: d("2026-09-03T00:00:00Z"),
        refundAmount: "100.5", trader: { companyName: "S1" },
        returnItems: [{ quantity: 2, ...item("i1", "باب", "أبواب") }],
      },
      {
        orderId: "o1", status: "REQUESTED", returnType: "REFUND_ONLY", reason: "  المقاس   غلط ",
        isShippingError: true, requestedAt: d("2026-09-02T00:00:00Z"), completedAt: null,
        refundAmount: null, trader: { companyName: "S1" },
        returnItems: [{ quantity: 1, ...item("i2", "كارت", "كروت") }],
      },
      {
        orderId: "o2", status: "REJECTED", returnType: "EXCHANGE", reason: "تالف",
        isShippingError: false, requestedAt: d("2026-09-02T00:00:00Z"), completedAt: null,
        refundAmount: 0, trader: null,
        returnItems: [{ quantity: 1, ...item("i1", "باب", "أبواب") }],
      },
    ];

    it("computes the return rate per order, not per return request", () => {
      // 3 requests but only 2 distinct orders, over 20 delivered orders.
      expect(summarizeReturns(rows, 20, 0).returnRatePct).toBe(10);
    });

    it("groups free-text reasons that differ only in spacing and punctuation", () => {
      const s = summarizeReturns(rows, 20, 0);
      expect(s.topReasons[0]).toEqual({ label: "المقاس غلط", count: 2 });
    });

    it("ranks returned items and categories by quantity", () => {
      const s = summarizeReturns(rows, 20, 0);
      expect(s.topItems[0]).toEqual({ label: "باب", count: 3 });
      expect(s.topCategories[0]).toEqual({ label: "أبواب", count: 3 });
    });

    it("sums refunds, counts shipping errors and open requests, averages resolution", () => {
      const s = summarizeReturns(rows, 20, 0);
      expect(s.refundedAmount).toBe(100.5);
      expect(s.shippingErrors).toBe(1);
      expect(s.open).toBe(1);
      expect(s.avgResolutionHours).toBe(48);
    });

    it("returns a null rate when nothing was delivered", () => {
      expect(summarizeReturns([], 0, 0).returnRatePct).toBeNull();
    });
  });

  describe("summarizeCabins", () => {
    it("excludes cancelled orders from revenue and computes design conversion", () => {
      const s = summarizeCabins(
        [
          { status: "SUBMITTED", model: { name: "M", nameAr: "كلاسيك" } },
          { status: "DRAFT", model: null },
          { status: "DRAFT", model: { name: "M", nameAr: "كلاسيك" } },
          { status: "DRAFT", model: null },
        ],
        [
          { status: "DELIVERED", total: "60000", createdAt: d("2026-09-01T00:00:00Z"), deliveredAt: d("2026-09-11T00:00:00Z") },
          { status: "CANCELLED", total: "90000", createdAt: d("2026-09-01T00:00:00Z"), deliveredAt: null },
        ],
        1,
      );
      expect(s.designToOrderPct).toBe(25);
      expect(s.revenue).toBe(60000);
      expect(s.avgOrderValue).toBe(60000);
      expect(s.cancelled).toBe(1);
      expect(s.avgDeliveryDays).toBe(10);
      expect(s.orders.changePct).toBe(100);
      expect(s.topModels.map((m) => m.label)).toEqual(expect.arrayContaining(["كلاسيك", "تصميم حر"]));
    });
  });

  describe("summarizeServices", () => {
    const base = {
      governorate: "القاهرة", inspectionFee: "300", createdAt: d("2026-09-01T00:00:00Z"), completedAt: null,
    };
    const rows: ServiceRow[] = [
      { ...base, type: "REPAIR", status: "ACCEPTED", paidAt: d("2026-09-01T00:00:00Z"),
        quote: { total: "5000", acceptedAt: d("2026-09-05T00:00:00Z"), declinedAt: null, declineReason: null } },
      { ...base, type: "REPAIR", status: "DECLINED", paidAt: d("2026-09-01T00:00:00Z"),
        quote: { total: "9000", acceptedAt: null, declinedAt: d("2026-09-05T00:00:00Z"), declineReason: "السعر عالي" } },
      { ...base, type: "REPAIR", status: "QUOTED", paidAt: d("2026-09-01T00:00:00Z"),
        quote: { total: "7000", acceptedAt: null, declinedAt: null, declineReason: null } },
      { ...base, type: "NEW_INSTALLATION", status: "PENDING_PAYMENT", paidAt: null, governorate: "الجيزة", quote: null },
    ];

    it("measures acceptance only over answered quotes", () => {
      const s = summarizeServices(rows, 0);
      expect(s.quoted).toBe(3);
      expect(s.quoteAcceptancePct).toBe(50);
      expect(s.acceptedValue).toBe(5000);
    });

    it("reports payment drop-off, fees collected, per-type and per-governorate breakdowns", () => {
      const s = summarizeServices(rows, 0);
      expect(s.paidPct).toBe(75);
      expect(s.inspectionFeesCollected).toBe(900);
      expect(s.byType.find((t) => t.type === "REPAIR")).toEqual({
        type: "REPAIR", requests: 3, quoted: 3, accepted: 1, acceptedValue: 5000,
      });
      expect(s.topGovernorates[0]).toEqual({ label: "القاهرة", count: 3 });
      expect(s.declineReasons).toEqual([{ label: "السعر عالي", count: 1 }]);
    });
  });

  describe("summarizeProjects", () => {
    it("builds a monotonic funnel from created to ordered", () => {
      const created = d("2026-09-01T00:00:00Z");
      const s = summarizeProjects(
        [
          { status: "ORDERED", bomConfirmedAt: d("2026-09-02T00:00:00Z"), elevatorsCount: 2, createdAt: created, _count: { quotes: 1 } },
          { status: "PENDING_QUOTES", bomConfirmedAt: d("2026-09-03T00:00:00Z"), elevatorsCount: 1, createdAt: created, _count: { quotes: 0 } },
          { status: "DRAFT", bomConfirmedAt: null, elevatorsCount: 4, createdAt: created, _count: { quotes: 0 } },
          { status: "DRAFT", bomConfirmedAt: null, elevatorsCount: 1, createdAt: created, _count: { quotes: 0 } },
        ],
        2,
        250000,
      );
      expect(s.funnel.map((f) => f.count)).toEqual([4, 2, 1, 1]);
      expect(s.winRatePct).toBe(25);
      expect(s.elevators).toBe(8);
      expect(s.avgHoursToBom).toBe(36);
      expect(s.total.changePct).toBe(100);
      expect(s.orderedValue).toBe(250000);
    });
  });
});
