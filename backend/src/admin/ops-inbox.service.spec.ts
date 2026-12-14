import { OPS_INBOX_SOURCES, OpsInboxService, ageFieldIsNullable, ageHours } from "./ops-inbox.service";

const NOW = new Date("2026-12-03T12:00:00Z");

function makePrisma(counts: Record<string, number>, oldest: Record<string, Date>, failing: string[] = []) {
  const prisma: any = {};
  for (const s of OPS_INBOX_SOURCES) {
    prisma[s.model] = {
      count: jest.fn(async () => {
        if (failing.includes(s.key)) throw new Error("db down");
        return counts[s.key] ?? 0;
      }),
      findFirst: jest.fn(async () => (oldest[s.key] ? { [s.ageField]: oldest[s.key] } : null)),
    };
  }
  return prisma;
}

describe("receipt queues for chat invoices and instant-job payments", () => {
  const by = (k: string) => OPS_INBOX_SOURCES.find((s) => s.key === k)!;
  it("counts a market invoice awaiting confirmation and a JOB_PAYMENT receipt on their own queues, not on platformCharges", () => {
    expect(by("marketPayments").model).toBe("marketInvoice");
    expect(by("marketPayments").where).toEqual({ status: "AWAITING_CONFIRMATION" });
    expect(by("jobPayments").where).toEqual({ status: "RECEIPT_SUBMITTED", kind: "JOB_PAYMENT" });
    expect(by("platformCharges").where).toEqual({ status: "RECEIPT_SUBMITTED", kind: { notIn: ["MARKET_INVOICE", "JOB_PAYMENT"] } });
  });
});

