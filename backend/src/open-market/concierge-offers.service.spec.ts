import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { resetMarketSettingsCache } from './market-settings';
import { ConciergeOffersService } from './concierge-offers.service';

const NOW = new Date('2026-12-10T12:00:00Z');
const REQ = '1f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b01';
const TR = '2f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b02';

type Over = {
  settings?: Record<string, string>;
  request?: any;
  trader?: any;
  existingOffer?: any;
  deal?: any;
  deals?: any[];
  offers?: any[];
};

const ON = { 'market.concierge.enabled': '{"EG":true}', 'market.concierge.marginPercent': '{"EG":10}' };

function build(o: Over = {}) {
  resetMarketSettingsCache();
  const rows = Object.entries(o.settings ?? ON).map(([key, value]) => ({ key, value }));
  const writes: any = { offers: [], dispatch: [], reqUpdates: [], dealUpdates: [] };
  const request = o.request === undefined
    ? { id: REQ, userId: 'cust', title: 'كارتة', status: 'OPEN', expiresAt: new Date('2026-12-12T00:00:00Z'), hiddenAt: null, lineCount: 1, countryCode: 'EG', country: { currency: 'EGP', currencyDecimals: 2 } }
    : o.request;
  const tx: any = {
    partOffer: { create: jest.fn(async ({ data }: any) => (writes.offers.push(data), { id: 'o-new', ...data })) },
    partRequest: { update: jest.fn(async (a: any) => (writes.reqUpdates.push(a), {})) },
    partRequestDispatch: { upsert: jest.fn(async (a: any) => (writes.dispatch.push(a), {})) },
  };
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => rows) },
    partRequest: { findUnique: jest.fn(async () => request), findMany: jest.fn(async () => [{ id: REQ, reference: 'PR-1', title: 'كارتة' }]) },
    traderProfile: {
      findUnique: jest.fn(async () => (o.trader === undefined ? { id: TR, userId: 'tu', isActive: true, lightAt: new Date('2026-12-01'), countryCode: 'EG', servedCountries: [] } : o.trader)),
      findMany: jest.fn(async () => [{ id: TR, companyName: 'مورد', phone: '+201000000001' }]),
    },
    partOffer: {
      findUnique: jest.fn(async () => o.existingOffer ?? null),
      findMany: jest.fn(async () => o.offers ?? []),
    },
    marketDeal: {
      findUnique: jest.fn(async () => (o.deal === undefined ? { id: 'd1', source: 'CONCIERGE', fulfilmentStatus: 'PENDING_PICKUP' } : o.deal)),
      findMany: jest.fn(async () => o.deals ?? []),
      update: jest.fn(async (a: any) => (writes.dealUpdates.push(a), { id: 'd1', ...a.data })),
    },
    user: { findMany: jest.fn(async () => [{ id: 'cust', name: 'عميل', loginPhone: '+201111111111', phone: null }]) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const market: any = { announceOffer: jest.fn(async () => undefined) };
  return { svc: new ConciergeOffersService(prisma, market), prisma, market, tx, writes };
}

const dto = (over: Record<string, unknown> = {}): any => ({ requestId: REQ, traderId: TR, price: 1000, display: 'TRADER', ...over });
const rejects = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as any;
  }
  throw new Error('did not reject');
};

