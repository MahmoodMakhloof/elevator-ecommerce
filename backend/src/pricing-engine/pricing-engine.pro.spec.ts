import { Test, TestingModule } from '@nestjs/testing';
import { PricingEngineService } from './pricing-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/** Verified pro pricing (pro-pricing.ts) through the real engine math. */
describe('PricingEngineService — verified pro pricing', () => {
  let service: PricingEngineService;
  let prisma: MockPrisma;

  const listing = (o: any) => ({
    supplierId: 's1',
    supplierPrice: 1000,
    proPrice: null,
    stock: 5,
    reservedStock: 0,
    leadTimeDays: 2,
    supplier: { isActive: true, isVerified: true },
    ...o,
  });

  beforeEach(async () => {
    prisma = createMockPrisma(['systemSetting', 'supplierListing', 'user']);
    // Flat 5% commission, 1% minimum margin, bands off.
    prisma.systemSetting.findUnique.mockImplementation(({ where }: any) =>
      Promise.resolve(
        ({ commission_rate: { value: '0.05' }, commission_max_cap_egp: { value: '100000' }, minimum_margin_rate: { value: '0.01' }, commission_bands: { value: '' } } as any)[
          where.key
        ] ?? null,
      ),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [PricingEngineService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(PricingEngineService);
  });

  it('leaves everyone else on the regular price', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([listing({ proPrice: 900 })]);
    const r = await service.getItemPrice('i1');
    expect(r.finalPrice).toBe(1050);
    expect(r.proPricing).toBeUndefined();
  });

  it('prices a pro from the listing pro price (single supplier: full discount)', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([listing({ proPrice: 900 })]);
    const r = await service.getItemPrice('i1', 'u1', { pro: true });
    expect(r.finalPrice).toBe(945);
    expect(r.regularPrice).toBe(1050);
    expect(r.internalSupplierPrice).toBe(900);
    expect(r.proPricing).toBe(true);
  });

  it('keeps the floor above a dearer supplier without a pro price (never below cost)', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([
      listing({ supplierId: 'a', proPrice: 900 }),
      listing({ supplierId: 'b', supplierPrice: 1100 }),
    ]);
    const r = await service.getItemPrice('i1', 'u1', { pro: true });
    // 1100 × 1.01 rounded up: supplier b stays covered if the order moves to it.
    expect(r.finalPrice).toBe(1111);
    expect(r.regularPrice).toBe(1111);
  });

  it('never charges a pro more than the regular price', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([listing({ proPrice: 999 })]);
    const r = await service.getItemPrice('i1', 'u1', { pro: true });
    expect(r.finalPrice <= r.regularPrice!).toBe(true);
  });

  it('getCustomerItemPrice looks the pro status up once per user', async () => {
    prisma.supplierListing.findMany.mockResolvedValue([listing({ proPrice: 900 })]);
    prisma.user.findUnique.mockResolvedValue({ proVerifiedAt: new Date() });
    expect((await service.getCustomerItemPrice('i1', 'u1')).finalPrice).toBe(945);
    expect((await service.getCustomerItemPrice('i1', 'u1')).finalPrice).toBe(945);
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
    expect((await service.getCustomerItemPrice('i1', null)).finalPrice).toBe(1050);
  });
});
