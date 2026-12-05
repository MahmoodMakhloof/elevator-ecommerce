import { BadRequestException } from '@nestjs/common';
import { OpenMarketService, proPriceAllowed } from './open-market.service';
import { MEDIA_TITLES, mediaTitle } from './market-lines';
import { DEAL_ASK_DELAY_MS } from './market-deals';
import { CreatePartRequestDto } from './dto/open-market.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

/** v2 API gaps (docs/API_V2.md): PRO price, distance, media-only title, opening hours, deal-ask delay. */

const CAIRO = { id: 'reg-cairo', latitude: 30.0444, longitude: 31.2357 };
const ALEX = { id: 'reg-alex', latitude: 31.2001, longitude: 29.9187 };

function service(prisma: any, extra: { dispatcher?: any; geo?: any; files?: any } = {}) {
  return new OpenMarketService(
    prisma,
    {} as any,
    {} as any,
    extra.geo ?? ({} as any),
    extra.dispatcher ?? ({} as any),
    extra.files ?? ({} as any),
  );
}

describe('v2: part request title optional with a photo or a voice note', () => {
  it('mediaTitle picks a neutral MSA title, empty without media', () => {
    expect(mediaTitle(true, false)).toBe(MEDIA_TITLES.photos);
    expect(mediaTitle(false, true)).toBe(MEDIA_TITLES.voice);
    expect(mediaTitle(true, true)).toBe(MEDIA_TITLES.both);
    expect(mediaTitle(false, false)).toBe('');
  });

  it('DTO: title may be omitted with images or a voice note, still required otherwise', async () => {
    const errs = async (v: object) => validate(plainToInstance(CreatePartRequestDto, v));
    expect(await errs({ countryCode: 'EG', images: ['/uploads/1-a.jpg'] })).toEqual([]);
    expect(await errs({ countryCode: 'EG', voiceNoteUrl: '/uploads/voice/1-ab.m4a' })).toEqual([]);
    expect((await errs({ countryCode: 'EG' })).length).toBeGreaterThan(0);
    // A title that IS sent is still validated.
    expect((await errs({ countryCode: 'EG', images: ['/uploads/1-a.jpg'], title: 'x' })).length).toBeGreaterThan(0);
  });

  it('createRequest stores the neutral title when only a photo is sent', async () => {
    const created: any[] = [];
    const prisma: any = {
      user: { findUnique: jest.fn(async () => ({ locale: 'ar', proType: null, proVerifiedAt: null })), update: jest.fn(async () => ({})) },
      partRequest: {
        count: jest.fn(async () => 0),
        create: jest.fn(async (args: any) => {
          created.push(args.data);
          return { id: 'r1', reference: 'PR-1', title: args.data.title, categoryId: null, lineCount: 1 };
        }),
      },
      category: { count: jest.fn(async () => 0) },
    };
    const svc = service(prisma, {
      geo: { enabledCountry: async () => ({ code: 'EG' }), assertRegion: async () => undefined },
      files: { resolveOwn: async () => [] },
      dispatcher: { enqueue: async () => 3 },
    });
    const r: any = await svc.createRequest('u1', { countryCode: 'EG', images: ['/uploads/1-abc.jpg'] } as any);
    expect(created[0].title).toBe(MEDIA_TITLES.photos);
    expect(r.tradersNotified).toBe(3);
  });
});

describe('v2: per-offer «سعر PRO»', () => {
  it('allowed only for a verified technician/company', () => {
    expect(proPriceAllowed({ proType: 'TECHNICIAN', proVerifiedAt: new Date() })).toBe(true);
    expect(proPriceAllowed({ proType: null, proVerifiedAt: null })).toBe(false);
    expect(proPriceAllowed({ proType: 'COMPANY', proVerifiedAt: null })).toBe(false);
    expect(proPriceAllowed(null)).toBe(false);
  });

  it('submitOffer refuses proPrice=true for a non-pro requester (400 PRO_PRICE_NOT_ALLOWED)', async () => {
    const now = new Date('2026-12-06T10:00:00Z');
    const prisma: any = {
      partRequestDispatch: {
        findUnique: jest.fn(async () => ({
          seenAt: null,
          request: {
            id: 'r1', userId: 'c1', status: 'OPEN', expiresAt: new Date(now.getTime() + 3_600_000), title: 'x', lineCount: 1, lines: null,
            quantity: 1, brand: null, categoryId: null, countryCode: 'EG', country: { currency: 'EGP', currencyDecimals: 2 },
            user: { proType: null, proVerifiedAt: null },
          },
        })),
      },
      traderProfile: { findUnique: jest.fn(async () => ({ marketMutedAt: null, marketMutedUntil: null, user: { locale: 'en' } })) },
      partRequest: { findUnique: jest.fn(async () => ({ hiddenAt: null })) },
    };
    const svc = service(prisma);
    let err: any = null;
    try {
      await svc.submitOffer('t1', 'r1', { options: [{ label: '', price: 100 }], proPrice: true } as any, now);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.response.code).toBe('PRO_PRICE_NOT_ALLOWED');
  });
});

