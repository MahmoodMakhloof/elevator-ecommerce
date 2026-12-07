import { closeDealAnswer, contractOfferProblem, hasContractTerms, isContractCategory } from './job-close-policy';
import { ServiceDealsService } from './service-deals.service';
import { ServiceContractsService } from './service-contracts.service';

describe('maintenance-contract offers', () => {
  it('only maintenance jobs carry contract terms, all three or none', () => {
    expect(isContractCategory('maintenance')).toBe(true);
    expect(isContractCategory('installation')).toBe(false);
    expect(contractOfferProblem({}, 'installation')).toBeNull();
    expect(contractOfferProblem({ monthlyPrice: 1500, visitsPerMonth: 2, months: 12 }, 'maintenance')).toBeNull();
    expect(contractOfferProblem({ monthlyPrice: 1500, visitsPerMonth: 2, months: 12 }, 'repair')).toBe('NOT_MAINTENANCE');
    expect(contractOfferProblem({ monthlyPrice: 1500 }, 'maintenance')).toBe('INCOMPLETE');
    expect(contractOfferProblem({ monthlyPrice: 1500, visitsPerMonth: 20, months: 12 }, 'maintenance')).toBe('TERMS');
    expect(contractOfferProblem({ monthlyPrice: 0, visitsPerMonth: 2, months: 12 }, 'maintenance')).toBe('TERMS');
    expect(hasContractTerms({ monthlyPrice: 1, visitsPerMonth: 1, months: 1 })).toBe(true);
  });
});

describe('closing a job with a deal answer', () => {
  it('HIRED needs a provider who offered; outside is HIRED_ELSEWHERE', () => {
    expect(closeDealAnswer(undefined, [])).toEqual({ ok: true, answer: null, providerId: null, price: null });
    expect(closeDealAnswer({ providerId: 'p1', price: 2500 }, ['p1'])).toEqual({ ok: true, answer: 'HIRED', providerId: 'p1', price: 2500 });
    expect(closeDealAnswer({ providerId: 'p9' }, ['p1'])).toEqual({ ok: false, code: 'PROVIDER_NOT_OFFERED' });
    expect(closeDealAnswer({ outside: true, price: 900 }, [])).toEqual({ ok: true, answer: 'HIRED_ELSEWHERE', providerId: null, price: 900 });
    expect(closeDealAnswer({ outside: true, providerId: 'p1' }, ['p1'])).toEqual({ ok: false, code: 'BOTH' });
    expect(closeDealAnswer({ outside: true, price: -1 }, [])).toEqual({ ok: false, code: 'PRICE' });
  });

  it('records the answer on the job deal row', async () => {
    const prisma: any = {
      serviceJob: { findFirst: jest.fn().mockResolvedValue({ id: 'j1', countryCode: 'EG', country: { currency: 'EGP', currencyDecimals: 2 }, offers: [{ providerId: 'p1' }] }) },
      serviceDeal: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({}) },
      user: { findUnique: jest.fn().mockResolvedValue({ locale: 'ar' }) },
    };
    const providers: any = { refreshBadges: jest.fn().mockResolvedValue(undefined) };
    const svc = new ServiceDealsService(prisma, {} as any, providers);
    const now = new Date('2026-12-07T10:00:00Z');

    expect(await svc.recordAtClose('u1', 'j1', { providerId: 'p1', price: 2500.456 }, now, { dryRun: true })).toBeNull();
    expect(prisma.serviceDeal.upsert).not.toHaveBeenCalled();

    const out = await svc.recordAtClose('u1', 'j1', { providerId: 'p1', price: 2500.456 }, now);
    expect(out).toEqual({ answer: 'HIRED', providerId: 'p1', price: 2500.46, currency: 'EGP' });
    expect(prisma.serviceDeal.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: 'j1' }, create: expect.objectContaining({ userId: 'u1', jobId: 'j1', answer: 'HIRED', nextAskAt: null }) }),
    );
    expect(providers.refreshBadges).toHaveBeenCalledWith('p1', now);
    await expect(svc.recordAtClose('u1', 'j1', { providerId: 'zz' }, now)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'DEAL_PROVIDER_NOT_OFFERED' }) });
  });
});