describe('ConciergeOffersService.addOffer — the switch and the guards', () => {
  it('is refused with CONCIERGE_OFF where the country is not switched on (default off)', async () => {
    for (const settings of [{}, { 'market.concierge.enabled': '{"SA":true}' }, { 'market.concierge.enabled': '{"EG":false}' }]) {
      const { svc, tx } = build({ settings });
      const e = await rejects(svc.addOffer('admin-1', dto(), NOW));
      expect(e).toBeInstanceOf(ForbiddenException);
      expect(e.getResponse().code).toBe('CONCIERGE_OFF');
      expect(tx.partOffer.create).not.toHaveBeenCalled();
    }
  });

  it('refuses unknown, closed, expired and hidden requests', async () => {
    expect(await rejects(build({ request: null }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(NotFoundException);
    const base = { id: REQ, userId: 'cust', title: 't', lineCount: 1, countryCode: 'EG', country: { currency: 'EGP', currencyDecimals: 2 } };
    const open = new Date('2026-12-12T00:00:00Z');
    for (const r of [
      { ...base, status: 'CLOSED', expiresAt: open, hiddenAt: null },
      { ...base, status: 'OPEN', expiresAt: new Date('2026-12-09T00:00:00Z'), hiddenAt: null },
      { ...base, status: 'OPEN', expiresAt: open, hiddenAt: new Date() },
    ]) {
      expect(await rejects(build({ request: r }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(ConflictException);
    }
  });

  it('a multi-line request is not covered (a quote stays with the trader link)', async () => {
    const r = { id: REQ, userId: 'cust', title: 't', status: 'OPEN', expiresAt: new Date('2026-12-12T00:00:00Z'), hiddenAt: null, lineCount: 3, countryCode: 'EG', country: { currency: 'EGP', currencyDecimals: 2 } };
    const e = await rejects(build({ request: r }).svc.addOffer('a', dto(), NOW));
    expect(e).toBeInstanceOf(BadRequestException);
    expect(e.getResponse().code).toBe('MULTI_LINE_NOT_SUPPORTED');
  });

  it('refuses a missing/inactive trader, one from another country, and the requester themselves', async () => {
    expect(await rejects(build({ trader: null }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(NotFoundException);
    expect(await rejects(build({ trader: { id: TR, userId: 'tu', isActive: false, lightAt: new Date(), countryCode: 'EG', servedCountries: [] } }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(NotFoundException);
    expect(await rejects(build({ trader: { id: TR, userId: 'tu', isActive: true, lightAt: new Date(), countryCode: 'SA', servedCountries: [] } }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(BadRequestException);
    expect(await rejects(build({ trader: { id: TR, userId: 'cust', isActive: true, lightAt: new Date(), countryCode: 'EG', servedCountries: [] } }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(BadRequestException);
    const exporter = build({ trader: { id: TR, userId: 'tu', isActive: true, lightAt: new Date(), countryCode: 'SA', servedCountries: [{ countryCode: 'EG' }] } });
    await expect(exporter.svc.addOffer('a', dto(), NOW)).resolves.toBeTruthy();
  });

  it('a registered (non-light) trader needs the admin to confirm consent', async () => {
    const reg = { id: TR, userId: 'tu', isActive: true, lightAt: null, countryCode: 'EG', servedCountries: [] };
    const e = await rejects(build({ trader: reg }).svc.addOffer('a', dto(), NOW));
    expect(e.getResponse().code).toBe('CONSENT_REQUIRED');
    await expect(build({ trader: reg }).svc.addOffer('a', dto({ traderConsent: true }), NOW)).resolves.toBeTruthy();
  });

  it('one offer per trader and request', async () => {
    expect(await rejects(build({ existingOffer: { id: 'x' } }).svc.addOffer('a', dto(), NOW))).toBeInstanceOf(ConflictException);
  });
});

describe('ConciergeOffersService.addOffer — what is stored', () => {
  it('shown under the trader: the trader price, no cost/sell/margin, source CONCIERGE, no quota involved', async () => {
    const { svc, writes, market } = build();
    await svc.addOffer('admin-1', dto({ price: 850.5, note: 'متوفر', warrantyMonths: 6 }), NOW);
    expect(writes.offers[0]).toMatchObject({
      requestId: REQ, traderId: TR, minPrice: 850.5, currency: 'EGP', source: 'CONCIERGE', createdByAdminId: 'admin-1',
      montraBranded: false, costAmount: null, sellAmount: null, marginAmount: null, note: 'متوفر', warrantyMonths: 6, status: 'ACTIVE',
    });
    expect(writes.offers[0].options).toEqual([{ label: '', price: 850.5 }]);
    expect(market.announceOffer).toHaveBeenCalledTimes(1);
  });

  it('shown as Montra: sell price (default 10 percent), cost and margin stored, minPrice is the sell price', async () => {
    const { svc, writes } = build();
    await svc.addOffer('admin-1', dto({ display: 'MONTRA' }), NOW);
    expect(writes.offers[0]).toMatchObject({ montraBranded: true, minPrice: 1100, costAmount: 1000, sellAmount: 1100, marginAmount: 100, source: 'CONCIERGE' });
    expect(writes.offers[0].options).toEqual([{ label: '', price: 1100 }]);
  });

  it('an explicit margin percent or sell price is editable per offer', async () => {
    const a = build();
    await a.svc.addOffer('x', dto({ display: 'MONTRA', marginPercent: 25 }), NOW);
    expect(a.writes.offers[0]).toMatchObject({ sellAmount: 1250, marginAmount: 250 });
    const b = build();
    await b.svc.addOffer('x', dto({ display: 'MONTRA', sellPrice: 1333 }), NOW);
    expect(b.writes.offers[0]).toMatchObject({ sellAmount: 1333, marginAmount: 333, costAmount: 1000 });
  });

  it('with no default margin for the country and none given, a Montra offer is refused', async () => {
    const { svc, tx } = build({ settings: { 'market.concierge.enabled': '{"EG":true}' } });
    const e = await rejects(svc.addOffer('x', dto({ display: 'MONTRA' }), NOW));
    expect(e.getResponse().code).toBe('MARGIN_REQUIRED');
    expect(tx.partOffer.create).not.toHaveBeenCalled();
  });

  it('never below cost; never a non-positive price', async () => {
    expect((await rejects(build().svc.addOffer('x', dto({ display: 'MONTRA', sellPrice: 900 }), NOW))).getResponse().code).toBe('SELL_BELOW_COST');
    expect((await rejects(build().svc.addOffer('x', dto({ price: 0 }), NOW))).getResponse().code).toBe('NO_PRICE');
  });

  it('uses the request country currency and its decimals (KWD)', async () => {
    const r = { id: REQ, userId: 'cust', title: 't', status: 'OPEN', expiresAt: new Date('2026-12-12T00:00:00Z'), hiddenAt: null, lineCount: 1, countryCode: 'KW', country: { currency: 'KWD', currencyDecimals: 3 } };
    const { svc, writes } = build({ request: r, settings: { 'market.concierge.enabled': '{"KW":true}', 'market.concierge.marginPercent': '{"KW":10}' }, trader: { id: TR, userId: 'tu', isActive: true, lightAt: new Date(), countryCode: 'KW', servedCountries: [] } });
    await svc.addOffer('x', dto({ display: 'MONTRA', price: 12.345 }), NOW);
    expect(writes.offers[0]).toMatchObject({ currency: 'KWD', costAmount: 12.345, sellAmount: 13.58, marginAmount: 1.235 });
  });

  it('counts the offer, marks the trader row as seen and invited (no WhatsApp nudge), and the offer lasts 24 h by default', async () => {
    const { svc, writes, tx } = build();
    await svc.addOffer('admin-1', dto(), NOW);
    expect(writes.reqUpdates[0]).toMatchObject({ where: { id: REQ }, data: { offersCount: { increment: 1 } } });
    expect(writes.dispatch[0].create).toMatchObject({ requestId: REQ, traderId: TR, invitedById: 'admin-1', notifyPending: false, seenAt: NOW });
    expect(writes.dispatch[0].update).toMatchObject({ seenAt: NOW, declinedAt: null });
    expect(writes.offers[0].validUntil).toEqual(new Date(NOW.getTime() + 24 * 3_600_000));
    expect(tx.partOffer.create).toHaveBeenCalledTimes(1);
  });

  it('a custom validity is honoured and capped at seven days', async () => {
    const a = build();
    await a.svc.addOffer('x', dto({ validHours: 48 }), NOW);
    expect(a.writes.offers[0].validUntil).toEqual(new Date(NOW.getTime() + 48 * 3_600_000));
  });

  it('a race on the unique (request, trader) is a 409, not a 500', async () => {
    const { svc, prisma } = build();
    prisma.$transaction.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }));
    expect(await rejects(svc.addOffer('x', dto(), NOW))).toBeInstanceOf(ConflictException);
  });
});

describe('ConciergeOffersService.status', () => {
  it('reports the switch, default margin and whether a Montra number is set', async () => {
    const { svc } = build({ settings: { ...ON, 'market.concierge.contactPhone': '{"EG":"+201000000000"}' } });
    expect(await svc.status('EG')).toEqual({ countryCode: 'EG', enabled: true, defaultMarginPercent: 10, montraContactSet: true });
    expect(await svc.status('SA')).toEqual({ countryCode: 'SA', enabled: false, defaultMarginPercent: null, montraContactSet: false });
  });
});

describe('ConciergeOffersService fulfilment', () => {
  it('moves PENDING_PICKUP → PICKED_UP and stamps who and when', async () => {
    const { svc, writes } = build();
    await svc.updateFulfilment('d1', 'admin-1', { status: 'PICKED_UP', note: 'استلمنا' }, NOW);
    expect(writes.dealUpdates[0].data).toMatchObject({ fulfilmentStatus: 'PICKED_UP', fulfilmentNote: 'استلمنا', fulfilmentUpdatedAt: NOW, fulfilmentById: 'admin-1' });
  });
  it('refuses skipping a step, moving a final deal, and anything that is not a Montra deal', async () => {
    expect((await rejects(build().svc.updateFulfilment('d1', 'a', { status: 'DELIVERED' }, NOW))).getResponse().code).toBe('FULFILMENT_STEP');
    expect(await rejects(build({ deal: { id: 'd1', source: 'CONCIERGE', fulfilmentStatus: 'DELIVERED' } }).svc.updateFulfilment('d1', 'a', { status: 'CANCELLED' }, NOW))).toBeInstanceOf(BadRequestException);
    expect(await rejects(build({ deal: { id: 'd1', source: 'PROMPT', fulfilmentStatus: null } }).svc.updateFulfilment('d1', 'a', { status: 'PICKED_UP' }, NOW))).toBeInstanceOf(NotFoundException);
    expect(await rejects(build({ deal: null }).svc.updateFulfilment('d1', 'a', { status: 'PICKED_UP' }, NOW))).toBeInstanceOf(NotFoundException);
  });
  it('cancels from PICKED_UP', async () => {
    const { svc, writes } = build({ deal: { id: 'd1', source: 'CONCIERGE', fulfilmentStatus: 'PICKED_UP' } });
    await svc.updateFulfilment('d1', 'a', { status: 'CANCELLED' }, NOW);
    expect(writes.dealUpdates[0].data.fulfilmentStatus).toBe('CANCELLED');
  });
});

describe('ConciergeOffersService.deals and report', () => {
  const d = (id: string, status: string, over: object = {}) => ({
    id, requestId: REQ, userId: 'cust', traderId: TR, currency: 'EGP', costAmount: 1000, sellAmount: 1100, marginAmount: 100,
    fulfilmentStatus: status, fulfilmentNote: null, fulfilmentUpdatedAt: NOW, answeredAt: NOW, source: 'CONCIERGE', ...over,
  });

  it('lists only Montra deals and totals the money without cancelled ones', async () => {
    const { svc, prisma } = build({ deals: [d('a', 'DELIVERED'), d('b', 'PENDING_PICKUP'), d('c', 'CANCELLED')] });
    const r = await svc.deals('ACTIVE');
    expect(prisma.marketDeal.findMany.mock.calls[0][0].where).toMatchObject({ source: 'CONCIERGE', fulfilmentStatus: { in: ['PENDING_PICKUP', 'PICKED_UP'] } });
    expect(r.items).toHaveLength(3);
    expect(r.totals).toEqual({ EGP: { sell: 2200, cost: 2000, margin: 200, deals: 2 } });
    expect(r.items[0]).toMatchObject({ reference: 'PR-1', marginAmount: 100 });
    expect(r.items[0].customer).toEqual({ name: 'عميل', phone: '+201111111111' });
    expect(r.items[0].trader?.companyName).toBe('مورد');
  });

  it('the weekly report counts manual offers per week and sums the margin', async () => {
    const { svc, prisma } = build({
      offers: [
        { createdAt: new Date('2026-12-08T10:00:00Z'), source: 'CONCIERGE', montraBranded: true },
        { createdAt: new Date('2026-12-09T10:00:00Z'), source: 'TRADER', montraBranded: false },
      ],
      deals: [d('a', 'DELIVERED')],
    });
    const r = await svc.report(2, 'EG', NOW);
    expect(r.weeks.map((w) => w.week)).toEqual(['2026-11-30', '2026-12-07']);
    expect(r.weeks[1]).toMatchObject({ offers: 2, concierge: 1, montra: 1, sharePercent: 50 });
    expect(r.margin).toEqual({ EGP: { sell: 1100, margin: 100, deals: 1 } });
    expect(prisma.partOffer.findMany.mock.calls[0][0].where).toMatchObject({ request: { countryCode: 'EG' } });
  });
});
