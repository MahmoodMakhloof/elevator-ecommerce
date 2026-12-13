import { OpenMarketService } from './open-market.service';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { MarketDealsService } from './market-deals.service';

/**
 * Quote cart (v11, docs/OPEN_MARKET.md «Quote cart»): POST /market/requests/batch,
 * catalog-linked requests (storeItemId), the batch fields on customer / trader /
 * admin reads, grouped notices.
 */

const NOW = new Date('2026-12-07T10:00:00Z');
const ITEM = {
  id: 'item-1',
  name: 'Door operator',
  nameAr: 'مشغل باب فيرماتور',
  description: 'VVVF',
  descriptionAr: 'مشغل باب أوتوماتيك',
  categoryId: 'cat-doors',
  images: ['/uploads/cat-a.jpg', '/uploads/cat-b.jpg'],
};
const OWN_PHOTO = '/api/v1/market/files/1764590000000-0123456789ab.jpg';

function service(prisma: any, extra: { dispatcher?: any; geo?: any; files?: any } = {}) {
  prisma.systemSetting ??= { findMany: async () => [] }; // market mode is read at create time
  return new OpenMarketService(
    prisma,
    {} as any,
    {} as any,
    extra.geo ?? { enabledCountry: async (code: string) => ({ code }), assertRegion: async () => undefined },
    extra.dispatcher ?? ({ enqueueMany: jest.fn(async (rs: any[]) => new Map(rs.map((r) => [r.id, 2]))) } as any),
    extra.files ?? ({ resolveOwn: async () => [], foreignPrivateMedia: async () => [] } as any),
  );
}

/** A prisma fake for the create paths. */
function createPrisma(opts: { recent?: Array<{ batchId: string | null }>; items?: any[]; ownFiles?: string[] } = {}) {
  const created: any[] = [];
  const notices: any[] = [];
  const prisma: any = {
    user: {
      findUnique: jest.fn(async () => ({ locale: 'ar', proType: null, proVerifiedAt: null })),
      update: jest.fn(async () => ({})),
    },
    partRequest: {
      findMany: jest.fn(async () => opts.recent ?? []),
      createMany: jest.fn(async (args: any) => {
        created.push(...args.data);
        return { count: args.data.length };
      }),
      create: jest.fn(async (args: any) => {
        created.push(args.data);
        return { id: 'r-single', reference: 'PR-SINGLE', title: args.data.title, categoryId: args.data.categoryId, lineCount: 1, storeItemId: args.data.storeItemId, customerNote: args.data.customerNote };
      }),
    },
    item: { findMany: jest.fn(async (args: any) => (opts.items ?? [ITEM]).filter((i) => args.where.id.in.includes(i.id))) },
    category: {
      findMany: jest.fn(async (args: any) => args.where.id.in.map((id: string) => ({ id }))),
      count: jest.fn(async (args: any) => args.where.id.in.length),
    },
    partRequestDispatch: { findMany: jest.fn(async () => [{ traderId: 't1' }, { traderId: 't2' }]) },
    notification: {
      create: jest.fn(async (args: any) => {
        notices.push(args.data);
        return { id: `n${notices.length}`, ...args.data };
      }),
    },
  };
  return { prisma, created, notices };
}