describe('«اقبل العقد» from a contract offer', () => {
  const offer = (over: object = {}) => ({
    id: 'o1', status: 'ACTIVE', hiddenAt: null, providerId: 'p1', monthlyPrice: 1500, visitsPerMonth: 2, months: 12,
    provider: { id: 'p1', userId: 'pu1', displayName: 'شركة', hiddenAt: null },
    job: { id: 'j1', userId: 'u1', status: 'OPEN', countryCode: 'EG', regionId: null, city: 'القاهرة', brand: null, category: { slug: 'maintenance' } },
    ...over,
  });
  let prisma: any;
  let svc: ServiceContractsService;
  beforeEach(() => {
    prisma = {
      serviceJobOffer: { findUnique: jest.fn().mockResolvedValue(offer()) },
      user: { findUnique: jest.fn().mockResolvedValue({ locale: 'ar' }) },
      serviceContract: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'c1' }), updateMany: jest.fn() },
      serviceContractVisit: { createMany: jest.fn() },
      serviceJob: { updateMany: jest.fn() },
    };
    prisma.$transaction = (fn: any) => fn(prisma);
    const geo: any = { enabledCountry: jest.fn().mockResolvedValue({ code: 'EG', currency: 'EGP', currencyDecimals: 2 }) };
    svc = new ServiceContractsService(prisma, {} as any, geo, { refreshBadges: jest.fn().mockResolvedValue(undefined) } as any);
    (svc as any).load = jest.fn().mockResolvedValue({ id: 'c1', reference: 'SC-1' });
    (svc as any).notify = jest.fn();
    (svc as any).view = jest.fn().mockResolvedValue({ id: 'c1', status: 'ACTIVE' });
  });

  it('creates an ACTIVE off-platform contract with its visits and closes the job', async () => {
    const now = new Date('2026-12-07T10:00:00Z');
    const res = await svc.acceptOfferContract('u1', 'o1', { buildingAddress: 'عمارة 12' }, now);
    expect(res).toEqual({ id: 'c1', status: 'ACTIVE' });
    const data = prisma.serviceContract.create.mock.calls[0][0].data;
    expect(data).toEqual(expect.objectContaining({ status: 'ACTIVE', billing: 'OFF_PLATFORM', monthlyPrice: 1500, visitsPerMonth: 2, months: 12, customerId: 'u1', jobId: 'j1' }));
    expect(prisma.serviceContractVisit.createMany.mock.calls[0][0].data).toHaveLength(24);
    expect(prisma.serviceJob.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'CLOSED', closedAt: now } }));
    expect((svc as any).notify).toHaveBeenCalledWith('pu1', 'provider', expect.anything(), 'accepted');
  });

  it('refuses an offer without contract terms, someone else\'s offer, and a second acceptance', async () => {
    prisma.serviceJobOffer.findUnique.mockResolvedValue(offer({ monthlyPrice: null }));
    await expect(svc.acceptOfferContract('u1', 'o1', { buildingAddress: 'x12' })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'CONTRACT_NO_OFFER_TERMS' }) });
    prisma.serviceJobOffer.findUnique.mockResolvedValue(offer());
    await expect(svc.acceptOfferContract('u2', 'o1', { buildingAddress: 'x12' })).rejects.toThrow('Offer not found');
    prisma.serviceContract.findFirst.mockResolvedValue({ id: 'c0', status: 'ACTIVE' });
    await expect(svc.acceptOfferContract('u1', 'o1', { buildingAddress: 'x12' })).rejects.toMatchObject({ response: expect.objectContaining({ code: 'CONTRACT_ALREADY_ACCEPTED' }) });
  });
});
