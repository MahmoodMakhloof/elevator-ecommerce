import { ItemsAdminService } from './items-admin.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('ItemsAdminService.buildWhere', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ItemsAdminService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category', 'brand', 'supplierListing']);
    service = new ItemsAdminService(prisma as any, {} as any);
  });

  it('does not filter by brand when none is given', async () => {
    const where = await service.buildWhere({} as any);
    expect(where.brandId).toBeUndefined();
  });

  it('filters by brandId', async () => {
    const where = await service.buildWhere({ brandId: 'b1' } as any);
    expect(where.brandId).toBe('b1');
  });

  // The admin needs a way to find the products that still have no brand, since
  // that is the set the backfill could not link.
  it('filters for items with no brand when brandId is the special "none" value', async () => {
    const where = await service.buildWhere({ brandId: 'none' } as any);
    expect(where.brandId).toBeNull();
  });

  it('still matches the free-text brand column in search', async () => {
    const where = await service.buildWhere({ search: 'EGEC' } as any);
    expect(where.OR).toContainEqual({ brand: { contains: 'EGEC' } });
  });
});

describe('ItemsAdminService.search', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ItemsAdminService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category', 'brand']);
    prisma.item.findMany.mockResolvedValue([]);
    prisma.item.count.mockResolvedValue(0);
    service = new ItemsAdminService(prisma as any, {} as any);
  });

  // Without this the admin table's Brand column renders the stale text column
  // for every row, since brandRef would never be loaded.
  it('loads the linked brand so the table can show it', async () => {
    await service.search({} as any);

    expect(prisma.item.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ brandRef: true }),
      }),
    );
  });

  it('still loads the category with its parent', async () => {
    await service.search({} as any);

    expect(prisma.item.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          category: { include: { parent: true } },
        }),
      }),
    );
  });
});
