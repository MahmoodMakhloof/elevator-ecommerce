import { TendersService } from './tenders.service';

const NOW = Date.now();
const bid = (id: string, participantId: string, total: number) => ({
  id, tenderId: 't1', participantId, totalAmount: total, breakdown: null, lines: null, executionDays: 20,
  warranty: '1y', paymentTerms: 'cash', notes: 'ring 01001234567', status: 'SUBMITTED',
  submittedAt: new Date(NOW), updatedAt: new Date(NOW), files: [],
});

function tenderRow(status: string, over: Record<string, unknown> = {}) {
  return {
    id: 't1', reference: 'TN-AAAAAA', customerId: 'owner', title: 'Tower', description: 'call me 01009998887',
    services: ['INSTALLATION', 'SUPPLY'], hasSupply: true, countryCode: 'EG', regionId: null, currency: 'EGP', currencyDecimals: 2,
    deadline: new Date(NOW + 86_400_000), siteVisitNote: null, sourceProjectId: null, status,
    creationFee: 300, entryFee: 150, createdAt: new Date(NOW), publishedAt: new Date(NOW), closedAt: null, closedEarly: false,
    awardedBidId: null, awardedAt: null, cancelledAt: null, cancelledBy: null, cancelReason: null, expiredAt: null,
    hiddenAt: null, hideReason: null, items: [], files: [],
    participants: [
      { id: 'p1', userId: 'c1', kind: 'COMPANY', traderId: null, status: 'JOINED', joinedAt: new Date(NOW) },
      { id: 'p2', userId: 'c2', kind: 'TRADER', traderId: 'tr2', status: 'JOINED', joinedAt: new Date(NOW) },
    ],
    bids: [bid('b1', 'p1', 98765), bid('b2', 'p2', 45678)],
    payments: [],
    review: null,
    _count: { items: 4, files: 2 },
    ...over,
  };
}

function prismaFor(tender: any, extra: Record<string, any> = {}) {
  return {
    tender: {
      findUnique: jest.fn(async () => tender),
      // The customer's history (teaser «نسبة الترسية»): one awarded, one cancelled after publishing.
      findMany: jest.fn(async () => [
        { customerId: 'owner', status: 'AWARDED', publishedAt: new Date(), closedAt: new Date(), cancelledBy: null },
        { customerId: 'owner', status: 'CANCELLED', publishedAt: new Date(), closedAt: null, cancelledBy: 'CUSTOMER' },
      ]),
    },
    tenderCustomerReview: { findMany: jest.fn(async () => [{ customerId: 'owner', rating: 4 }]) },
    region: { findUnique: jest.fn(async () => null) },
    serviceProviderProfile: {
      findMany: jest.fn(async () => [{ id: 'sp1', userId: 'c1', displayName: 'Lift Co', logo: null, rating: 4.5, ratingCount: 3, yearsExperience: 9, user: { proVerifiedAt: new Date() } }]),
      findUnique: jest.fn(async () => null),
    },
    traderProfile: {
      findMany: jest.fn(async () => [{ id: 'tr2', companyName: 'Parts Ltd', logo: null, rating: 4, ratingCount: 10, isVerified: true, companySlug: 'parts' }]),
      findUnique: jest.fn(async () => null),
    },
    tenderParticipant: { findUnique: jest.fn(async () => null), groupBy: jest.fn(async () => [{ tenderId: 't1', _count: { _all: 3 } }]) },
    tenderPayment: { findFirst: jest.fn(async () => null) },
    user: { findUnique: jest.fn(async () => null), findMany: jest.fn(async () => []) },
    ...extra,
  } as any;
}

