import { ServiceContractsService } from './service-contracts.service';

const provider = { id: 'p1', kind: 'COMPANY', displayName: 'Lift Co', logo: null, rating: 0, ratingCount: 0, userId: 'pu', countryCode: 'EG', user: { loginPhone: '+201000000001', phone: null, whatsappPhone: null, locale: 'ar' } };

function contract(over: Record<string, unknown> = {}) {
  return {
    id: 'c1', reference: 'SC-ABCDEF', providerId: 'p1', customerId: 'cu', jobId: null, renewalOfId: null, status: 'PROPOSED',
    elevatorsCount: 2, buildingAddress: 'Tower 1, Cairo', brand: null, countryCode: 'EG', regionId: null, city: null,
    monthlyPrice: { toString: () => '1500' }, currency: 'EGP', currencyDecimals: 2, visitsPerMonth: 2, months: 3,
    startDate: new Date('2027-01-01T00:00:00Z'), endDate: new Date('2027-04-01T00:00:00Z'), terms: null, billing: 'OFF_PLATFORM',
    acceptedAt: null, declinedAt: null, declineReason: null, withdrawnAt: null, expiredAt: null, completedAt: null, cancelledAt: null,
    cancelledBy: null, cancelReason: null, renewalNoticeAt: null, createdAt: new Date('2026-12-10T00:00:00Z'), updatedAt: new Date(),
    provider, visits: [], ...over,
  };
}

function setup(row: any) {
  const created: any[] = [];
  const prisma: any = {
    serviceContract: {
      findUnique: jest.fn(async () => row),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    serviceContractVisit: {
      createMany: jest.fn(async ({ data }: any) => { created.push(...data); return { count: data.length }; }),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    user: { findUnique: jest.fn(async () => ({ locale: 'ar', name: 'Cust', loginPhone: '+201000000002', phone: null, whatsappPhone: null, proCompanyName: null })) },
  };
  prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));
  const notifications: any = { create: jest.fn(async () => ({})) };
  const providers: any = { refreshBadges: jest.fn(async () => ({})), requireProvider: jest.fn(async () => ({ id: 'p1', locale: 'ar', kind: 'COMPANY' })) };
  const svc = new ServiceContractsService(prisma, notifications, {} as any, providers);
  return { svc, prisma, created, notifications, providers };
}

describe('ServiceContractsService', () => {
  it('accept: activates, generates visitsPerMonth × months visits, tells the provider, refreshes badges', async () => {
    const { svc, created, notifications, providers } = setup(contract());
    await svc.accept('cu', 'c1', new Date('2026-12-15T00:00:00Z'));
    expect(created).toHaveLength(6);
    expect(created[0]).toMatchObject({ contractId: 'c1', seq: 1 });
    expect(notifications.create).toHaveBeenCalled();
    expect((notifications.create as jest.Mock).mock.calls[0][0].metadata).toMatchObject({ serviceContractId: 'c1', contractRole: 'provider' });
    expect(providers.refreshBadges).toHaveBeenCalledWith('p1', expect.any(Date));
  });

  it('propose: a technician (not a company) cannot offer a maintenance contract', async () => {
    const { svc, providers } = setup(contract());
    providers.requireProvider.mockResolvedValueOnce({ id: 'p1', locale: 'ar', kind: 'TECHNICIAN' });
    await expect(svc.propose('pu', { customerPhone: '01000000002' } as any)).rejects.toMatchObject({ response: { code: 'CONTRACT_COMPANY_ONLY' } });
  });

  it('accept: someone else cannot; a non-pending offer is a conflict', async () => {
    await expect(setup(contract()).svc.accept('other', 'c1')).rejects.toMatchObject({ status: 404 });
    await expect(setup(contract({ status: 'ACTIVE' })).svc.accept('cu', 'c1')).rejects.toMatchObject({ response: { code: 'CONTRACT_STATE' } });
  });

  it('cancel: needs ACTIVE + a reason; cancels scheduled visits and notifies the other side only', async () => {
    const { svc, prisma, notifications } = setup(contract({ status: 'ACTIVE', acceptedAt: new Date() }));
    await expect(svc.cancel('cu', 'c1', ' ', 'CUSTOMER')).rejects.toMatchObject({ response: { code: 'CONTRACT_REASON' } });
    await svc.cancel('cu', 'c1', 'moving out', 'CUSTOMER');
    expect(prisma.serviceContractVisit.updateMany).toHaveBeenCalledWith({ where: { contractId: 'c1', status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
    const to = (notifications.create as jest.Mock).mock.calls.map((c: any) => c[0].userId);
    expect(to).toEqual(['pu']);
  });

  it('the provider view shows the customer contact only after acceptance', async () => {
    const pending = await setup(contract()).svc.providerGet('pu', 'c1');
    expect(pending.customerContact).toBeNull();
    expect(pending.can).toMatchObject({ withdraw: true, accept: false });
    const active = await setup(contract({ status: 'ACTIVE', acceptedAt: new Date() })).svc.providerGet('pu', 'c1');
    expect(active.customerContact?.phone).toBe('+201000000002');
    expect(active.totalValue).toBe(4500);
  });
});
