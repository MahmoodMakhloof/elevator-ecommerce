import { ShippingEstimateService } from './shipping-estimate.service';

function make(section: unknown, fail = false) {
  const prisma: any = {
    section: { findUnique: jest.fn(async () => { if (fail) throw new Error('db'); return section; }) },
    traderProfile: { findMany: jest.fn(async () => []) },
  };
  const pricing: any = { getItemPrice: jest.fn(async () => ({ selectedSupplierId: null })) };
  const shippingCost: any = { calculateClassShippingCost: jest.fn(async () => ({ shippingClass: 'SMALL', cost: 100, minCost: 90, maxCost: 110 })) };
  return { svc: new ShippingEstimateService(prisma, pricing, shippingCost), prisma };
}

describe('ShippingEstimateService currency', () => {
  it('uses the destination country currency', async () => {
    const { svc } = make({ region: { country: { currency: 'sar' } } });
    const { view } = await svc.estimateCart([{ itemId: 'a', quantity: 1 }], 'sec-1');
    expect(view.currency).toBe('SAR');
  });

  it('falls back to EGP when the zone has no country, or the lookup fails', async () => {
    expect((await make(null).svc.currencyOfSection('x'))).toBe('EGP');
    expect((await make({ region: { country: { currency: 'bad!' } } }).svc.currencyOfSection('x'))).toBe('EGP');
    expect((await make(null, true).svc.currencyOfSection('x'))).toBe('EGP');
  });
});
