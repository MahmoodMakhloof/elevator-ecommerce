import { PricingEngineService } from "./pricing-engine.service";

/**
 * One mistyped listing must not reprice an item for the whole marketplace.
 *
 * The customer price is floored at `maxSupplierPrice × (1 + minMargin)` — the
 * MOST EXPENSIVE listing, not the one actually selected. That is deliberate
 * (a refusal by the cheap supplier must stay invisible), but it means a single
 * fat-fingered price — 10,000 where 100 was meant — drags the displayed price
 * of that product up for everyone. The price-deviation guard pauses such a
 * listing on edit, but the FIRST listing on an item has no reference price to
 * deviate from, so nothing catches it.
 */
describe("PricingEngineService outlier listings", () => {
  let service: PricingEngineService;
  let prisma: any;

  const listing = (supplierId: string, supplierPrice: number) => ({
    supplierId,
    supplierPrice,
    stock: 5,
    reservedStock: 0,
    leadTimeDays: 3,
    supplier: { isActive: true, isVerified: true },
  });

  const build = (listings: any[]) => {
    prisma = {
      systemSetting: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
      supplierListing: { findMany: jest.fn().mockResolvedValue(listings) },
      order: { count: jest.fn() },
    };
    service = new PricingEngineService(prisma);
  };

  it("ignores an absurd outlier when building the price floor", async () => {
    build([listing("cheap", 100), listing("typo", 10000)]);

    const result = await service.getItemPrice("item-1");

    // Without the guard the floor was 10,000 × 1.01 — a 100x markup on a
    // 100 EGP part. It should stay anchored near the credible listing.
    expect(result.finalPrice).toBeLessThan(500);
    expect(result.finalPrice).toBeGreaterThan(100);
  });

  it("still floors above a genuinely more expensive competitor", async () => {
    // 100 vs 150 is ordinary spread, not a typo: the floor must still clear
    // the dearer supplier so a refusal by the cheap one stays invisible.
    build([listing("cheap", 100), listing("dearer", 150)]);

    const result = await service.getItemPrice("item-1");

    expect(result.finalPrice).toBeGreaterThan(150);
  });

  it("prices a single listing normally", async () => {
    build([listing("only", 1000)]);

    const result = await service.getItemPrice("item-1");

    expect(result.finalPrice).toBeGreaterThan(1000);
    expect(result.finalPrice).toBeLessThan(1200);
  });
});
