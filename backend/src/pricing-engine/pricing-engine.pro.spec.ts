import { PricingEngineService } from './pricing-engine.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';
import { PRO_DISCOUNT_KEYS } from './pro-discount';

/**
 * Verified pro discount (pro-discount.ts) through the real engine: Montra
 * waives part of its commission; the selected supplier and its price never
 * change.
 */
describe('PricingEngineService — verified pro discount', () => {
  let service: PricingEngineService;
  let prisma: MockPrisma;
  let proSettings: Record<string, string>;

  const listing = (o: any = {}) => ({
    supplierId: 's1',
    supplierPrice: 1000,
    stock: 5,
    reservedStock: 0,
    leadTimeDays: 2,
    supplier: { isActive: true, isVerified: true },
    ...o,
  });

  beforeEach(() => {
    prisma = createMockPrisma(['systemSetting', 'supplierListing', 'user']);
    // Flat 5% commission, 1% minimum margin, bands off.
    prisma.systemSetting.findUnique.mockImplementation(({ where }: any) =>
      Promise.resolve(
        ({ commission_rate: { value: '0.05' }, commission_max_cap_egp: { value: '100000' }, minimum_margin_rate: { value: '0.01' }, commission_bands: { value: '' } } as any)[
          where.key
        ] ?? null,
      ),
    );
    proSettings = {
      [PRO_DISCOUNT_KEYS.ENABLED]: '1',
      [PRO_DISCOUNT_KEYS.TECHNICIAN_PCT]: '50',
      [PRO_DISCOUNT_KEYS.COMPANY_PCT]: '100',
      [PRO_DISCOUNT_KEYS.MIN_MARGIN_PCT]: '0',
    };
    prisma.systemSetting.findMany.mockImplementation(() =>
      Promise.resolve(Object.entries(proSettings).map(([key, value]) => ({ key, value }))),
    );
    prisma.supplierListing.findMany.mockResolvedValue([listing()]);
    service = new PricingEngineService(prisma as any);
  });

  it('guests and unverified customers pay the regular price', async () => {
    const r = await service.getItemPrice('i1');
    expect(r.finalPrice).toBe(1050);
    expect(r.regularPrice).toBeUndefined();
    expect((await service.getItemPrice('i1', 'u1', { proType: null })).finalPrice).toBe(1050);
  });

  it('a technician gets half the commission off; the supplier is unchanged', async () => {
    const r = await service.getItemPrice('i1', 'u1', { proType: 'TECHNICIAN' });
    expect(r.finalPrice).toBe(1025);
    expect(r.regularPrice).toBe(1050);
    expect(r.internalSupplierPrice).toBe(1000);
    expect(r.selectedSupplierId).toBe('s1');
    expect(r.adminMargin).toBe(25);
    expect(r.proType).toBe('TECHNICIAN');
    expect(r.proDiscountPct).toBe(50);
    expect(r.proDiscount).toBe(25);
    expect(r.proCommissionBefore).toBe(50);
  });

  it('a company at 100% keeps Montra its minimum margin', async () => {
    const r = await service.getItemPrice('i1', 'u1', { proType: 'COMPANY' });
    expect(r.finalPrice).toBe(1010);
    expect(r.adminMargin).toBe(10);
    expect(r.proSupplierCeiling).toBe(1000);
  });

  it('disabled or 0% → regular price, no pro fields', async () => {
    proSettings[PRO_DISCOUNT_KEYS.ENABLED] = '0';
    const r = await service.getItemPrice('i1', 'u1', { proType: 'COMPANY' });
    expect(r.finalPrice).toBe(1050);
    expect(r.proType).toBeUndefined();
  });

  it('getCustomerItemPrice looks the pro type up once per user', async () => {
    prisma.user.findUnique.mockResolvedValue({ proVerifiedAt: new Date(), proType: 'TECHNICIAN' });
    expect((await service.getCustomerItemPrice('i1', 'u1')).finalPrice).toBe(1025);
    expect((await service.getCustomerItemPrice('i1', 'u1')).finalPrice).toBe(1025);
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
    expect((await service.getCustomerItemPrice('i1', null)).finalPrice).toBe(1050);
  });

  it('list overlay: one context per request, same price as the per-item pro path', async () => {
    prisma.user.findUnique.mockResolvedValue({ proVerifiedAt: new Date(), proType: 'TECHNICIAN' });
    const ctx = await service.getProPricingContext('u1');
    expect(ctx).toMatchObject({ proType: 'TECHNICIAN', waiverPct: 50 });
    const regular = await service.getItemPrice('i1');
    const overlaid = service.applyProOverlay(regular, ctx);
    const direct = await service.getItemPrice('i1', 'u1', { proType: 'TECHNICIAN' });
    expect(overlaid).toEqual(direct);
    expect(overlaid.finalPrice).toBe(1025);
    expect(service.applyProOverlay(regular, null)).toBe(regular);
  });

  it('list overlay: guests, unverified and a failed lookup get no context', async () => {
    expect(await service.getProPricingContext(undefined)).toBeNull();
    prisma.user.findUnique.mockResolvedValueOnce({ proVerifiedAt: null, proType: 'COMPANY' });
    expect(await service.getProPricingContext('u3')).toBeNull();
    prisma.user.findUnique.mockRejectedValueOnce(new Error('db down'));
    expect(await service.getProPricingContext('u4')).toBeNull();
  });

  it('an unverified applicant (type set, not verified) pays the regular price', async () => {
    prisma.user.findUnique.mockResolvedValue({ proVerifiedAt: null, proType: 'COMPANY' });
    expect((await service.getCustomerItemPrice('i1', 'u2')).finalPrice).toBe(1050);
  });

  it('out-of-stock items keep the display price untouched', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([listing({ stock: 0 })]);
    const r = await service.getItemPrice('i1', 'u1', { proType: 'COMPANY' });
    expect(r.finalPrice).toBe(1000);
    expect(r.regularPrice).toBeUndefined();
  });
});
