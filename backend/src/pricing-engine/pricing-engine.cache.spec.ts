import { PricingEngineService } from "./pricing-engine.service";

/**
 * Catalogue pricing cost per item, not per page.
 *
 * getItemPrice read four SystemSetting rows on EVERY call, and
 * ClientItemsService calls it once per item in a Promise.all over the page. A
 * 60-item catalogue page therefore issued ~300 queries, on every request, with
 * no caching — on the highest-traffic and most SEO-critical endpoint in the
 * app. Signed-in shoppers paid an extra order.count per item on top, feeding a
 * `demandScore` that calculatePrice never read.
 */
describe("PricingEngineService settings caching", () => {
  let service: PricingEngineService;
  let prisma: any;

  const listing = {
    supplierId: "sup-1",
    supplierPrice: 1000,
    stock: 5,
    reservedStock: 0,
    leadTimeDays: 3,
    supplier: { isActive: true, isVerified: true },
  };

  beforeEach(() => {
    prisma = {
      systemSetting: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      supplierListing: { findMany: jest.fn().mockResolvedValue([listing]) },
      order: { count: jest.fn().mockResolvedValue(3) },
    };
    service = new PricingEngineService(prisma);
  });

  it("reads the commission settings once across a whole page of items", async () => {
    for (let i = 0; i < 20; i++) {
      await service.getItemPrice(`item-${i}`);
    }

    // Without caching this was 4 reads per item (80). One pass is enough.
    expect(prisma.systemSetting.findUnique.mock.calls.length).toBeLessThanOrEqual(4);
    // Listings are per-item data and must still be fetched each time.
    expect(prisma.supplierListing.findMany).toHaveBeenCalledTimes(20);
  });

  it("never counts a shopper's orders — nothing consumes it", async () => {
    await service.getItemPrice("item-1", "customer-1");

    expect(prisma.order.count).not.toHaveBeenCalled();
  });

  it("still prices correctly from the cached settings", async () => {
    const first = await service.getItemPrice("item-1");
    const second = await service.getItemPrice("item-2");

    expect(second.finalPrice).toBe(first.finalPrice);
    expect(first.finalPrice).toBeGreaterThan(1000);
  });

  it("picks settings back up after the cache window", async () => {
    await service.getItemPrice("item-1");
    const afterFirst = prisma.systemSetting.findUnique.mock.calls.length;

    (service as any).settingsCacheExpiresAt = 0; // simulate expiry
    await service.getItemPrice("item-2");

    expect(prisma.systemSetting.findUnique.mock.calls.length).toBeGreaterThan(
      afterFirst,
    );
  });
});