describe("OpsInboxService", () => {
  it("covers every receipt type, verification, partner applications, the three report queues and used listings", () => {
    const keys = OPS_INBOX_SOURCES.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of [
      "orderDeposits", "cabinDeposits", "commissionPayments", "tenderPayments", "providerSubscriptions",
      "customerVerifications", "partnerApplications",
      "marketReports", "serviceReports", "usedReports", "usedListings",
      "pendingReview", "itemRequests", "returns", "supportTickets", "serviceRequests",
      "marketPayments", "jobPayments",
    ]) {
      expect(keys).toContain(k);
    }
  });

  it("returns count and oldest-waiting age per source", async () => {
    const prisma = makePrisma(
      { partnerApplications: 3, usedReports: 1 },
      { partnerApplications: new Date("2026-12-01T12:00:00Z"), usedReports: new Date("2026-12-03T11:30:00Z") },
    );
    const { items, generatedAt } = await new OpsInboxService(prisma).getInbox(NOW);
    expect(generatedAt).toBe(NOW);
    expect(items).toHaveLength(OPS_INBOX_SOURCES.length);
    const pa = items.find((i) => i.key === "partnerApplications")!;
    expect(pa).toMatchObject({ group: "verification", count: 3, oldestAgeHours: 48 });
    expect(items.find((i) => i.key === "usedReports")).toMatchObject({ group: "reports", count: 1, oldestAgeHours: 0 });
  });

  it("a clear queue has count 0 and no age, even if a stray row is returned", async () => {
    const prisma = makePrisma({}, { tenderPayments: new Date("2026-11-01T00:00:00Z") });
    const { items } = await new OpsInboxService(prisma).getInbox(NOW);
    expect(items.find((i) => i.key === "tenderPayments")).toMatchObject({ count: 0, oldestAt: null, oldestAgeHours: null });
  });

  it("filters only rows an admin can act on (open reports, receipts submitted, pending review)", () => {
    const by = (k: string) => OPS_INBOX_SOURCES.find((s) => s.key === k)!;
    expect(by("marketReports").where).toEqual({ status: "OPEN" });
    expect(by("providerSubscriptions").where).toEqual({ status: "RECEIPT_SUBMITTED" });
    expect(by("tenderPayments").where).toEqual({ status: "RECEIPT_SUBMITTED" });
    expect(by("usedListings").where).toEqual({ status: "PENDING_REVIEW" });
    expect(by("partnerApplications").where).toEqual({ status: { in: ["NEW", "CONTACTED"] } });
  });

  it("surfaces stuck fulfilment and disputes: escalated cabins, unsourced or failed sub-orders, cabin and visit disputes", () => {
    const by = (k: string) => OPS_INBOX_SOURCES.find((s) => s.key === k)!;
    expect(by("cabinDisputes")).toMatchObject({ model: "cabinOrder", group: "disputes", ageField: "disputeOpenedAt" });
    expect(by("cabinDisputes").where).toEqual({ disputeOpenedAt: { not: null }, depositStatus: "CONFIRMED" });
    expect(by("cabinEscalated")).toMatchObject({ model: "cabinOrder", group: "fulfilment", ageField: "escalatedAt" });
    expect(by("cabinEscalated").where).toMatchObject({ assignmentState: "ESCALATED" });
    expect(by("subOrdersNeedSourcing").where).toMatchObject({ status: "CONFIRMED", traderId: null });
    expect(by("subOrdersDeliveryFailed")).toMatchObject({ model: "subOrder", ageField: "deliveryFailedAt" });
    expect(by("subOrdersDeliveryFailed").where).toEqual({ status: "DELIVERY_FAILED" });
    expect(by("instantJobDisputes")).toMatchObject({ model: "serviceJobAssignment", group: "disputes", ageField: "disputedAt" });
    expect(by("instantJobDisputes").where).toEqual({ state: "DISPUTED" });
    expect(by("contractVisitDisputes")).toMatchObject({ model: "serviceContractVisit", group: "disputes" });
    expect(by("contractVisitDisputes").where).toEqual({ status: "DISPUTED" });
  });

  it("drops a failing source instead of failing the whole inbox", async () => {
    const prisma = makePrisma({ usedListings: 2 }, {}, ["serviceReports"]);
    const { items } = await new OpsInboxService(prisma).getInbox(NOW);
    expect(items.map((i) => i.key)).not.toContain("serviceReports");
    expect(items).toHaveLength(OPS_INBOX_SOURCES.length - 1);
    expect(items.find((i) => i.key === "usedListings")!.count).toBe(2);
  });

  it("ageHours floors to whole hours and never goes negative", () => {
    expect(ageHours(null, NOW)).toBeNull();
    expect(ageHours(new Date("2026-12-03T09:59:00Z"), NOW)).toBe(2);
    expect(ageHours(new Date("2026-12-03T13:00:00Z"), NOW)).toBe(0);
  });
});

describe("ops inbox age fields (Prisma 5 refuses `not: null` on a required column)", () => {
  it("knows which age fields are nullable", () => {
    expect(ageFieldIsNullable("tenderPayment", "createdAt")).toBe(false);
    expect(ageFieldIsNullable("marketSubscription", "updatedAt")).toBe(false);
    expect(ageFieldIsNullable("order", "paymentReceiptAt")).toBe(true);
    expect(ageFieldIsNullable("cabinOrder", "escalatedAt")).toBe(true);
  });

  it("every source names a real model and a real age field", () => {
    const { Prisma } = require("@prisma/client");
    for (const s of OPS_INBOX_SOURCES) {
      const m = Prisma.dmmf.datamodel.models.find((x: any) => x.name.charAt(0).toLowerCase() + x.name.slice(1) === s.model);
      expect(m).toBeDefined();
      expect(m.fields.some((f: any) => f.name === s.ageField)).toBe(true);
    }
  });

  it("only a nullable age field gets the not-null filter", async () => {
    const calls: Record<string, any> = {};
    const prisma: any = {};
    for (const s of OPS_INBOX_SOURCES) {
      prisma[s.model] = { count: async () => 1, findFirst: async (a: any) => ((calls[s.key] = a), { [s.ageField]: NOW }) };
    }
    await new OpsInboxService(prisma).getInbox(NOW);
    expect(calls.tenderPayments.where).toEqual({ status: "RECEIPT_SUBMITTED" });
    expect(calls.orderDeposits.where.paymentReceiptAt).toEqual({ not: null });
  });
});
