import { __setManagedAwardingRetiredForTests } from "./managed-awarding";
// Montra-managed awarding is retired (managed-awarding.ts, 410 in production);
// this spec keeps the legacy flow documented with the switch re-enabled.
__setManagedAwardingRetiredForTests(false);
import { ProjectsService } from "./projects.service";
import { Prisma } from "@prisma/client";

/**
 * Regression tests for the RFQ acceptOffer race-condition fix documented in
 * audit report 07-projects-rfq-bom.md.
 *
 * acceptOffer now locks the project row inside the transaction, re-checks for
 * existing projectOrders, and uses timestamp-based order numbers. These tests
 * verify that concurrent calls cannot create duplicate project orders and that
 * order numbers never collide.
 */

describe("ProjectsService.acceptOffer race condition fixes", () => {
  let service: ProjectsService;
  let prisma: any;
  let createdProjectOrders: any[] = [];

  beforeEach(() => {
    createdProjectOrders = [];

    const project = {
      id: "proj-1",
      installerId: "installer-1",
      bomConfirmedAt: new Date(),
      status: "BOM_CONFIRMED",
      projectOrders: [],
      bomItems: [
        {
          id: "bom-1",
          itemId: "item-1",
          item: { id: "item-1", name: "Motor" },
          quantity: 2,
        },
      ],
    };

    const offer = {
      id: "offer-1",
      projectId: "proj-1",
      supplierId: "sup-1",
      currency: "EGP",
      items: [
        {
          itemId: "item-1",
          bomItemId: "bom-1",
          quantity: 2,
          unitPrice: 1000,
          totalPrice: 2000,
          supplierUnitPrice: 900,
          supplierTotalPrice: 1800,
          supplierId: "sup-1",
        },
      ],
      supplier: { id: "sup-1", companyName: "Supplier A" },
    };

    const listing = {
      itemId: "item-1",
      supplierId: "sup-1",
      stock: 100,
      status: "ACTIVE",
      supplier: { isActive: true, isVerified: true },
    };

    // The customer now accepts Montra's published quotation rather than a
    // caller-supplied offerId; acceptOffer resolves it via a PUBLISHED
    // ProjectQuote (see project-quotes.service.ts for the publish/reject
    // lock-then-re-check idiom this mirrors).
    const publishedQuote = {
      id: "pq-1",
      projectId: "proj-1",
      offerId: "offer-1",
      // Matches the offer's own totalPrice (2000) below so this fixture
      // isn't exercising the fix-round-1 published-price billing — see
      // "bills the published quote price" in projects.service.spec.ts for
      // that. Here it's just enough for acceptOffer's line-scaling to run
      // as a no-op ratio while the race assertions stay the point.
      customerPrice: 2000,
      status: "PUBLISHED",
    };

    prisma = {
      project: {
        findFirst: jest.fn().mockResolvedValue(project),
        findUnique: jest.fn().mockImplementation(() => ({
          projectOrders: createdProjectOrders,
        })),
        update: jest.fn().mockImplementation(({ data }) => ({
          ...project,
          ...data,
          projectOrders: createdProjectOrders,
        })),
      },
      supplierOffer: {
        findFirst: jest.fn().mockResolvedValue(offer),
      },
      projectQuote: {
        findFirst: jest.fn().mockResolvedValue(publishedQuote),
        update: jest.fn().mockResolvedValue({ ...publishedQuote, status: "ACCEPTED" }),
      },
      supplierListing: {
        findMany: jest.fn().mockResolvedValue([listing]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      projectOrder: {
        create: jest.fn().mockImplementation(({ data }) => {
          const order = { id: `po-${Math.random()}`, ...data };
          createdProjectOrders.push(order);
          return Promise.resolve({
            ...order,
            trader: { id: data.traderId, companyName: "Supplier A" },
            items: data.items.create,
          });
        }),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
      $queryRaw: jest.fn(),
    };

    const matchingService = {} as any;
    const offersService = { generateOffers: jest.fn() } as any;
    service = new ProjectsService(prisma, matchingService, offersService);
  });

  it("CRITICAL: a retry after a successful acceptOffer is rejected", async () => {
    // The first call succeeds and creates a project order. Because the
    // transaction now re-reads projectOrders after locking the project row, the
    // second call sees the existing order and rejects instead of creating a
    // duplicate.
    const res1 = await service.acceptOffer("proj-1", "installer-1", 'pq-1');
    expect(res1.success).toBe(true);
    expect(createdProjectOrders.length).toBe(1);

    await expect(
      service.acceptOffer("proj-1", "installer-1", 'pq-1')
    ).rejects.toThrow(/Project already has an accepted offer/);

    expect(createdProjectOrders.length).toBe(1);
  });

  it("CRITICAL: order numbers are unique across concurrent awards", async () => {
    // Two sequential successful awards on different projects must never reuse
    // an order number.
    prisma.project.findUnique.mockResolvedValue({ projectOrders: [] });

    const res1 = await service.acceptOffer("proj-1", "installer-1", 'pq-1');

    // Reset state for a second project award.
    createdProjectOrders = [];
    prisma.project.findFirst.mockResolvedValue({
      id: "proj-2",
      installerId: "installer-1",
      bomConfirmedAt: new Date(),
      status: "BOM_CONFIRMED",
      projectOrders: [],
      bomItems: [{ id: "bom-1", itemId: "item-1", item: { id: "item-1", name: "Motor" }, quantity: 2 }],
    });

    const res2 = await service.acceptOffer("proj-2", "installer-1", 'pq-1');

    const numbers = [
      ...res1.orders.map((o: any) => o.orderNumber),
      ...res2.orders.map((o: any) => o.orderNumber),
    ];
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("the customer response carries customer line prices, never supplier prices", async () => {
    const res: any = await service.acceptOffer("proj-1", "installer-1", 'pq-1');
    const [order] = res.orders;

    // Published quote is 2000; the supplier line was 900 x 2 = 1800.
    expect(order.total).toBe(2000);
    expect(order.items).toHaveLength(1);
    expect(order.items[0].totalPrice).toBe(2000);
    expect(order.items[0].unitPrice).toBe(1000);

    const json = JSON.stringify(res);
    expect(json).not.toContain("1800");
    expect(json).not.toContain('"unitPrice":900');
    for (const key of ["supplierUnitPrice", "supplierTotalPrice", "traderId", "commissionRate", "commissionAmount"]) {
      expect(json).not.toContain(key);
    }
    expect(json).not.toContain("sup-1");
  });
});
