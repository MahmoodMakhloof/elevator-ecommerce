import { ItemRequestsService } from './item-requests.service';

/** Seller/ops audit: an item request may carry price + stock; approval then creates the supplier's listing. */

const REQ = {
  id: 'r1', supplierId: 'tp1', name: 'Door operator', nameAr: 'مشغل باب', description: null, descriptionAr: null,
  categoryId: 'c1', categoryNote: null, brand: null, specifications: null, images: null, status: 'PENDING',
};

function setup(req: any, listings: any) {
  const prisma: any = {
    itemRequest: {
      findUnique: jest.fn(async (..._a: any[]) => req),
      updateMany: jest.fn(async (..._a: any[]) => ({ count: 1 })),
      update: jest.fn(async (..._a: any[]) => ({ ...req, status: 'APPROVED', resultingItemId: 'item9' })),
      create: jest.fn(async ({ data }: any) => ({ id: 'r2', ...data })),
    },
    category: { findUnique: jest.fn(async (..._a: any[]) => ({ id: 'c1', parentId: 'main' })) },
    item: { create: jest.fn(async (..._a: any[]) => ({ id: 'item9' })) },
    traderProfile: { findUnique: jest.fn(async (..._a: any[]) => ({ userId: 'u-supplier' })) },
    user: { findUnique: jest.fn(async (..._a: any[]) => ({ id: 'u-supplier', role: 'TRADER', traderProfile: { id: 'tp1' } })) },
  };
  prisma.$transaction = jest.fn(async (cb: any) => cb(prisma));
  const notifications = { create: jest.fn(async (..._a: any[]) => ({})) };
  return { svc: new ItemRequestsService(prisma, notifications as any, listings), prisma, notifications };
}

describe('item request with price and stock', () => {
  it('create stores the proposed price and stock (stock defaults to 0 with a price)', async () => {
    const { svc, prisma } = setup(REQ, undefined);
    await svc.create('u-supplier', { nameAr: 'مشغل باب', categoryId: 'c1', price: 18500 } as any);
    expect(prisma.itemRequest.create.mock.calls[0][0].data).toMatchObject({ price: 18500, stock: 0 });
  });

  it('approve creates the listing as the supplier (price guard path) and says so', async () => {
    const listings = { create: jest.fn(async (..._a: any[]) => ({ id: 'l1', status: 'ACTIVE' })) };
    const { svc, notifications } = setup({ ...REQ, price: '18500.0000', stock: 4 }, listings);
    const out: any = await svc.approve('admin1', 'r1', {});
    expect(listings.create).toHaveBeenCalledWith('u-supplier', { itemId: 'item9', supplierPrice: 18500, stock: 4, leadTimeDays: 0 }, 'admin1');
    expect(out.listing).toEqual({ id: 'l1', status: 'ACTIVE' });
    expect(notifications.create.mock.calls[0][0].metadata).toMatchObject({ listingId: 'l1' });
  });

  it('no price: no listing; a failing listing never fails the approval', async () => {
    const listings = { create: jest.fn(async (..._a: any[]) => { throw new Error('guard'); }) };
    const a = setup(REQ, listings);
    expect((await a.svc.approve('admin1', 'r1', {}) as any).listing).toBeNull();
    expect(listings.create).not.toHaveBeenCalled();
    const b = setup({ ...REQ, price: 100, stock: 1 }, listings);
    expect((await b.svc.approve('admin1', 'r1', {}) as any).listing).toBeNull();
  });
});