describe('POST /market/requests/batch', () => {
  it('creates one request per item sharing a batchId, catalog fields locked, ONE confirmation', async () => {
    const { prisma, created, notices } = createPrisma();
    const dispatcher = { enqueueMany: jest.fn(async (rs: any[]) => new Map(rs.map((r) => [r.id, 2]))) };
    const r: any = await service(prisma, { dispatcher }).createBatch(
      'u1',
      {
        countryCode: 'EG',
        city: 'منوف',
        items: [
          // Client title/description/category are ignored on a catalog-linked item; a catalog photo sent back is not duplicated.
          { storeItemId: 'item-1', title: 'تعديل العميل', description: 'x', categoryId: 'cat-other', images: ['/uploads/cat-a.jpg', OWN_PHOTO], customerNote: ' مقاس 90 سم ', quantity: 2, condition: 'ANY' },
          { title: 'كارتة تحكم مونارك', quantity: 1, categoryId: 'cat-ctrl' },
          { images: ['/uploads/1-photo.jpg'], quantity: 3 },
        ],
      } as any,
      NOW,
    );

    expect(prisma.partRequest.createMany).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(3);
    const batchId = created[0].batchId;
    expect(batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.every((c) => c.batchId === batchId)).toBe(true);

    expect(created[0]).toMatchObject({
      storeItemId: 'item-1',
      title: 'مشغل باب فيرماتور',
      description: 'مشغل باب أوتوماتيك',
      categoryId: 'cat-doors',
      customerNote: 'مقاس 90 سم',
      quantity: 2,
      acceptUsed: true,
      images: ['/uploads/cat-a.jpg', '/uploads/cat-b.jpg', OWN_PHOTO],
      countryCode: 'EG',
      city: 'منوف',
      lineCount: 1,
    });
    expect(created[1]).toMatchObject({ storeItemId: null, title: 'كارتة تحكم مونارك', categoryId: 'cat-ctrl', acceptUsed: false, quantity: 1 });
    // A free item with only photos gets the neutral media title, as a single request.
    expect(created[2].title.length).toBeGreaterThan(0);
    expect(created[2].images).toEqual(['/uploads/1-photo.jpg']);
    // Cart order is kept on reads.
    expect(created[1].createdAt.getTime()).toBeGreaterThan(created[0].createdAt.getTime());

    // Every item dispatched to its own category's traders, in one call.
    expect(dispatcher.enqueueMany).toHaveBeenCalledTimes(1);
    const targets = (dispatcher.enqueueMany as any).mock.calls[0][0];
    expect(targets.map((x: any) => x.categoryId)).toEqual(['cat-doors', 'cat-ctrl', null]);

    // ONE confirmation for the customer, not one per item.
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ userId: 'u1', link: `/market/batches/${batchId}` });
    expect(notices[0].metadata).toMatchObject({ batchId, count: 3, kind: 'market.batchPosted' });

    expect(r).toEqual({
      batchId,
      reference: created[0].reference,
      requests: created.map((c) => ({ id: c.id, reference: c.reference, title: c.title })),
      tradersNotified: 2,
    });
  });

  it('counts a batch as ONE request against the daily cap', async () => {
    const prev = process.env.MARKET_REQUESTS_PER_DAY;
    process.env.MARKET_REQUESTS_PER_DAY = '2';
    try {
      // One earlier batch of 5 items: one request used, so one more is allowed.
      const recent = Array.from({ length: 5 }, () => ({ batchId: 'b-old' }));
      const ok = createPrisma({ recent });
      await service(ok.prisma).createBatch('u1', { countryCode: 'EG', items: [{ title: 'قطعة أولى', quantity: 1 }] } as any, NOW);
      expect(ok.created).toHaveLength(1);

      // A single request + the batch: the cap (2) is reached.
      const full = createPrisma({ recent: [...recent, { batchId: null }] });
      const codeOf = async (p: Promise<unknown>) => p.then(() => null, (e: any) => e?.getResponse?.().code ?? e?.message);
      expect(await codeOf(service(full.prisma).createBatch('u1', { countryCode: 'EG', items: [{ title: 'قطعة', quantity: 1 }] } as any, NOW))).toBe('MARKET_REQUEST_CAP');
      expect(await codeOf(service(full.prisma).createRequest('u1', { countryCode: 'EG', title: 'ماكينة مونتناري' } as any, NOW))).toBe('MARKET_REQUEST_CAP');
      expect(full.created).toHaveLength(0);
    } finally {
      if (prev === undefined) delete process.env.MARKET_REQUESTS_PER_DAY;
      else process.env.MARKET_REQUESTS_PER_DAY = prev;
    }
  });

  it('refuses an unknown or hidden store item (400 STORE_ITEM_NOT_FOUND) before creating anything', async () => {
    const { prisma, created } = createPrisma({ items: [] });
    let err: any;
    try {
      await service(prisma).createBatch('u1', { countryCode: 'EG', items: [{ storeItemId: 'gone', quantity: 1 }] } as any, NOW);
    } catch (e) {
      err = e;
    }
    expect(err?.getResponse?.().code).toBe('STORE_ITEM_NOT_FOUND');
    expect(prisma.item.findMany.mock.calls[0][0].where.isActive).toBe(true);
    expect(created).toHaveLength(0);
  });

  it('applies the private-media rules to every item photo and the voice note (400 MEDIA_NOT_ALLOWED)', async () => {
    const { prisma, created } = createPrisma();
    // A private photo uploaded by someone else.
    const files = { resolveOwn: async () => [], foreignPrivateMedia: jest.fn(async (_u: string, imgs: string[]) => imgs) };
    let err: any;
    try {
      await service(prisma, { files }).createBatch(
        'u1',
        { countryCode: 'EG', items: [{ title: 'قطعة', quantity: 1 }, { storeItemId: 'item-1', images: [OWN_PHOTO], quantity: 1 }] } as any,
        NOW,
      );
    } catch (e) {
      err = e;
    }
    expect(err?.getResponse?.().code).toBe('MEDIA_NOT_ALLOWED');
    expect(files.foreignPrivateMedia).toHaveBeenCalledWith('u1', [OWN_PHOTO], null);
    expect(created).toHaveLength(0);

    // A photo from another site.
    const other = createPrisma();
    const code = await service(other.prisma)
      .createBatch('u1', { countryCode: 'EG', items: [{ images: ['https://evil.example/x.jpg'], quantity: 1 }] } as any, NOW)
      .then(() => null, (e: any) => e?.getResponse?.().code);
    expect(code).toBe('MEDIA_NOT_ALLOWED');
    expect(other.created).toHaveLength(0);
  });

  it('a free item needs a title or a photo (400 BATCH_ITEM_EMPTY)', async () => {
    const { prisma } = createPrisma();
    let err: any;
    try {
      await service(prisma).createBatch('u1', { countryCode: 'EG', items: [{ title: 'قطعة', quantity: 1 }, { quantity: 1 }] } as any, NOW);
    } catch (e) {
      err = e;
    }
    expect(err?.getResponse?.()).toMatchObject({ code: 'BATCH_ITEM_EMPTY', index: 1 });
  });
});