describe('v2: request view — distance, PRO flag and deal-ask delay', () => {
  it('adds distanceKm per offer (null when the trader region is unknown), proPrice and dealAskAt', async () => {
    const revealedAt = new Date('2026-12-05T08:00:00Z');
    const trader = (id: string, regionId: string | null) => ({
      id, companyName: id, logo: null, rating: 0, ratingCount: 0, isVerified: true, countryCode: 'EG', governorate: null, city: null, regionId,
    });
    const offer = (id: string, traderId: string, regionId: string | null, extra: object = {}) => ({
      id, traderId, requestId: 'r1', options: [{ label: '', price: 100 }], minPrice: 100, currency: 'EGP', note: null, origin: null,
      lineItems: null, attachment: null, priceHistory: null, priceUpdatedAt: null, status: 'ACTIVE', proPrice: false,
      reveals: [], reviews: [], trader: trader(traderId, regionId), ...extra,
    });
    const row = {
      id: 'r1', userId: 'c1', title: 'x', status: 'OPEN', regionId: CAIRO.id, lineCount: 1, lines: null, quantity: 1, attachments: null,
      expiresAt: new Date('2026-12-08T00:00:00Z'), closedAt: null, extendedAt: null, countryCode: 'EG', dealAskCount: 0, hiddenById: null,
      _count: { offers: 3 },
      offers: [
        offer('o1', 't-alex', ALEX.id, { proPrice: true, reveals: [{ createdAt: revealedAt }] }),
        offer('o2', 't-cairo', CAIRO.id),
        offer('o3', 't-none', null),
      ],
    };
    const prisma: any = {
      partRequest: { findFirst: jest.fn(async () => row) },
      user: { findUnique: jest.fn(async () => ({ locale: 'ar' })) },
      region: { findMany: jest.fn(async () => [CAIRO, ALEX]) },
    };
    const v: any = await service(prisma).getMyRequest('c1', 'r1', new Date('2026-12-06T00:00:00Z'));
    const byId = Object.fromEntries(v.offers.map((o: any) => [o.id, o]));
    expect(byId.o1.distanceKm).toBeGreaterThan(170);
    expect(byId.o2.distanceKm).toBe(0);
    expect(byId.o3.distanceKm).toBeNull();
    expect(byId.o1.proPrice).toBe(true);
    expect(byId.o2.proPrice).toBe(false);
    expect(v.dealAskDelayMs).toBe(DEAL_ASK_DELAY_MS);
    expect(v.dealAskAt.getTime()).toBe(revealedAt.getTime() + DEAL_ASK_DELAY_MS);
  });
});

describe('v2: contact reveal — opening hours', () => {
  it('returns the hours, open-now status in the trader time zone, and the deal-ask delay', async () => {
    const prisma: any = {
      partOffer: {
        findUnique: jest.fn(async () => ({
          id: 'o1', requestId: 'r1', hiddenAt: null, note: null, options: [], origin: null, lineItems: null, attachment: null,
          request: { userId: 'c1', countryCode: 'EG' },
          trader: {
            id: 't1', companyName: 'T', logo: null, rating: 0, ratingCount: 0, isVerified: true, countryCode: 'EG', address: 'مدينة نصر',
            phone: '+201001234567', whatsappPhone: null, user: { loginPhone: null, phone: null },
            openingHours: { days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '00:00', close: '24:00' })) },
            countryRef: { timezone: 'Africa/Cairo' },
          },
        })),
      },
      partOfferContactReveal: { create: jest.fn(async () => ({})) },
    };
    const r: any = await service(prisma).revealContact('c1', 'o1');
    expect(r.trader.openingHours.days).toHaveLength(7);
    expect(r.trader.openingStatus.openNow).toBe(true);
    expect(r.dealAskDelayMs).toBe(DEAL_ASK_DELAY_MS);
  });

  it('no hours set → openingHours and openingStatus null', async () => {
    const prisma: any = {
      partOffer: {
        findUnique: jest.fn(async () => ({
          id: 'o1', requestId: 'r1', hiddenAt: null, note: null, options: [], origin: null, lineItems: null, attachment: null,
          request: { userId: 'c1', countryCode: 'EG' },
          trader: { id: 't1', companyName: 'T', phone: null, whatsappPhone: null, user: null, openingHours: null, countryRef: { timezone: 'Africa/Cairo' } },
        })),
      },
      partOfferContactReveal: { create: jest.fn(async () => ({})) },
    };
    const r: any = await service(prisma).revealContact('c1', 'o1');
    expect(r.trader.openingHours).toBeNull();
    expect(r.trader.openingStatus).toBeNull();
  });
});