describe('TendersService — sealed bids in the owner view', () => {
  it('OPEN: the owner sees how many bids, never an amount or a term', async () => {
    const svc = new TendersService(prismaFor(tenderRow('OPEN')), {} as any, {} as any);
    const v = await svc.ownerDetail('owner', 't1');
    expect(v.bidsRevealed).toBe(false);
    expect(v.bidsCount).toBe(2);
    expect(v.bids).toBeNull();
    const json = JSON.stringify(v);
    expect(json).not.toContain('98765');
    expect(json).not.toContain('45678');
    expect(json).not.toContain('cash');
  });

  it('OPEN: the owner sees who bid and when (sealed envelopes), never what', async () => {
    const later = new Date(NOW + 60_000);
    const row = tenderRow('OPEN', { bids: [{ ...bid('b1', 'p1', 98765), submittedAt: later }, bid('b2', 'p2', 45678)] });
    const svc = new TendersService(prismaFor(row), {} as any, {} as any);
    const v: any = await svc.ownerDetail('owner', 't1');
    expect(v.bids).toBeNull();
    expect(v.sealedBids).toEqual([
      { companyName: 'Parts Ltd', verified: true, submittedAt: new Date(NOW) },
      { companyName: 'Lift Co', verified: true, submittedAt: later },
    ]);
    const json = JSON.stringify(v.sealedBids);
    for (const leak of ['98765', '45678', 'cash', '1y', '0100', 'b1', 'b2', 'rating']) expect(json).not.toContain(leak);
  });

  it('CLOSED: no envelopes, the full bids replace them', async () => {
    const svc = new TendersService(prismaFor(tenderRow('CLOSED')), {} as any, {} as any);
    const v: any = await svc.ownerDetail('owner', 't1');
    expect(v.sealedBids).toBeNull();
  });

  it('a non-owner never gets the envelopes (bidder view has no sealedBids)', async () => {
    const company = { isActive: true, proType: 'COMPANY', proVerifiedAt: new Date(), serviceProviderProfile: { id: 'sp1', hiddenAt: null } };
    const prisma = prismaFor(tenderRow('OPEN'), { user: { findUnique: jest.fn(async () => company), findMany: jest.fn(async () => []) } });
    prisma.serviceProviderProfile.findUnique = jest.fn(async () => ({ countryCode: 'EG' }));
    const svc = new TendersService(prisma, {} as any, {} as any);
    const v: any = await svc.bidderDetail('c9', 't1');
    const json = JSON.stringify(v);
    expect(json).not.toContain('sealedBids');
    expect(json).not.toContain('Parts Ltd');
    expect(json).not.toContain('98765');
    await expect(svc.ownerDetail('c9', 't1')).rejects.toThrow();
  });

  it('admin view before close is sealed too', async () => {
    const svc = new TendersService(prismaFor(tenderRow('OPEN')), {} as any, {} as any);
    const v = await svc.ownerDetail('admin', 't1', { asAdmin: true });
    expect(JSON.stringify(v)).not.toContain('98765');
  });

  it('CLOSED: comparison table with bidder cards, cheapest first, contacts in notes masked', async () => {
    const svc = new TendersService(prismaFor(tenderRow('CLOSED')), {} as any, {} as any);
    const v: any = await svc.ownerDetail('owner', 't1');
    expect(v.bidsRevealed).toBe(true);
    expect(v.bids.map((b: any) => b.id)).toEqual(['b2', 'b1']);
    expect(v.bids[0].bidder).toMatchObject({ kind: 'TRADER', name: 'Parts Ltd', verified: true });
    expect(v.bids[1].bidder).toMatchObject({ kind: 'COMPANY', name: 'Lift Co', rating: 4.5 });
    expect(v.bids[0].notes).not.toContain('01001234567');
    expect(v.canAward).toBe(true);
  });

  it('someone else’s tender is not found', async () => {
    const svc = new TendersService(prismaFor(tenderRow('OPEN')), {} as any, {} as any);
    await expect(svc.ownerDetail('intruder', 't1')).rejects.toBeDefined();
  });
});