describe('POST /market/requests (single) with storeItemId', () => {
  it('locks title, description, category and catalog photos; keeps the customer note and photos', async () => {
    const { prisma, created } = createPrisma();
    const dispatcher = { enqueue: jest.fn(async () => 4) };
    const r: any = await service(prisma, { dispatcher }).createRequest(
      'u1',
      { countryCode: 'EG', storeItemId: 'item-1', title: 'غير ذلك', description: 'نص العميل', categoryId: 'cat-x', images: [OWN_PHOTO], customerNote: 'موديل 2019' } as any,
      NOW,
    );
    expect(created[0]).toMatchObject({
      title: 'مشغل باب فيرماتور',
      description: 'مشغل باب أوتوماتيك',
      categoryId: 'cat-doors',
      storeItemId: 'item-1',
      customerNote: 'موديل 2019',
      images: ['/uploads/cat-a.jpg', '/uploads/cat-b.jpg', OWN_PHOTO],
    });
    expect(created[0].batchId).toBeUndefined();
    expect(r.tradersNotified).toBe(4);
    expect((dispatcher.enqueue as any).mock.calls[0][0]).toMatchObject({ categoryId: 'cat-doors', categoryIds: ['cat-doors'] });
  });

  it('without storeItemId nothing changes (no catalog read, customerNote optional)', async () => {
    const { prisma, created } = createPrisma();
    await service(prisma, { dispatcher: { enqueue: async () => 0 } }).createRequest('u1', { countryCode: 'EG', title: 'ماكينة مونتناري 10 حصان' } as any, NOW);
    expect(prisma.item.findMany).not.toHaveBeenCalled();
    expect(created[0]).toMatchObject({ title: 'ماكينة مونتناري 10 حصان', storeItemId: null, customerNote: null });
  });
});

