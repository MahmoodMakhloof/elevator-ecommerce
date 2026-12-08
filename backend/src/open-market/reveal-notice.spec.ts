import { OpenMarketService } from './open-market.service';
import { ProvidersService } from '../providers/providers.service';

/** Seller/ops audit: the seller learns «عميل اطّلع على رقمك بخصوص طلب …» once, without the customer's phone. */

function marketPrisma(createReveal: () => Promise<unknown>) {
  return {
    partOffer: {
      findUnique: jest.fn(async (..._a: any[]) => ({
        id: 'o1', requestId: 'r1', traderId: 't1', hiddenAt: null, note: null, options: [], origin: null, lineItems: null, attachment: null,
        request: { userId: 'c1', countryCode: 'EG', title: 'كارت تحكم', lineCount: 1 },
        trader: { id: 't1', companyName: 'T', phone: '+201001234567', whatsappPhone: null, user: null, openingHours: null, countryRef: { timezone: 'Africa/Cairo' } },
      })),
    },
    partOfferContactReveal: { create: jest.fn(createReveal) },
    notification: { create: jest.fn(async ({ data }: any) => ({ id: 'n1', ...data })) },
  };
}

const market = (prisma: any) => new OpenMarketService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);

describe('open market: contact reveal notifies the trader', () => {
  it('first reveal: one in-app notice to the trader, routed to the request, no customer phone', async () => {
    const prisma = marketPrisma(async () => ({}));
    await market(prisma).revealContact('c1', 'o1');
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    const data = prisma.notification.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ traderId: 't1', type: 'SYSTEM_ALERT', link: '/dashboard/market/r1' });
    expect(data.message).toContain('عميل اطّلع على رقمك بخصوص طلب «كارت تحكم»');
    expect(data.metadata).toMatchObject({ partRequestId: 'r1', offerId: 'o1', kind: 'market.revealed' });
    expect(JSON.stringify(data).includes('+20')).toBe(false);
  });

  it('a repeat reveal (unique violation) notifies nobody', async () => {
    const dup = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    const prisma = marketPrisma(async () => {
      throw dup;
    });
    await market(prisma).revealContact('c1', 'o1');
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });
});

describe('services: contact for an offer notifies the provider', () => {
  it('first reveal: notice to the provider account, routed to the job', async () => {
    const prisma: any = {
      serviceContactReveal: {
        findUnique: jest.fn(async (..._a: any[]) => null),
        create: jest.fn(async (..._a: any[]) => ({ id: 'rv1', createdAt: new Date() })),
      },
      serviceProviderProfile: {
        findUnique: jest.fn(async (..._a: any[]) => ({ userId: 'pu1' })),
      },
      serviceJob: { findUnique: jest.fn(async (..._a: any[]) => ({ title: 'صيانة مصعد' })) },
      notification: { create: jest.fn(async ({ data }: any) => ({ id: 'n2', ...data })) },
    };
    const svc = new ProvidersService(prisma, {} as any, {} as any, {} as any);
    (svc as any).trackDeal = jest.fn(async (..._a: any[]) => undefined);
    (svc as any).providerContact = jest.fn(async (..._a: any[]) => ({ phone: '+201000000000' }));
    await svc.contactForOffer('c1', { id: 'of1', providerId: 'p1', jobId: 'j1' });
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    const data = prisma.notification.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ userId: 'pu1', link: '/provider/jobs/j1' });
    expect(data.message).toContain('«صيانة مصعد»');
    expect(data.metadata).toMatchObject({ providerJobId: 'j1', offerId: 'of1' });
  });

  it('an existing reveal does not notify again', async () => {
    const prisma: any = {
      serviceContactReveal: { findUnique: jest.fn(async (..._a: any[]) => ({ id: 'rv1', createdAt: new Date() })) },
      notification: { create: jest.fn() },
    };
    const svc = new ProvidersService(prisma, {} as any, {} as any, {} as any);
    (svc as any).providerContact = jest.fn(async (..._a: any[]) => ({}));
    await svc.contactForOffer('c1', { id: 'of1', providerId: 'p1', jobId: 'j1' });
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });
});
