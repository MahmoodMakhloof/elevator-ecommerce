import { NotFoundException } from '@nestjs/common';
import { UsedStoreLinkService } from './used-store-link.service';

const row = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  id, reference: `UL-${id}`, title, brand: null, model: null, images: ['https://x/uploads/a.jpg'], price: 500, priceMode: 'FIXED',
  currency: 'EGP', currencyDecimals: 2, condition: 'WORKING_TESTED', safetyCritical: false, city: null, publishedAt: new Date('2026-01-01'), ...over,
});
const dto = (inStock: boolean, over: Record<string, unknown> = {}) => ({
  id: 'item-1', name: 'Door Operator', nameAr: 'ماكينة باب أوتوماتيك', brand: 'Fermator', slug: 's', images: ['i.jpg'], finalPrice: 1000,
  stockAvailability: { totalStock: inStock ? 5 : 0, lowestLeadTime: 1, isAvailable: inStock }, ...over,
});

function make(opts: { item?: any; rows?: any[]; listing?: any; country?: any; found?: any[] }) {
  const prisma: any = {
    usedListing: { findMany: jest.fn().mockResolvedValue(opts.rows ?? []), findFirst: jest.fn().mockResolvedValue(opts.listing ?? null) },
    country: { findUnique: jest.fn().mockResolvedValue(opts.country ?? { storeEnabled: true, currency: 'EGP' }) },
  };
  const items: any = { findOne: jest.fn().mockResolvedValue(opts.item), findAll: jest.fn().mockResolvedValue({ items: opts.found ?? [] }) };
  const market: any = { mutedSellerIds: jest.fn().mockResolvedValue([]) };
  return { svc: new UsedStoreLinkService(prisma, items, market), prisma, items };
}

describe('UsedStoreLinkService', () => {
  it('returns nothing (and does not query listings) while the product is available', async () => {
    const { svc, prisma } = make({ item: dto(true), rows: [row('1', 'ماكينة باب أوتوماتيك')] });
    expect(await svc.alternativesForItem('item-1', 'EG', null)).toEqual({ itemId: 'item-1', unavailable: false, items: [] });
    expect(prisma.usedListing.findMany).not.toHaveBeenCalled();
  });

  it('out of stock: shows matching listings, only through the approved-visibility filter, with no seller fields', async () => {
    const { svc, prisma } = make({ item: dto(false), rows: [row('1', 'ماكينة باب أوتوماتيك'), row('2', 'حبال')] });
    const out: any = await svc.alternativesForItem('item-1', 'EG', null);
    expect(out.unavailable).toBe(true);
    expect(out.items.map((i: any) => i.id)).toEqual(['1']);
    expect(JSON.stringify(out)).not.toMatch(/seller|supplier/i);
    const where = JSON.stringify(prisma.usedListing.findMany.mock.calls[0][0].where);
    expect(where).toContain('ACTIVE');
    expect(where).not.toContain('PENDING_REVIEW');
    expect(where).toContain('"hiddenAt":null');
    expect(where).toContain('"countryCode":"EG"');
  });

  it('new equivalent: 404 for a non-visible listing', async () => {
    const { svc } = make({ listing: null });
    await expect(svc.newEquivalentForListing('x', null)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('new equivalent: in-stock match carries the customer price only', async () => {
    const listing = { id: 'l1', title: 'ماكينة باب أوتوماتيك مستعملة', brand: 'Fermator', model: null, countryCode: 'EG', sellerUserId: 's1', categoryId: 'c' };
    const { svc } = make({ listing, found: [dto(true)] });
    const out: any = await svc.newEquivalentForListing('l1', null);
    expect(out.item).toMatchObject({ id: 'item-1', price: 1000, currency: 'EGP', inStock: true });
    expect(JSON.stringify(out)).not.toMatch(/supplier|sellerUserId|totalStock|leadTime/i);
  });

  it('new equivalent: out-of-stock product or store-less country gives null', async () => {
    const listing = { id: 'l1', title: 'ماكينة باب أوتوماتيك', brand: 'Fermator', model: null, countryCode: 'EG', sellerUserId: 's1', categoryId: 'c' };
    expect(((await make({ listing, found: [dto(false)] }).svc.newEquivalentForListing('l1', null)) as any).item).toBeNull();
    expect(((await make({ listing, found: [dto(true)], country: { storeEnabled: false, currency: 'SAR' } }).svc.newEquivalentForListing('l1', null)) as any).item).toBeNull();
  });
});