describe('TendersService — bidders', () => {
  const company = { isActive: true, proType: 'COMPANY', proVerifiedAt: new Date(), serviceProviderProfile: { id: 'sp1', hiddenAt: null } };
  const technician = { isActive: true, proType: 'TECHNICIAN', proVerifiedAt: new Date(), serviceProviderProfile: { id: 'sp9', hiddenAt: null } };

  it('a company that has not joined gets the teaser only (no description, items or files)', async () => {
    const prisma = prismaFor(tenderRow('OPEN'), { user: { findUnique: jest.fn(async () => company), findMany: jest.fn(async () => []) } });
    prisma.serviceProviderProfile.findUnique = jest.fn(async () => ({ countryCode: 'EG' }));
    const svc = new TendersService(prisma, {} as any, {} as any);
    const v: any = await svc.bidderDetail('c9', 't1');
    expect(v.joined).toBe(false);
    expect(v.eligible).toBe(true);
    expect(v.canJoin).toBe(true);
    expect(v.teaser.linesCount).toBe(4);
    // Richer teaser: companies already in, and the customer's seriousness.
    expect(v.teaser.companiesJoined).toBe(3);
    expect(v.teaser.customer).toMatchObject({ published: 2, awarded: 1, cancelled: 1, awardRate: 50, reliability: { count: 1, average: 4 } });
    expect(v.teaser.scale).toEqual({ buildingType: null, floors: null, elevatorsCount: null, valueBand: null });
    const json = JSON.stringify(v);
    expect(json).not.toContain('call me');
    expect(json).not.toContain('98765');
  });

  it('technicians cannot join', async () => {
    const prisma = prismaFor(tenderRow('OPEN', { hasSupply: true }), { user: { findUnique: jest.fn(async () => technician) } });
    prisma.tender.findUnique = jest.fn(async () => ({ hasSupply: true, customerId: 'owner' }));
    const svc = new TendersService(prisma, {} as any, {} as any);
    await expect(svc.join('tech', 't1', 'WALLET')).rejects.toMatchObject({ response: { code: 'TENDER_NOT_ELIGIBLE' } });
  });

  it('an approved trader may join a SUPPLY tender but not an installation-only one', async () => {
    const trader = { id: 'tr5', isActive: true, marketMutedAt: null, marketMutedUntil: null, anonymizedAt: null, countryCode: 'EG' };
    const mk = (hasSupply: boolean) => {
      const prisma = prismaFor(tenderRow('OPEN'), { user: { findUnique: jest.fn(async () => ({ isActive: true, proType: null, proVerifiedAt: null, serviceProviderProfile: null })) } });
      prisma.traderProfile.findUnique = jest.fn(async () => trader);
      prisma.tender.findUnique = jest.fn(async () => ({ hasSupply, customerId: 'owner' }));
      return new TendersService(prisma, {} as any, {} as any);
    };
    const e = await mk(true).eligibility('t5');
    expect(e).toMatchObject({ company: false, trader: true, supplyOnly: true, eligible: true });
    await expect(mk(false).join('t5', 't1', 'WALLET')).rejects.toMatchObject({ response: { code: 'TENDER_NOT_ELIGIBLE' } });
  });
});

describe('TendersService — services wanted are service category slugs', () => {
  const cats = [
    { id: 'c1', slug: 'installation', countries: null },
    { id: 'c2', slug: 'scaffolding', countries: ['EG'] },
  ];
  const svc = () =>
    new TendersService(prismaFor(null, { serviceCategory: { findMany: jest.fn(async () => cats) } }), {} as any, {} as any);

  it('keeps SUPPLY/OTHER, maps legacy values to slugs and checks slugs against the active categories of the country', async () => {
    await expect(svc().validateServices(['INSTALLATION', 'SUPPLY', 'scaffolding'], 'EG')).resolves.toEqual(['installation', 'SUPPLY', 'scaffolding']);
    await expect(svc().validateServices(['OTHER'], 'SA')).resolves.toEqual(['OTHER']);
  });

  it('refuses unknown slugs, slugs not offered in the country, and an empty list', async () => {
    await expect(svc().validateServices(['painting-finishing'], 'EG')).rejects.toBeTruthy();
    await expect(svc().validateServices(['scaffolding'], 'SA')).rejects.toBeTruthy();
    await expect(svc().validateServices([], 'EG')).rejects.toBeTruthy();
  });
});
