import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { resetMarketSettingsCache } from './market-settings';
import { OpenMarketService } from './open-market.service';

const OFFER = {
  id: 'o1', requestId: 'r1', traderId: 'REAL-TRADER', currency: 'EGP', note: 'ملاحظة', options: [{ label: '', price: 1100 }], origin: null, hiddenAt: null,
  source: 'CONCIERGE', montraBranded: true, costAmount: 1000, sellAmount: 1100, marginAmount: 100,
  request: { userId: 'cust', countryCode: 'EG', title: 't', lineCount: 1 },
  trader: { id: 'REAL-TRADER', companyName: 'المورد الحقيقي', phone: '+201000009999', whatsappPhone: '+201000009999' },
};

function build(offer: any = OFFER, firstReveal = true, existingDeal: any = null) {
  resetMarketSettingsCache();
  const calls: any = { upserts: [], reveals: [] };
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => [{ key: 'market.concierge.contactPhone', value: '{"EG":"+201555555555"}' }]) },
    user: { findUnique: jest.fn(async () => ({ locale: 'ar' })) },
    partOffer: { findUnique: jest.fn(async () => offer) },
    partOfferContactReveal: {
      create: jest.fn(async (a: any) => {
        calls.reveals.push(a);
        if (!firstReveal) throw Object.assign(new Error('dup'), { code: 'P2002' });
        return {};
      }),
      findUnique: jest.fn(async () => ({ createdAt: new Date(), user: {}, offer: { traderId: 'REAL-TRADER', montraBranded: offer?.montraBranded, trader: {} } })),
    },
    marketDeal: { upsert: jest.fn(async (a: any) => (calls.upserts.push(a), {})), findUnique: jest.fn(async () => existingDeal) },
  };
  return { svc: new OpenMarketService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any), prisma, calls };
}

describe('Montra offers — choosing one', () => {
  it('gives Montra’s number, never the trader’s, and no trader identity', async () => {
    const { svc } = build();
    const r: any = await svc.revealContact('cust', 'o1');
    const json = JSON.stringify(r);
    expect(r.montra).toBe(true);
    expect(r.phone).toBe('+201555555555');
    expect(json).not.toContain('REAL-TRADER');
    expect(json).not.toContain('المورد الحقيقي');
    expect(json).not.toContain('201000009999');
    for (const k of ['costAmount', 'marginAmount', 'sellAmount', 'montraBranded', 'source']) expect(json).not.toContain(k);
  });

  it('records a BOUGHT deal at the sell price with cost, margin and PENDING_PICKUP — marking the trader steps as done', async () => {
    const { svc, calls } = build();
    await svc.revealContact('cust', 'o1');
    const data = calls.reveals[0].data;
    expect(data.traderAskedAt).toBeInstanceOf(Date);
    expect(data.reviewRequestedAt).toBeInstanceOf(Date);
    expect(calls.upserts[0].create).toMatchObject({ outcome: 'BOUGHT', source: 'CONCIERGE', fulfilmentStatus: 'PENDING_PICKUP', costAmount: 1000, sellAmount: 1100, marginAmount: 100, amount: 1100, currency: 'EGP' });
    expect(calls.upserts[0].update).toMatchObject({ outcome: 'BOUGHT', source: 'CONCIERGE' });
  });

  it('choosing again is idempotent: no second deal write', async () => {
    const { svc, calls } = build(OFFER, false);
    await svc.revealContact('cust', 'o1');
    expect(calls.upserts).toHaveLength(0);
  });

  it('never resets a Montra deal already picked up or delivered (a second Montra offer chosen later)', async () => {
    for (const fulfilmentStatus of ['PICKED_UP', 'DELIVERED']) {
      const { svc, calls } = build({ ...OFFER, id: 'o2' }, true, { source: 'CONCIERGE', fulfilmentStatus });
      const r: any = await svc.revealContact('cust', 'o2');
      expect(r.montra).toBe(true);
      expect(calls.upserts).toHaveLength(0);
    }
  });

  it('a second Montra offer still replaces a deal that is only pending pickup or was cancelled', async () => {
    for (const fulfilmentStatus of ['PENDING_PICKUP', 'CANCELLED']) {
      const { svc, calls } = build({ ...OFFER, id: 'o2' }, true, { source: 'CONCIERGE', fulfilmentStatus });
      await svc.revealContact('cust', 'o2');
      expect(calls.upserts).toHaveLength(1);
    }
  });

  it('only the request owner can choose it', async () => {
    await expect(build().svc.revealContact('someone-else', 'o1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(build({ ...OFFER, hiddenAt: new Date() }).svc.revealContact('cust', 'o1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a Montra offer cannot be rated (there is no trader to rate)', async () => {
    await expect(build().svc.rateOffer('cust', 'o1', { stars: 5 } as any)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
