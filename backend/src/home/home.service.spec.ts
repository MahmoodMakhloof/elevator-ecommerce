import { HomeService } from './home.service';
import { BusinessInboxService, COUNTS_CONCURRENCY, KIND_COUNTS_TTL_MS, runLimited } from '../business/business-inbox.service';
import { traderFilters } from './home-summary';

const now = new Date('2026-12-06T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

const offer = (h: number, price: number, contacted = false, lineItems: unknown = null) => ({
  createdAt: hoursAgo(h),
  minPrice: price,
  currency: 'EGP',
  lineItems,
  reveals: contacted ? [{ id: 'rv' }] : [],
});

const requests = [
  { id: 'r1', reference: 'PR-1', title: 'كارت كنترول', lineCount: 1, images: ['/uploads/1-a.jpg'], expiresAt: hoursAgo(-20), createdAt: hoursAgo(6), offers: [offer(2, 4300), offer(1, 4150)] },
  { id: 'r2', reference: 'PR-2', title: 'باب', lineCount: 1, images: null, expiresAt: hoursAgo(-20), createdAt: hoursAgo(30), offers: [offer(28, 900, true)] },
  {
    id: 'r3', reference: 'PR-3', title: 'برج النخيل', lineCount: 4, images: null, expiresAt: hoursAgo(-20), createdAt: hoursAgo(40),
    offers: [offer(30, 10000, false, [{ line: 1, unitPrice: 1, quantity: 1, subtotal: 1 }, { line: 2, unitPrice: 1, quantity: 1, subtotal: 1 }])],
  },
  { id: 'r4', reference: 'PR-4', title: 'بدون عروض', lineCount: 1, images: [], expiresAt: hoursAgo(-20), createdAt: hoursAgo(1), offers: [] },
];

function prismaFor(extra: Record<string, unknown> = {}) {
  return {
    // KPIs come from count() over ALL open requests (more than the 50-row list scan).
    partRequest: {
      findMany: jest.fn(async () => requests),
      count: jest.fn(async ({ where }: any) => (where.NOT ? 12 : 60)),
    },
    partOffer: { count: jest.fn(async ({ where }: any) => (where.createdAt ? 9 : 130)) },
    serviceProviderProfile: { findUnique: jest.fn(async () => null) },
    tender: { count: jest.fn(async () => 0), findFirst: jest.fn(async () => null) },
    ...extra,
  } as any;
}

describe('HomeService.technician', () => {
  it('counts open requests, offers, new offers and lists the ones waiting for me (latest offer first)', async () => {
    const prisma = prismaFor();
    const out: any = await new HomeService(prisma).technician('u1', now);
    expect(out.requests).toEqual({ openRequests: 60, waitingForYou: 12, offers: 130, newOffers: 9 });
    // «ينتظرك»: some visible active offer, none of them contacted by me.
    const waitingWhere = prisma.partRequest.count.mock.calls.map((c: any[]) => c[0].where).find((w: any) => w.NOT);
    expect(waitingWhere).toEqual({
      userId: 'u1', status: 'OPEN', expiresAt: { gt: now },
      offers: { some: { status: 'ACTIVE', hiddenAt: null } },
      NOT: { offers: { some: { status: 'ACTIVE', hiddenAt: null, reveals: { some: { userId: 'u1' } } } } },
    });
    const newWhere = prisma.partOffer.count.mock.calls.map((c: any[]) => c[0].where).find((w: any) => w.createdAt);
    expect(newWhere.createdAt).toEqual({ gt: hoursAgo(24) });
    expect(out.waitingForYou.map((r: any) => r.id)).toEqual(['r1', 'r3']);
    expect(out.waitingForYou[0]).toMatchObject({ offersCount: 2, newOffersCount: 2, bestPrice: 4150, currency: 'EGP', image: '/uploads/1-a.jpg' });
    expect(out.nearbyJobs).toBeNull();
  });

  it('nearby jobs: distances from the default address region, nearest first, offered/seen flags', async () => {
    const job = (id: string, regionId: string | null, h: number, offered = false) => ({
      seenAt: offered ? hoursAgo(h) : null,
      job: {
        id, reference: id, title: id, urgent: false, regionId, city: null, createdAt: hoursAgo(h), expiresAt: hoursAgo(-48),
        category: { id: 'c', nameAr: 'صيانة', nameEn: 'Maintenance' }, offers: offered ? [{ id: 'o' }] : [],
      },
    });
    const prisma = prismaFor({
      serviceProviderProfile: { findUnique: jest.fn(async () => ({ id: 'p1', acceptingJobs: true, coversWholeCountry: false, regions: [{ regionId: 'giza' }, { regionId: 'alex' }] })) },
      address: { findFirst: jest.fn(async () => ({ regionId: 'cairo' })) },
      serviceJobDispatch: { findMany: jest.fn(async () => [job('far', 'alex', 1), job('near', 'giza', 3, true), job('unknown', null, 0)]) },
      region: {
        findMany: jest.fn(async () => [
          { id: 'cairo', latitude: 30.0444, longitude: 31.2357 },
          { id: 'giza', latitude: 30.0131, longitude: 31.2089 },
          { id: 'alex', latitude: 31.2001, longitude: 29.9187 },
        ]),
        findUnique: jest.fn(async () => ({ id: 'cairo', nameAr: 'القاهرة', nameEn: 'Cairo' })),
      },
    });
    const out: any = await new HomeService(prisma).nearbyJobs('u1', now);
    expect(out.origin.nameEn).toBe('Cairo');
    expect(out.items.map((i: any) => [i.id, i.distanceKm])).toEqual([['near', 4], ['far', out.items[1].distanceKm], ['unknown', null]]);
    expect(out.items[1].distanceKm).toBeGreaterThan(170);
    expect(out.items[0]).toMatchObject({ offered: true, seen: true });
    expect(out.items[0].offers).toBeUndefined();
  });
});

describe('HomeService.company', () => {
  it('KPIs, multi-line request progress and the open tender (team null)', async () => {
    const prisma = prismaFor({
      tender: {
        count: jest.fn(async () => 1),
        findFirst: jest.fn(async () => ({
          id: 't1', reference: 'TN-1', title: 'توريد 3 مصاعد', status: 'OPEN', deadline: hoursAgo(-48),
          participants: [{ id: 'a' }, { id: 'b' }], bids: [{ id: 'x' }],
        })),
      },
    });
    const out: any = await new HomeService(prisma).company('u1', now);
    expect(out.kpis).toEqual({ openRequests: 60, waitingForYou: 12, offers: 130, newOffers: 9, openTenders: 1 });
    expect(out.projectRequests).toHaveLength(1);
    // The only offer prices 2 of 4 lines: no full-coverage total yet.
    expect(out.projectRequests[0]).toMatchObject({
      id: 'r3', lineCount: 4, pricedLines: 2, progressPct: 50, offersCount: 1,
      bestTotal: null, bestTotalCurrency: null, bestCoverage: { pricedLines: 2, lineCount: 4, coveragePct: 50 },
    });
    expect(out.openTender).toEqual({ id: 't1', reference: 'TN-1', title: 'توريد 3 مصاعد', status: 'OPEN', deadline: hoursAgo(-48), participantsCount: 2, bidsCount: 1 });
    expect(out.team).toBeNull();
  });
});

describe('BusinessInboxService.countsByKind', () => {
  const fakePrisma = () => {
    const calls: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const track = async <T>(name: string, v: T): Promise<T> => {
      calls.push(name);
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return v;
    };
    const bucketOf = (where: any): string => JSON.stringify(where);
    const prisma: any = {
      subOrder: {
        groupBy: jest.fn((args: any) =>
          track('subOrder.groupBy', [
            { status: 'PENDING', _count: { _all: 2 } },
            { status: 'SHIPPED', _count: { _all: 3 } },
            { status: 'DELIVERED', _count: { _all: 4 } },
            { status: 'CANCELLED', _count: { _all: 1 } },
          ]).then((v) => (args.where.traderId === 'b1' ? v : [])),
        ),
      },
      partRequestDispatch: {
        count: jest.fn(({ where }: any) => {
          const st = where.request?.status;
          const n = st === 'OPEN' && where.request.offers?.none ? 5 : st === 'OPEN' ? 2 : st === 'CLOSED' ? 7 : 1;
          return track('partRequestDispatch.count ' + bucketOf(where).length, n);
        }),
      },
      cabinOrderAssignment: {
        count: jest.fn(({ where }: any) => track('cabinOrderAssignment.count', where.status === 'PENDING' ? 3 : 0)),
      },
      tenderParticipant: {
        count: jest.fn(({ where }: any) => track('tenderParticipant.count', where.tender.status?.in?.includes('OPEN') ? 1 : 0)),
      },
    };
    return { prisma, calls, maxInFlight: () => maxInFlight };
  };

  it('supplier: counts via groupBy/count (not the list), limited concurrency, response shape kept', async () => {
    const f = fakePrisma();
    const svc = new BusinessInboxService(f.prisma);
    const listSpy = jest.fn();
    (svc as any).list = listSpy;
    const out: any = await svc.countsByKind('b1', { supplier: true, cabinManufacturer: false });
    expect(Object.keys(out).sort()).toEqual(['PART_ORDER', 'PART_REQUEST', 'TENDER']);
    expect(out.PART_ORDER).toEqual({ NEW: 2, ACTIVE: 3, DONE: 4, CLOSED: 1 });
    expect(out.PART_REQUEST).toEqual({ NEW: 5, ACTIVE: 2, DONE: 7, CLOSED: 1 });
    expect(out.TENDER).toEqual({ NEW: 0, ACTIVE: 1, DONE: 0, CLOSED: 0 });
    expect(listSpy).toHaveBeenCalledTimes(0);
    expect(f.calls).toHaveLength(1 + 4 + 4);
    expect(f.maxInFlight()).toBeLessThanOrEqual(COUNTS_CONCURRENCY);
    expect(traderFilters(out)).toEqual({ all: 7 + 5 + 1, awaitingPrice: 5, partRequests: 7, storeOrders: 5, tenders: 1, cabinOrders: null });
  });

  it('cabin manufacturer: CABIN_ORDER and TENDER (cabin requests for quotes) cells; part kinds only with the supplier capability', async () => {
    const f = fakePrisma();
    const svc = new BusinessInboxService(f.prisma);
    const only: any = await svc.countsByKind('b2', { supplier: false, cabinManufacturer: true });
    expect(Object.keys(only).sort()).toEqual(['CABIN_ORDER', 'TENDER']);
    expect(only.CABIN_ORDER).toEqual({ NEW: 3, ACTIVE: 0, DONE: 0, CLOSED: 0 });
    const both: any = await svc.countsByKind('b3', { supplier: true, cabinManufacturer: true });
    expect(Object.keys(both).sort()).toEqual(['CABIN_ORDER', 'PART_ORDER', 'PART_REQUEST', 'TENDER']);
    expect(traderFilters(both).cabinOrders).toBe(3);
  });

  it('cached ~15 s per business (and per capability set); recomputed after the TTL', async () => {
    const f = fakePrisma();
    const svc = new BusinessInboxService(f.prisma);
    const caps = { supplier: true, cabinManufacturer: false };
    const t0 = 1_000_000;
    const a = await svc.countsByKind('b1', caps, t0);
    const n = f.calls.length;
    expect(await svc.countsByKind('b1', caps, t0 + KIND_COUNTS_TTL_MS - 1)).toBe(a);
    expect(f.calls.length).toBe(n);
    await svc.countsByKind('b9', caps, t0 + 1); // another business: its own entry
    expect(f.calls.length).toBe(2 * n);
    await svc.countsByKind('b1', caps, t0 + KIND_COUNTS_TTL_MS);
    expect(f.calls.length).toBe(3 * n);
  });

  it('runLimited never runs more than the limit at once', async () => {
    let live = 0;
    let peak = 0;
    const done: number[] = [];
    const jobs = Array.from({ length: 9 }, (_, i) => async () => {
      live++;
      peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, 1));
      live--;
      done.push(i);
    });
    await runLimited(jobs, 3);
    expect(peak).toBe(3);
    expect(done).toHaveLength(9);
  });
});
