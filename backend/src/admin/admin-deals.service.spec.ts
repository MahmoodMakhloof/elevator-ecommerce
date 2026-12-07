import { AdminDealsService, dealTotals, mergeDeals } from "./admin-deals.service";

const D = (iso: string) => new Date(iso);

function makePrisma() {
  return {
    marketDeal: {
      findMany: jest.fn(async (args: any) => {
        if (args.select?.answeredAt === undefined) {
          // totals query
          return args.where.market === "OPEN"
            ? [{ amount: 100, currency: "EGP" }, { amount: null, currency: null }]
            : [{ amount: 50, currency: "EGP" }];
        }
        return args.where.market === "OPEN"
          ? [{ id: "m1", answeredAt: D("2026-12-05T10:00:00Z"), countryCode: "EG", amount: 100, currency: "EGP", requestId: "r1", traderId: "t1", listingId: null, sellerUserId: null }]
          : [{ id: "u1", answeredAt: D("2026-12-03T10:00:00Z"), countryCode: "EG", amount: 50, currency: "EGP", requestId: null, traderId: null, listingId: "l1", sellerUserId: "s1" }];
      }),
    },
    serviceDeal: {
      findMany: jest.fn(async (args: any) =>
        args.orderBy
          ? [{ id: "s1", answeredAt: D("2026-12-04T10:00:00Z"), createdAt: D("2026-12-01T00:00:00Z"), countryCode: "SA", price: 900, currency: "SAR", jobId: "j1", provider: { id: "p1", displayName: "فني" } }]
          : [{ price: 900, currency: "SAR" }],
      ),
    },
    tender: {
      findMany: jest.fn(async (args: any) =>
        args.orderBy
          ? [{ id: "x1", reference: "TN-1", title: "تركيب", awardedAt: D("2026-12-06T10:00:00Z"), updatedAt: D("2026-12-06T10:00:00Z"), countryCode: "EG", currency: "EGP", awardedBidId: "b1" }]
          : [{ currency: "EGP", awardedBidId: "b1" }],
      ),
    },
    tenderBid: { findMany: jest.fn(async (..._a: any[]) => [{ id: "b1", totalAmount: 250000 }]) },
    traderProfile: { findMany: jest.fn(async (..._a: any[]) => [{ id: "t1", companyName: "مورد" }]) },
    user: { findMany: jest.fn(async (..._a: any[]) => [{ id: "s1", name: "بائع" }]) },
    // The trader's own «هل تمت الصفقة؟» answer (one batched query per page).
    partOffer: {
      findMany: jest.fn(async (..._a: any[]) => [
        { requestId: "r1", traderId: "t1", currency: "EGP", reveals: [{ traderOutcome: "SOLD", traderAmount: "95.000", traderReportedAt: D("2026-12-05T12:00:00Z") }] },
      ]),
    },
  };
}

describe("AdminDealsService (الصفقات المؤكدة)", () => {
  it("merges the four markets newest first with a stable tie-break", () => {
    const a = { market: "MARKET" as const, id: "a", at: D("2026-12-01"), countryCode: null, amount: null, currency: null, counterparty: null, href: null };
    const b = { ...a, market: "USED" as const, id: "b", at: D("2026-12-02") };
    const c = { ...a, market: "TENDERS" as const, id: "c", at: D("2026-12-01") };
    expect(mergeDeals([[a], [b, c]]).map((r) => r.id)).toEqual(["b", "a", "c"]);
  });

  it("totals count every deal but only add amounts that were given, per currency", () => {
    const t = dealTotals([
      { market: "MARKET", amount: 10.5, currency: "EGP" },
      { market: "MARKET", amount: null, currency: null },
      { market: "MARKET", amount: 4.5, currency: "EGP" },
      { market: "SERVICES", amount: 3, currency: "SAR" },
    ]);
    expect(t.MARKET).toEqual({ count: 3, withAmount: 2, amounts: { EGP: 15 } });
    expect(t.SERVICES).toEqual({ count: 1, withAmount: 1, amounts: { SAR: 3 } });
    expect(t.TENDERS).toEqual({ count: 0, withAmount: 0, amounts: {} });
  });

  it("lists bought / hired / awarded deals across markets with counterparties and admin links", async () => {
    const prisma = makePrisma();
    const out = await new AdminDealsService(prisma as any).list({ page: 1, limit: 10 });
    expect(out.items.map((i) => i.market)).toEqual(["TENDERS", "MARKET", "SERVICES", "USED"]);
    expect(out.items[0]).toMatchObject({ amount: 250000, currency: "EGP", href: "/dashboard/tenders/x1" });
    expect(out.items[1]).toMatchObject({ counterparty: "مورد", href: "/dashboard/part-requests/r1" });
    expect(out.items[3]).toMatchObject({ counterparty: "بائع", href: "/dashboard/used-market/l1" });
    expect(out.total).toBe(5);
    expect(out.totals.MARKET).toEqual({ count: 2, withAmount: 1, amounts: { EGP: 100 } });
    const openWhere = prisma.marketDeal.findMany.mock.calls[0][0].where;
    expect(openWhere).toEqual({ market: "OPEN", outcome: "BOUGHT" });
    expect(prisma.serviceDeal.findMany.mock.calls[0][0].where).toEqual({ answer: "HIRED" });
  });

  it("MARKET rows carry the trader's own deal report (one query for the page); other markets do not", async () => {
    const prisma = makePrisma();
    const out = await new AdminDealsService(prisma as any).list({ page: 1, limit: 10 });
    const market = out.items.find((i) => i.market === "MARKET")!;
    expect(market.traderReport).toEqual({ outcome: "SOLD", amount: 95, currency: "EGP", reportedAt: D("2026-12-05T12:00:00Z") });
    expect("traderReport" in out.items.find((i) => i.market === "USED")!).toBe(false);
    expect(prisma.partOffer.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.partOffer.findMany.mock.calls[0][0].where).toMatchObject({ requestId: { in: ["r1"] }, traderId: { in: ["t1"] } });
    // Not answered by the trader: null.
    prisma.partOffer.findMany.mockResolvedValueOnce([]);
    const again = await new AdminDealsService(prisma as any).list({ market: "MARKET" });
    expect(again.items[0].traderReport).toBeNull();
  });

  it("one market only: the other sources are not queried", async () => {
    const prisma = makePrisma();
    const out = await new AdminDealsService(prisma as any).list({ market: "SERVICES", countryCode: "SA" });
    expect(out.items.map((i) => i.market)).toEqual(["SERVICES"]);
    expect(prisma.marketDeal.findMany).toHaveBeenCalledTimes(0);
    expect(prisma.tender.findMany).toHaveBeenCalledTimes(0);
    expect(prisma.serviceDeal.findMany.mock.calls[0][0].where).toEqual({ answer: "HIRED", countryCode: "SA" });
  });
});
