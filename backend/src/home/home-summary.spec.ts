import { bestFullOffer, linesProgress, offerStats, providerOrigin, traderFilters, waitingForRequester } from './home-summary';

const now = new Date('2026-12-06T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe('home summary helpers', () => {
  it('bestFullOffer: cheapest offer that prices every line; bestCoverage = most lines one offer prices', () => {
    const li = (...lines: number[]) => lines.map((line) => ({ line, unitPrice: 1, quantity: 1, subtotal: 1 }));
    const offers = [
      { minPrice: 500, currency: 'EGP', lineItems: li(1, 2) }, // cheapest, but partial
      { minPrice: 1200, currency: 'EGP', lineItems: li(1, 2, 3) },
      { minPrice: 900, currency: 'EGP', lineItems: li(3, 2, 1, 1) }, // full (duplicate line counted once)
    ];
    expect(bestFullOffer(3, offers)).toEqual({ bestTotal: 900, bestTotalCurrency: 'EGP', bestCoverage: { pricedLines: 3, lineCount: 3, coveragePct: 100 } });
    expect(bestFullOffer(3, offers.slice(0, 1))).toEqual({ bestTotal: null, bestTotalCurrency: null, bestCoverage: { pricedLines: 2, lineCount: 3, coveragePct: 67 } });
    expect(bestFullOffer(3, [])).toEqual({ bestTotal: null, bestTotalCurrency: null, bestCoverage: null });
    // One-line request: an options offer covers it.
    expect(bestFullOffer(1, [{ minPrice: 70, currency: 'SAR', lineItems: null }]).bestTotal).toBe(70);
  });

  it('offerStats: counts, new in the last 24 h, best price and latest', () => {
    const s = offerStats(
      [
        { createdAt: hoursAgo(2), minPrice: '4300.000', currency: 'EGP', contacted: false },
        { createdAt: hoursAgo(30), minPrice: 4150, currency: 'EGP', contacted: true },
        { createdAt: hoursAgo(1), minPrice: 4700, currency: 'EGP', contacted: false },
      ],
      now,
    );
    expect(s).toEqual({ offersCount: 3, newOffersCount: 2, contactedCount: 1, bestPrice: 4150, currency: 'EGP', latestOfferAt: hoursAgo(1) });
    expect(offerStats([], now)).toEqual({ offersCount: 0, newOffersCount: 0, contactedCount: 0, bestPrice: null, currency: null, latestOfferAt: null });
  });

  it('waitingForRequester: offers and no contact yet', () => {
    const o = (contacted: boolean) => ({ createdAt: now, minPrice: 1, currency: 'EGP', contacted });
    expect(waitingForRequester([o(false), o(false)])).toBe(true);
    expect(waitingForRequester([o(false), o(true)])).toBe(false);
    expect(waitingForRequester([])).toBe(false);
  });

  it('linesProgress: union of priced lines across offers', () => {
    const li = (...lines: number[]) => lines.map((line) => ({ line, unitPrice: 1, quantity: 1, subtotal: 1 }));
    expect(linesProgress(12, [{ lineItems: li(1, 2, 3) }, { lineItems: li(3, 4, 5, 6, 7) }])).toEqual({ pricedLines: 7, lineCount: 12, progressPct: 58 });
    expect(linesProgress(5, [{ lineItems: li(1, 9) }])).toEqual({ pricedLines: 1, lineCount: 5, progressPct: 20 });
    expect(linesProgress(1, [{ lineItems: null }])).toEqual({ pricedLines: 1, lineCount: 1, progressPct: 100 });
    expect(linesProgress(4, [])).toEqual({ pricedLines: 0, lineCount: 4, progressPct: 0 });
  });

  it('providerOrigin: default address, else the single covered region, else null', () => {
    expect(providerOrigin({ defaultAddressRegionId: 'a', coversWholeCountry: false, providerRegionIds: ['b'] })).toBe('a');
    expect(providerOrigin({ defaultAddressRegionId: null, coversWholeCountry: false, providerRegionIds: ['b'] })).toBe('b');
    expect(providerOrigin({ defaultAddressRegionId: null, coversWholeCountry: false, providerRegionIds: ['b', 'c'] })).toBeNull();
    expect(providerOrigin({ defaultAddressRegionId: null, coversWholeCountry: true, providerRegionIds: ['b'] })).toBeNull();
  });

  it('traderFilters: open work per chip, null for a missing capability', () => {
    const c = (NEW: number, ACTIVE: number) => ({ NEW, ACTIVE, DONE: 9, CLOSED: 9 });
    expect(traderFilters({ PART_REQUEST: c(5, 2), PART_ORDER: c(3, 1), TENDER: c(0, 1) })).toEqual({
      all: 12,
      awaitingPrice: 5,
      partRequests: 7,
      storeOrders: 4,
      tenders: 1,
      cabinOrders: null,
    });
    expect(traderFilters({ CABIN_ORDER: c(2, 1) })).toEqual({ all: 3, awaitingPrice: null, partRequests: null, storeOrders: null, tenders: null, cabinOrders: 3 });
  });
});