describe('PATCH /market/requests/:id on a catalog-linked request', () => {
  it('ignores title/description, keeps catalog photos first, updates the note and own photos', async () => {
    let data: any;
    const prisma: any = {
      user: { findUnique: async () => ({ locale: 'ar' }) },
      partRequest: {
        findFirst: jest.fn(async () => ({ storeItemId: 'item-1' })),
        updateMany: jest.fn(async (args: any) => {
          data = args.data;
          return { count: 1 };
        }),
      },
      item: { findUnique: async () => ({ images: ITEM.images }) },
    };
    const svc = service(prisma);
    (svc as any).getMyRequest = async () => ({ ok: true });
    await svc.updateRequest('u1', 'r1', { title: 'اسم آخر', description: 'وصف', images: ['/uploads/cat-b.jpg', OWN_PHOTO], customerNote: 'مقاس 80' } as any, NOW);
    expect(data.title).toBeUndefined();
    expect(data.description).toBeUndefined();
    expect(data.images).toEqual(['/uploads/cat-a.jpg', '/uploads/cat-b.jpg', OWN_PHOTO]);
    expect(data.customerNote).toBe('مقاس 80');
  });
});

describe('customer reads', () => {
  it('GET /market/requests: batchId, batchSize, storeItemId, customerNote', async () => {
    const row = (id: string, batchId: string | null) => ({
      id,
      reference: `PR-${id}`,
      title: id,
      batchId,
      storeItemId: batchId ? 'item-1' : null,
      customerNote: null,
      _count: { offers: 1 },
      offers: [{ minPrice: 100, currency: 'EGP' }],
    });
    const prisma: any = {
      partRequest: {
        findMany: jest.fn(async () => [row('a', 'b1'), row('b', null)]),
        count: jest.fn(async () => 2),
        groupBy: jest.fn(async () => [{ batchId: 'b1', _count: { _all: 3 } }]),
      },
    };
    const r: any = await service(prisma).listMyRequests('u1', {} as any);
    expect(prisma.partRequest.findMany.mock.calls[0][0].select).toMatchObject({ batchId: true, storeItemId: true, customerNote: true });
    expect(r.items[0]).toMatchObject({ batchId: 'b1', batchSize: 3, storeItemId: 'item-1', offersCount: 1, bestPrice: 100 });
    expect(r.items[1]).toMatchObject({ batchId: null, batchSize: 1 });
  });

  it('GET /market/requests/batches/:batchId: my requests of the batch with offers count and status; 404 otherwise', async () => {
    const base = { countryCode: 'EG', city: null, region: null, country: { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt', currency: 'EGP', currencyDecimals: 2 }, voiceNoteUrl: null, images: null, storeItemId: null, customerNote: null, hiddenAt: null, expiresAt: NOW, createdAt: NOW };
    const prisma: any = {
      partRequest: {
        findMany: jest.fn(async (args: any) =>
          args.where.userId === 'u1'
            ? [
                { ...base, id: 'r1', reference: 'PR-1', title: 'أ', quantity: 2, acceptUsed: true, status: 'OPEN', _count: { offers: 2 }, offers: [{ minPrice: 50, currency: 'EGP' }] },
                { ...base, id: 'r2', reference: 'PR-2', title: 'ب', quantity: 1, acceptUsed: false, status: 'EXPIRED', _count: { offers: 0 }, offers: [] },
              ]
            : [],
        ),
      },
    };
    const v: any = await service(prisma).getMyBatch('u1', 'b1');
    expect(prisma.partRequest.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1', batchId: 'b1' });
    expect(v).toMatchObject({ batchId: 'b1', reference: 'PR-1', batchSize: 2, offersCount: 2 });
    expect(v.requests[0]).toMatchObject({ id: 'r1', status: 'OPEN', offersCount: 2, bestPrice: 50, condition: 'ANY', quantity: 2, batchId: 'b1', batchSize: 2 });
    expect(v.requests[1]).toMatchObject({ id: 'r2', status: 'EXPIRED', offersCount: 0, bestPrice: null, condition: 'NEW' });
    await expect(service(prisma).getMyBatch('someone-else', 'b1')).rejects.toThrow('Request not found');
  });
});

describe('trader reads', () => {
  it('detail: batchSize, batchSiblings (only the ones I received), catalog card, masked customer note', async () => {
    const prisma: any = {
      partRequestDispatch: {
        findUnique: async () => ({ seenAt: NOW }),
        findMany: jest.fn(async (args: any) => {
          expect(args.where).toMatchObject({ traderId: 't1', request: { batchId: { in: ['b1'] }, hiddenAt: null } });
          return [
            { request: { id: 'r2', reference: 'PR-2', title: 'كارتة اتصل 01001234567', quantity: 1, batchId: 'b1', createdAt: new Date(NOW.getTime() + 1) } },
            { request: { id: 'r1', reference: 'PR-1', title: 'مشغل باب', quantity: 2, batchId: 'b1', createdAt: NOW } },
          ];
        }),
      },
      partRequest: {
        findFirst: async () => ({ id: 'r1', hiddenAt: null }),
        findUnique: async () => ({
          id: 'r1',
          reference: 'PR-1',
          title: 'مشغل باب',
          description: null,
          brand: null,
          specs: null,
          quantity: 2,
          lines: null,
          lineCount: 1,
          attachments: null,
          batchId: 'b1',
          storeItemId: 'item-1',
          customerNote: 'كلمني 01001234567',
          user: { proType: null, proVerifiedAt: null, proCompanyName: null, _count: { partRequests: 1 } },
          offers: [],
        }),
        groupBy: async () => [{ batchId: 'b1', _count: { _all: 4 } }],
      },
      item: { findMany: async () => [ITEM] },
      traderProfile: { findUnique: async () => ({ user: { locale: 'ar' } }) },
    };
    const v: any = await service(prisma).traderGetRequest('t1', 'r1', NOW);
    expect(v.batchId).toBe('b1');
    // The whole batch has 4 items; this trader received 2 of them (this one + one sibling).
    expect(v.batchSize).toBe(4);
    expect(v.batchSiblings).toHaveLength(1);
    expect(v.batchSiblings[0]).toMatchObject({ id: 'r2', reference: 'PR-2', quantity: 1 });
    expect(v.batchSiblings[0].title).not.toContain('01001234567');
    expect(v.storeItemId).toBe('item-1');
    expect(v.catalogItem).toEqual({ id: 'item-1', name: 'مشغل باب فيرماتور', image: '/uploads/cat-a.jpg' });
    expect(v.customerNote).not.toContain('01001234567');
  });

  it('inbox: batchId, batchSize and batchSiblings per item; single requests get an empty list', async () => {
    const req = (id: string, batchId: string | null) => ({
      id,
      reference: `PR-${id}`,
      title: id,
      lineCount: 1,
      status: 'OPEN',
      expiresAt: new Date(NOW.getTime() + 3_600_000),
      batchId,
      user: { proType: null, proVerifiedAt: null, proCompanyName: null, _count: { partRequests: 1 } },
      offers: [],
    });
    const prisma: any = {
      partRequestDispatch: {
        findMany: jest.fn(async (args: any) => {
          if (args.where.request?.batchId) {
            return [
              { request: { id: 'r1', reference: 'PR-r1', title: 'r1', quantity: 1, batchId: 'b1', createdAt: NOW } },
              { request: { id: 'r2', reference: 'PR-r2', title: 'r2', quantity: 5, batchId: 'b1', createdAt: new Date(NOW.getTime() + 1) } },
            ];
          }
          return [
            { seenAt: null, declinedAt: null, backfill: false, request: req('r1', 'b1') },
            { seenAt: null, declinedAt: null, backfill: false, request: req('r2', 'b1') },
            { seenAt: null, declinedAt: null, backfill: false, request: req('r3', null) },
          ];
        }),
        count: async () => 3,
      },
      partRequest: { groupBy: async () => [{ batchId: 'b1', _count: { _all: 3 } }] },
      marketDeal: { findMany: async () => [] },
      traderProfile: { findUnique: async () => ({ user: { locale: 'ar' } }) },
    };
    const r: any = await service(prisma).traderInbox('t1', {} as any, NOW);
    expect(r.items[0]).toMatchObject({ id: 'r1', batchId: 'b1', batchSize: 3 });
    expect(r.items[0].batchSiblings.map((x: any) => x.id)).toEqual(['r2']);
    expect(r.items[1].batchSiblings).toEqual([{ id: 'r1', reference: 'PR-r1', title: 'r1', quantity: 1 }]);
    expect(r.items[2]).toMatchObject({ batchId: null, batchSize: 1, batchSiblings: [] });
  });
});

describe('admin read', () => {
  it('shows every sibling of the batch and the catalog item', async () => {
    const prisma: any = {
      partRequest: {
        findUnique: async () => ({ id: 'r1', batchId: 'b1', storeItemId: 'item-1', lineCount: 1, title: 'x', quantity: 1, lines: null, attachments: null, offers: [] }),
        findMany: jest.fn(async (args: any) => {
          expect(args.where).toEqual({ batchId: 'b1', id: { not: 'r1' } });
          return [{ id: 'r2', reference: 'PR-2', title: 'ب', quantity: 1, status: 'OPEN', offersCount: 0, storeItemId: null, hiddenAt: null }];
        }),
      },
      marketDeal: { findUnique: async () => null },
      item: { findMany: async () => [ITEM] },
    };
    const v: any = await service(prisma).adminGet('r1');
    expect(v.batchSize).toBe(2);
    expect(v.batchSiblings.map((x: any) => x.id)).toEqual(['r2']);
    expect(v.catalogItem).toMatchObject({ id: 'item-1', name: 'مشغل باب فيرماتور' });
  });
});

describe('dispatcher: batch items reach a trader as ONE notice', () => {
  function dispatcher(rows: any[]) {
    const updates: any[] = [];
    const notices: any[] = [];
    const prisma: any = {
      partRequestDispatch: {
        updateMany: jest.fn(async (args: any) => {
          updates.push(args);
          return { count: 0 };
        }),
        findMany: async () => rows,
        createMany: jest.fn(async () => ({ count: 0 })),
      },
      businessMember: { findMany: async () => [] },
      traderProfile: { findMany: async () => [{ id: 't1' }, { id: 't2' }] },
      category: { findMany: async () => [] },
      // market settings (founding priority reads them on enqueue)
      systemSetting: { findMany: async () => [] },
      partRequest: { updateMany: jest.fn(async () => ({ count: 0 })) },
    };
    const notifications: any = { create: jest.fn(async (n: any) => notices.push(n)) };
    const push: any = { sendToUsers: jest.fn(async (ids: string[]) => new Set(ids)) };
    const d = new OpenMarketDispatcher(prisma, {} as any, notifications, push);
    return { d, prisma, updates, notices, push };
  }
  const place = { city: null, region: null, country: { nameAr: 'مصر', nameEn: 'Egypt' } };
  const row = (id: string, traderId: string, requestId: string, batchId: string | null) => ({
    id,
    traderId,
    backfill: false,
    createdAt: NOW,
    trader: { userId: `user-${traderId}`, user: { locale: 'ar' } },
    request: { id: requestId, reference: `PR-${requestId}`, title: `قطعة ${requestId}`, lineCount: 1, batchId, createdAt: NOW, ...place },
  });

  it('groups a trader’s items of one batch; one WhatsApp fallback for the group', async () => {
    const { d, updates, notices, push } = dispatcher([
      row('d1', 't1', 'r1', 'b1'),
      row('d2', 't1', 'r2', 'b1'),
      row('d3', 't2', 'r1', 'b1'), // t2 received only one item: the usual notice
      row('d4', 't1', 'r9', null),
    ]);
    await d.notifyPending(NOW);
    const grouped = notices.filter((n) => n.metadata.batchId);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]).toMatchObject({ traderId: 't1', link: '/dashboard/market/r1' });
    expect(grouped[0].metadata).toMatchObject({ partRequestId: 'r1', count: 2 });
    // t2's single item + t1's unrelated request: one notice each.
    expect(notices).toHaveLength(3);
    expect(push.sendToUsers).toHaveBeenCalledTimes(3);
    // Only the first item of the group may trigger the WhatsApp fallback.
    expect(updates.some((u) => u.data.whatsappAt && u.where.id.in.length === 1 && u.where.id.in[0] === 'd2')).toBe(true);
  });

  it('enqueueMany inserts every item’s rows in ONE createMany and kicks once', async () => {
    const { d, prisma } = dispatcher([]);
    (d as any).kick = jest.fn();
    const counts = await d.enqueueMany(
      [
        { id: 'r1', userId: 'u1', categoryId: 'c1', categoryIds: ['c1'], countryCode: 'EG' },
        { id: 'r2', userId: 'u1', categoryId: 'c1', categoryIds: ['c1'], countryCode: 'EG' },
      ],
      NOW,
    );
    expect(prisma.partRequestDispatch.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.partRequestDispatch.createMany.mock.calls[0][0].data).toHaveLength(4);
    expect((d as any).kick).toHaveBeenCalledTimes(1);
    expect(counts.get('r2')).toBe(2);
  });
});

describe('deal question: one per batch', () => {
  it('items of one batch asked in the same run share ONE notice', async () => {
    const ended = new Date(NOW.getTime() - 2 * 86_400_000);
    const r = (id: string, batchId: string | null) => ({
      id,
      userId: 'u1',
      reference: `PR-${id}`,
      title: `قطعة ${id}`,
      lineCount: 1,
      batchId,
      status: 'CLOSED',
      expiresAt: ended,
      closedAt: ended,
      dealAskCount: 0,
      dealAskedAt: null,
      offersCount: 1,
      user: { locale: 'ar' },
      offers: [{ reveals: [{ createdAt: new Date(ended.getTime() - 86_400_000) }] }],
    });
    const notices: any[] = [];
    const prisma: any = {
      geoCountry: { findMany: async () => [] },
      country: { findMany: async () => [] },
      systemSetting: { findMany: async () => [], findUnique: async () => null },
      partRequest: {
        findMany: async () => [r('a', 'b1'), r('b', 'b1'), r('c', null)],
        updateMany: async () => ({ count: 1 }),
        update: async () => ({}),
      },
      marketDeal: { findMany: async () => [] },
      notification: {
        create: jest.fn(async (args: any) => {
          notices.push(args.data);
          return { id: 'n', ...args.data };
        }),
      },
    };
    const sent = await new MarketDealsService(prisma).promptRequests(NOW);
    expect(sent).toBe(3);
    expect(notices).toHaveLength(2);
    const grouped = notices.find((n) => n.metadata.batchId);
    expect(grouped.link).toBe('/market/batches/b1');
    expect(grouped.metadata).toMatchObject({ partRequestId: 'a', count: 2, requestIds: ['a', 'b'], action: 'deal' });
  });
});
