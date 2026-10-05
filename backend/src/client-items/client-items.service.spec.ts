import { NotFoundException } from '@nestjs/common';
import { ClientItemsService } from './client-items.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const dbItem = (id: string) => ({
  id,
  name: `Item ${id}`,
  nameAr: null,
  description: null,
  descriptionAr: null,
  brand: 'Montra',
  specifications: null,
  images: ['a.jpg'],
  category: { id: 'c1', name: 'Cat', nameAr: null },
});

describe('ClientItemsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let pricingEngine: { getItemPrice: jest.Mock };
  let catalogSearch: { search: jest.Mock };
  let service: ClientItemsService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category']);
    // No children unless a test says otherwise, so the descendant walk terminates.
    prisma.category.findMany.mockResolvedValue([]);
    pricingEngine = { getItemPrice: jest.fn() };
    catalogSearch = { search: jest.fn() };
    service = new ClientItemsService(prisma as any, pricingEngine as any, catalogSearch as any);
  });

  describe('findAll', () => {
    it('applies categoryId filter and page/limit skip-take math', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      prisma.item.count.mockResolvedValue(0);

      const res = await service.findAll({ categoryId: 'c1', page: 3, limit: 5 });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { categoryId: { in: ['c1'] }, isActive: true },
          skip: 10, // (3 - 1) * 5
          take: 5,
        }),
      );
      expect(prisma.item.count).toHaveBeenCalledWith({
        where: { categoryId: { in: ['c1'] }, isActive: true },
      });
      expect(res).toEqual({ items: [], total: 0, page: 3, limit: 5 });
    });

    it('filtering by a parent category includes its descendants', async () => {
      // Items hang off leaf categories, so an exact match on a parent finds
      // nothing — browsing "Doors" must reach the doors in its subcategories.
      prisma.category.findMany
        .mockResolvedValueOnce([{ id: 'child-a' }, { id: 'child-b' }])
        .mockResolvedValueOnce([{ id: 'grandchild' }])
        .mockResolvedValue([]);
      prisma.item.findMany.mockResolvedValue([]);
      prisma.item.count.mockResolvedValue(0);

      await service.findAll({ categoryId: 'root', page: 1, limit: 20 });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { categoryId: { in: ['root', 'child-a', 'child-b', 'grandchild'] }, isActive: true },
        }),
      );
    });

    it('a cycle in the category tree cannot loop forever', async () => {
      // Defensive: bad data must not hang the request.
      prisma.category.findMany.mockResolvedValue([{ id: 'a' }]);
      prisma.item.findMany.mockResolvedValue([]);
      prisma.item.count.mockResolvedValue(0);

      await service.findAll({ categoryId: 'a', page: 1, limit: 20 });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { categoryId: { in: ['a'] }, isActive: true } }),
      );
    });

    it('featured=true orders by supplier-listing count descending', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      prisma.item.count.mockResolvedValue(0);

      await service.findAll({ page: 1, limit: 20, featured: true });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ supplierListings: { _count: 'desc' } }, { createdAt: 'desc' }],
        }),
      );
    });

    describe('search', () => {
      beforeEach(() => {
        pricingEngine.getItemPrice.mockResolvedValue({
          finalPrice: 10,
          stockAvailability: { totalStock: 1, lowestLeadTime: 1 },
        });
      });

      it('pages through the ranked ids in rank order, after the other filters', async () => {
        catalogSearch.search.mockResolvedValue({ ids: ['best', 'hidden', 'mid', 'worst'] });
        // The DB drops 'hidden' (e.g. another category) and returns rows unordered.
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'worst' }, { id: 'best' }, { id: 'mid' }])
          .mockResolvedValueOnce([dbItem('mid'), dbItem('worst')]);

        const res = await service.findAll({ search: 'قلون', categoryId: 'c1', page: 2, limit: 1 });

        expect(catalogSearch.search).toHaveBeenCalledWith('قلون');
        expect(prisma.item.findMany).toHaveBeenNthCalledWith(1, {
          where: {
            isActive: true,
            categoryId: { in: ['c1'] },
            id: { in: ['best', 'hidden', 'mid', 'worst'] },
          },
          select: { id: true },
        });
        expect(prisma.item.findMany).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({ where: { id: { in: ['mid'] } } }),
        );
        expect(res.items.map((i) => i.id)).toEqual(['mid']);
        expect(res.total).toBe(3);
        expect(res).not.toHaveProperty('didYouMean');
      });

      it('passes the correction through as didYouMean', async () => {
        catalogSearch.search.mockResolvedValue({ ids: ['lock'], didYouMean: 'كالون' });
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'lock' }])
          .mockResolvedValueOnce([dbItem('lock')]);

        const res = await service.findAll({ search: 'كالوم', page: 1, limit: 20 });

        expect(res.didYouMean).toBe('كالون');
        expect(res.items.map((i) => i.id)).toEqual(['lock']);
      });

      it('returns an empty page without querying items when nothing matches', async () => {
        catalogSearch.search.mockResolvedValue({ ids: [] });

        const res = await service.findAll({ search: 'zzz', page: 1, limit: 20 });

        expect(res).toEqual({ items: [], total: 0, page: 1, limit: 20 });
        expect(prisma.item.findMany).not.toHaveBeenCalled();
      });

      it('a query with nothing searchable in it lists like no search', async () => {
        catalogSearch.search.mockResolvedValue(null);
        prisma.item.findMany.mockResolvedValue([]);
        prisma.item.count.mockResolvedValue(0);

        await service.findAll({ search: '!!', page: 1, limit: 20 });

        expect(prisma.item.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { isActive: true }, skip: 0, take: 20 }),
        );
      });
    });

    it('maps engine pricing into the client DTO without supplier internals', async () => {
      prisma.item.findMany.mockResolvedValue([dbItem('i1')]);
      prisma.item.count.mockResolvedValue(1);
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 1212,
        stockAvailability: { totalStock: 15, lowestLeadTime: 2 },
        selectedSupplierId: 'SECRET',
        internalSupplierPrice: 1000,
      });

      const res = await service.findAll({ page: 1, limit: 20 });

      expect(res.items[0]).toEqual(
        expect.objectContaining({
          id: 'i1',
          finalPrice: 1212,
          stockAvailability: { totalStock: 15, lowestLeadTime: 2, isAvailable: true },
        }),
      );
      expect(JSON.stringify(res.items[0])).not.toContain('SECRET');
      expect(JSON.stringify(res.items[0])).not.toContain('internalSupplierPrice');
    });

    it('degrades items whose pricing throws to price 0 / unavailable instead of failing the list', async () => {
      prisma.item.findMany.mockResolvedValue([dbItem('i1'), dbItem('i2')]);
      prisma.item.count.mockResolvedValue(2);
      pricingEngine.getItemPrice
        .mockResolvedValueOnce({
          finalPrice: 100,
          stockAvailability: { totalStock: 1, lowestLeadTime: 1 },
        })
        .mockRejectedValueOnce(new Error('no listings'));

      const res = await service.findAll({ page: 1, limit: 20 });

      const broken = res.items.find((i) => i.id === 'i2')!;
      expect(broken.finalPrice).toBe(0);
      expect(broken.stockAvailability).toEqual({
        totalStock: 0,
        lowestLeadTime: 999,
        isAvailable: false,
      });
    });
  });

  describe('findOne', () => {
    it('404s when the item does not exist and never prices it', async () => {
      prisma.item.findFirst.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
      expect(pricingEngine.getItemPrice).not.toHaveBeenCalled();
    });

    it('renders an item with no supplier listing as unpriced instead of failing', async () => {
      // A quote-only catalogue has no listings at all, so this is the normal
      // case, not an error. Throwing here made every product page unopenable
      // while the grid happily showed the same items as unpriced.
      prisma.item.findFirst.mockResolvedValue(dbItem('i1'));
      pricingEngine.getItemPrice.mockRejectedValue(new Error('No active supplier listings'));

      const res = await service.findOne('i1');

      expect(res.id).toBe('i1');
      expect(res.finalPrice).toBe(0);
      expect(res.stockAvailability).toEqual({
        totalStock: 0,
        lowestLeadTime: 999,
        isAvailable: false,
      });
    });

    it('returns the DTO with isAvailable derived from totalStock', async () => {
      prisma.item.findFirst.mockResolvedValue(dbItem('i1'));
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 500,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });

      const res = await service.findOne('i1', 'client-9');

      expect(pricingEngine.getItemPrice).toHaveBeenCalledWith('i1', 'client-9');
      expect(res.stockAvailability.isAvailable).toBe(false);
      expect(res.category).toEqual({ id: 'c1', name: 'Cat', nameAr: null });
    });
  });

  describe('checkAvailability', () => {
    it('flags the lines a stale cart can no longer fulfil', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Guide Shoe', nameAr: 'حذاء دليل' },
        { id: 'i2', name: 'Rope', nameAr: null },
      ]);
      pricingEngine.getItemPrice.mockImplementation(async (id: string) => ({
        finalPrice: 100,
        stockAvailability: {
          totalStock: id === 'i1' ? 0 : 2,
          lowestLeadTime: 1,
        },
      }));

      const res = await service.checkAvailability([
        { itemId: 'i1', quantity: 1 },
        { itemId: 'i2', quantity: 5 },
      ]);

      expect(res[0]).toMatchObject({
        itemId: 'i1',
        nameAr: 'حذاء دليل',
        available: 0,
        exists: true,
        isAvailable: false,
        isEnough: false,
      });
      expect(res[1]).toMatchObject({
        itemId: 'i2',
        available: 2,
        requested: 5,
        isAvailable: true,
        isEnough: false,
      });
    });

    it('reports a de-listed product as gone instead of throwing', async () => {
      // A cart persisted in the browser can outlive the product it holds; one
      // dead line must not blank out the whole cart check.
      prisma.item.findMany.mockResolvedValue([]);

      const res = await service.checkAvailability([
        { itemId: 'ghost', quantity: 1 },
      ]);

      expect(pricingEngine.getItemPrice).not.toHaveBeenCalled();
      expect(res[0]).toMatchObject({
        itemId: 'ghost',
        exists: false,
        available: 0,
        isAvailable: false,
        isEnough: false,
      });
    });

    it('treats an unpriceable item (no active listing) as out of stock', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Guide Shoe', nameAr: null },
      ]);
      pricingEngine.getItemPrice.mockRejectedValue(new Error('no listings'));

      const res = await service.checkAvailability([
        { itemId: 'i1', quantity: 1 },
      ]);

      expect(res[0]).toMatchObject({ exists: true, available: 0, isEnough: false });
    });

    it('prices each distinct item once across duplicate cart lines', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Guide Shoe', nameAr: null },
      ]);
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 100,
        stockAvailability: { totalStock: 4, lowestLeadTime: 1 },
      });

      const res = await service.checkAvailability([
        { itemId: 'i1', quantity: 1 },
        { itemId: 'i1', quantity: 9 },
      ]);

      expect(pricingEngine.getItemPrice).toHaveBeenCalledTimes(1);
      expect(res.map((r) => r.isEnough)).toEqual([true, false]);
    });
  });
});
