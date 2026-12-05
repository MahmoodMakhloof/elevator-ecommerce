import { HomeService } from './home.service';
import { BusinessInboxService } from '../business/business-inbox.service';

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
    partRequest: { findMany: jest.fn(async () => requests) },
    serviceProviderProfile: { findUnique: jest.fn(async () => null) },
    tender: { count: jest.fn(async () => 0), findFirst: jest.fn(async () => null) },
    ...extra,
  } as any;
}

describe('HomeService.technician', () => {
  it('counts open requests, offers, new offers and lists the ones waiting for me (latest offer first)', async () => {
    const out: any = await new HomeService(prismaFor()).technician('u1', now);
    expect(out.requests).toEqual({ openRequests: 4, waitingForYou: 2, offers: 4, newOffers: 2 });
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
    expect(out.kpis).toEqual({ openRequests: 4, waitingForYou: 2, offers: 4, newOffers: 2, openTenders: 1 });
    expect(out.projectRequests).toHaveLength(1);
    expect(out.projectRequests[0]).toMatchObject({ id: 'r3', lineCount: 4, pricedLines: 2, progressPct: 50, offersCount: 1, bestTotal: 10000 });
    expect(out.openTender).toEqual({ id: 't1', reference: 'TN-1', title: 'توريد 3 مصاعد', status: 'OPEN', deadline: hoursAgo(-48), participantsCount: 2, bidsCount: 1 });
    expect(out.team).toBeNull();
  });
});

describe('BusinessInboxService.countsByKind', () => {
  it('one cell per capability kind × bucket; cabin kind only for a manufacturer', async () => {
    const svc = new BusinessInboxService({} as any);
    const calls: any[] = [];
    (svc as any).list = jest.fn(async (_b: string, _c: unknown, q: any) => {
      calls.push(q);
      return { items: [], total: q.kind === 'PART_REQUEST' && q.bucket === 'NEW' ? 5 : 1, page: 1, limit: 1 };
    });
    const out: any = await svc.countsByKind('b1', { supplier: true, cabinManufacturer: false });
    expect(Object.keys(out).sort()).toEqual(['PART_ORDER', 'PART_REQUEST', 'TENDER']);
    expect(out.PART_REQUEST).toEqual({ NEW: 5, ACTIVE: 1, DONE: 1, CLOSED: 1 });
    expect(calls).toHaveLength(12);
  });
});
