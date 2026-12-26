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
  let pricingEngine: {
    getItemPrice: jest.Mock;
    getCustomerItemPrice: jest.Mock;
    getProPricingContext: jest.Mock;
    applyProOverlay: jest.Mock;
  };
  let catalogSearch: { search: jest.Mock };
  let ranking: { rank: jest.Mock };
  let shelves: { idsOf: jest.Mock; similarIds: jest.Mock };
  let service: ClientItemsService;

  const rankingOf = (orderedIds: string[], inStockIds: string[] = []) => ({
    orderedIds,
    position: new Map(orderedIds.map((id, i) => [id, i])),
    inStockIds: new Set(inStockIds),
  });

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category']);
    // No children unless a test says otherwise, so the descendant walk terminates.
    prisma.category.findMany.mockResolvedValue([]);
    pricingEngine = {
      getItemPrice: jest.fn(),
      getCustomerItemPrice: jest.fn(),
      // Lists resolve the pro context once; null = regular prices.
      getProPricingContext: jest.fn().mockResolvedValue(null),
      applyProOverlay: jest.fn((regular: any) => regular),
    };
    // Customer prices delegate to the same stub (no pro pricing in these specs).
    pricingEngine.getCustomerItemPrice.mockImplementation((id: string, c?: string) => pricingEngine.getItemPrice(id, c));
    catalogSearch = { search: jest.fn() };
    ranking = { rank: jest.fn().mockResolvedValue(rankingOf([])) };
    shelves = { idsOf: jest.fn().mockResolvedValue([]), similarIds: jest.fn().mockResolvedValue([]) };
    service = new ClientItemsService(
      prisma as any,
      pricingEngine as any,
      catalogSearch as any,
      ranking as any,
      shelves as any,
    );
  });

  describe('choices of a shelf and near products', () => {
    beforeEach(() => pricingEngine.getItemPrice.mockResolvedValue({ finalPrice: 0, stockAvailability: { totalStock: 0, lowestLeadTime: 1 } }));

    it('keeps the products of the choices beside every other filter', async () => {
      shelves.idsOf.mockResolvedValue(['b']);
      prisma.item.findMany.mockResolvedValue([]);
      await service.findAll({ page: 1, limit: 20, categoryId: 'c1', facets: ['italian'], inStock: false });
      expect(shelves.idsOf).toHaveBeenCalledWith('c1', ['italian']);
      expect(prisma.item.findMany.mock.calls[0][0].where).toEqual({ isActive: true, categoryId: { in: ['c1'] }, AND: [{ id: { in: ['b'] } }] });
      // A search sets `id` itself; the choice must survive it.
      catalogSearch.search.mockResolvedValue({ ids: ['a', 'b'] });
      await service.findAll({ page: 1, limit: 20, categoryId: 'c1', facets: ['italian'], search: 'x' });
      expect(prisma.item.findMany.mock.calls.at(-1)![0].where).toMatchObject({ AND: [{ id: { in: ['b'] } }], id: { in: ['a', 'b'] } });
    });

    it('asks nothing about choices when none is made', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      await service.findAll({ page: 1, limit: 20, categoryId: 'c1' });
      expect(shelves.idsOf).not.toHaveBeenCalled();
    });

    it('prices the near products in their order', async () => {
      shelves.similarIds.mockResolvedValue(['b', 'a']);
      prisma.item.findMany.mockResolvedValue([dbItem('a'), dbItem('b')]);
      expect((await service.findSimilar('x', 8)).map((i) => i.id)).toEqual(['b', 'a']);
      // Those with a picture stand first; the order holds otherwise.
      shelves.similarIds.mockResolvedValue(['c', 'b', 'a']);
      prisma.item.findMany.mockResolvedValue([dbItem('a'), dbItem('b'), { ...dbItem('c'), images: [] }]);
      expect((await service.findSimilar('x', 8)).map((i) => i.id)).toEqual(['b', 'a', 'c']);
      shelves.similarIds.mockResolvedValue([]);
      expect(await service.findSimilar('alone', 8)).toEqual([]);
    });
  });

  it('lists every product for the sitemap with its first picture', async () => {
    const updatedAt = new Date('2026-12-26T10:00:00Z');
    prisma.item.findMany.mockResolvedValue([
      { id: 'a', slug: 'سيكور', updatedAt, images: ['/uploads/1.webp', '/uploads/2.webp'] },
      { id: 'b', slug: null, updatedAt, images: null },
    ]);
    expect(await service.findAllForSitemap()).toEqual([
      { id: 'a', slug: 'سيكور', updatedAt, image: '/uploads/1.webp' },
      { id: 'b', slug: null, updatedAt, image: null },
    ]);
  });

  describe('findParts', () => {
    const shelf = (slug: string) => ({ id: `id-${slug}`, slug, name: slug, nameAr: slug, image: null });
    beforeEach(() => {
      prisma.category.findMany.mockImplementation((q: any) => Promise.resolve(q.where.slug ? q.where.slug.in.filter((s: string) => s !== 'gone').map(shelf) : []));
      prisma.item.findMany.mockImplementation((q: any) => Promise.resolve(q.where.id ? q.where.id.in.map(dbItem) : [{ id: 'a' }, { id: 'b' }, { id: 'c' }]));
      pricingEngine.getItemPrice.mockResolvedValue({ finalPrice: 10, stockAvailability: { totalStock: 1, lowestLeadTime: 1 } });
      ranking.rank.mockResolvedValue(rankingOf(['c', 'a', 'b']));
    });

    it('answers in the order asked, the best placed first, and says how many there are', async () => {
      const [cams, none, gone, ropes] = await service.findParts([{ shelf: 'door-cams', words: [] }, null, { shelf: 'gone', words: [] }, { shelf: 'rope-attachments', words: ['شداد'] }], 2);
      expect(cams).toMatchObject({ shelf: { slug: 'door-cams' }, total: 3 });
      expect(cams?.items.map((x) => x.id)).toEqual(['c', 'a']);
      expect(none).toBeNull();
      expect(gone).toBeNull();
      expect(ropes?.shelf.slug).toBe('rope-attachments');
      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true, categoryId: { in: ['id-rope-attachments'] }, AND: [{ nameAr: { contains: 'شداد' } }] } }),
      );
    });

    it('reads a part asked twice once, and sends no description or supplier', async () => {
      const [x, y] = await service.findParts([{ shelf: 'relays', words: [] }, { shelf: 'relays', words: [] }], 1);
      expect(x).toBe(y);
      expect(pricingEngine.getItemPrice).toHaveBeenCalledTimes(1);
      expect(Object.keys(x!.items[0]).sort()).toEqual(['category', 'finalPrice', 'id', 'images', 'name', 'nameAr', 'slug', 'stockAvailability']);
    });

    it('reads no shelf when nothing is asked', async () => {
      expect(await service.findParts([], 3)).toEqual([]);
      expect(prisma.category.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('applies categoryId filter and page/limit skip-take math', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      prisma.item.count.mockResolvedValue(0);

      const res = await service.findAll({ categoryId: 'c1', page: 3, limit: 5, sort: 'newest' });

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

    describe('verified pro prices in lists', () => {
      const ctx = { proType: 'TECHNICIAN', waiverPct: 50, minimumMarginRate: 0.01, proMinMarginPct: 0 };
      beforeEach(() => {
        prisma.item.findMany.mockResolvedValue([dbItem('i1'), dbItem('i2')]);
        prisma.item.count.mockResolvedValue(2);
        pricingEngine.getItemPrice.mockResolvedValue({
          finalPrice: 1050,
          internalSupplierPrice: 1000,
          commission: 50,
          stockAvailability: { totalStock: 3, lowestLeadTime: 1 },
        });
      });

      it('guests: no pro lookup, regular prices, no badge', async () => {
        const res = await service.findAll({ page: 1, limit: 20, sort: 'newest' });
        expect(pricingEngine.getProPricingContext).not.toHaveBeenCalled();
        expect(res.items.map((i) => i.finalPrice)).toEqual([1050, 1050]);
        expect(res.items[0].proDiscountType).toBeUndefined();
        expect(res.items[0].regularPrice).toBeUndefined();
      });

      it('a verified pro: context resolved ONCE per request, overlaid on each regular price', async () => {
        pricingEngine.getProPricingContext.mockResolvedValue(ctx);
        pricingEngine.applyProOverlay.mockImplementation((regular: any, c: any) =>
          c ? { ...regular, finalPrice: 1025, regularPrice: regular.finalPrice, proType: c.proType } : regular,
        );

        const res = await service.findAll({ page: 1, limit: 20, sort: 'newest' }, 'pro-1');

        expect(pricingEngine.getProPricingContext).toHaveBeenCalledTimes(1);
        expect(pricingEngine.getProPricingContext).toHaveBeenCalledWith('pro-1');
        // Regular pricing per item (no per-user call per item), then the overlay.
        expect(pricingEngine.getCustomerItemPrice).not.toHaveBeenCalled();
        expect(pricingEngine.getItemPrice).toHaveBeenCalledTimes(2);
        expect(pricingEngine.applyProOverlay).toHaveBeenCalledTimes(2);
        expect(pricingEngine.applyProOverlay).toHaveBeenCalledWith(expect.objectContaining({ finalPrice: 1050 }), ctx);
        expect(res.items[0]).toMatchObject({ finalPrice: 1025, regularPrice: 1050, proDiscountType: 'TECHNICIAN' });
      });

      it('a signed-in non-pro (null context) sees exactly the guest list', async () => {
        const res = await service.findAll({ page: 1, limit: 20, sort: 'newest' }, 'user-1');
        expect(pricingEngine.getProPricingContext).toHaveBeenCalledWith('user-1');
        expect(pricingEngine.applyProOverlay).toHaveBeenCalledWith(expect.anything(), null);
        expect(res.items[0].proDiscountType).toBeUndefined();
        expect(res.items[0].finalPrice).toBe(1050);
      });

      it('ids re-reads exactly those active items in the given order', async () => {
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'i2' }, { id: 'i1' }]) // allowed (active)
          .mockResolvedValueOnce([dbItem('i1'), dbItem('i2')]); // page rows
        const res = await service.findAll({ page: 4, limit: 5, ids: ['i2', 'gone', 'i1', 'i2'] });
        expect(prisma.item.findMany).toHaveBeenNthCalledWith(1, {
          where: { isActive: true, id: { in: ['i2', 'gone', 'i1'] } },
          select: { id: true },
        });
        expect(res.items.map((i) => i.id)).toEqual(['i2', 'i1']);
        expect(res.total).toBe(2);
      });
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

        await service.findAll({ search: '!!', page: 1, limit: 20, sort: 'newest' });

        expect(prisma.item.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { isActive: true }, skip: 0, take: 20 }),
        );
      });
    });

    describe('recommended order (the default)', () => {
      beforeEach(() => {
        pricingEngine.getItemPrice.mockResolvedValue({
          finalPrice: 10,
          stockAvailability: { totalStock: 1, lowestLeadTime: 1 },
        });
      });

      it('pages the filtered ids in ranking order, not by createdAt', async () => {
        ranking.rank.mockResolvedValue(rankingOf(['sold', 'stocked', 'quotable', 'bare']));
        // The DB returns the category's ids unordered; 'sold' is in another category.
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'bare' }, { id: 'quotable' }, { id: 'stocked' }])
          .mockResolvedValueOnce([dbItem('quotable'), dbItem('stocked')]);

        const res = await service.findAll({ categoryId: 'c1', page: 1, limit: 2 });

        expect(prisma.item.findMany).toHaveBeenNthCalledWith(1, {
          where: { isActive: true, categoryId: { in: ['c1'] } },
          select: { id: true },
        });
        expect(res.items.map((i) => i.id)).toEqual(['stocked', 'quotable']);
        expect(res.total).toBe(3);
        expect(prisma.item.count).not.toHaveBeenCalled();
      });

      it('an item the ranking snapshot has not seen yet is still listed, after the ranked ones', async () => {
        ranking.rank.mockResolvedValue(rankingOf(['old']));
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'brand-new' }, { id: 'old' }])
          .mockResolvedValueOnce([dbItem('brand-new'), dbItem('old')]);

        const res = await service.findAll({ page: 1, limit: 20 });

        expect(res.items.map((i) => i.id)).toEqual(['old', 'brand-new']);
      });

      it('sort=newest keeps the createdAt order and never consults the ranking', async () => {
        prisma.item.findMany.mockResolvedValue([]);
        prisma.item.count.mockResolvedValue(0);

        await service.findAll({ page: 1, limit: 20, sort: 'newest' });

        expect(ranking.rank).not.toHaveBeenCalled();
        expect(prisma.item.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
        );
      });
    });

    describe('inStock=true', () => {
      beforeEach(() => {
        pricingEngine.getItemPrice.mockResolvedValue({
          finalPrice: 10,
          stockAvailability: { totalStock: 1, lowestLeadTime: 1 },
        });
      });

      it('restricts the recommended listing to purchasable items across the whole catalogue', async () => {
        ranking.rank.mockResolvedValue(
          rankingOf(['stocked-a', 'quotable', 'stocked-b', 'bare'], ['stocked-a', 'stocked-b']),
        );
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'stocked-b' }, { id: 'stocked-a' }])
          .mockResolvedValueOnce([dbItem('stocked-a'), dbItem('stocked-b')]);

        const res = await service.findAll({ page: 1, limit: 20, inStock: true });

        expect(prisma.item.findMany).toHaveBeenNthCalledWith(1, {
          where: { isActive: true, id: { in: ['stocked-a', 'stocked-b'] } },
          select: { id: true },
        });
        expect(res.items.map((i) => i.id)).toEqual(['stocked-a', 'stocked-b']);
        expect(res.total).toBe(2);
      });

      it('returns an empty page without a DB round-trip when nothing is purchasable', async () => {
        ranking.rank.mockResolvedValue(rankingOf(['quotable', 'bare'], []));

        const res = await service.findAll({ page: 1, limit: 20, inStock: true });

        expect(res).toEqual({ items: [], total: 0, page: 1, limit: 20 });
        expect(prisma.item.findMany).not.toHaveBeenCalled();
      });

      it('composes with sort=newest', async () => {
        ranking.rank.mockResolvedValue(rankingOf(['a', 'b'], ['b']));
        prisma.item.findMany.mockResolvedValue([]);
        prisma.item.count.mockResolvedValue(0);

        await service.findAll({ page: 1, limit: 20, inStock: true, sort: 'newest' });

        expect(prisma.item.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { isActive: true, id: { in: ['b'] } },
            orderBy: { createdAt: 'desc' },
          }),
        );
      });

      it('composes with search: the ranked hits are cut down to purchasable ones', async () => {
        ranking.rank.mockResolvedValue(rankingOf(['x', 'y', 'z'], ['y']));
        catalogSearch.search.mockResolvedValue({ ids: ['x', 'y', 'z'] });
        prisma.item.findMany
          .mockResolvedValueOnce([{ id: 'y' }])
          .mockResolvedValueOnce([dbItem('y')]);

        const res = await service.findAll({ search: 'كالون', page: 1, limit: 20, inStock: true });

        expect(prisma.item.findMany).toHaveBeenNthCalledWith(1, {
          where: { isActive: true, id: { in: ['y'] } },
          select: { id: true },
        });
        expect(res.items.map((i) => i.id)).toEqual(['y']);
        expect(res.total).toBe(1);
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

    it('marks a verified pro price with the badge type and the regular price', async () => {
      prisma.item.findFirst.mockResolvedValue(dbItem('i1'));
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 1025,
        regularPrice: 1050,
        proType: 'COMPANY',
        stockAvailability: { totalStock: 3, lowestLeadTime: 1 },
      });

      const res = await service.findOne('i1', 'client-9');

      expect(res.finalPrice).toBe(1025);
      expect(res.regularPrice).toBe(1050);
      expect(res.proDiscountType).toBe('COMPANY');
    });

    it('shows no badge when the price is not actually lower', async () => {
      prisma.item.findFirst.mockResolvedValue(dbItem('i1'));
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 1050,
        regularPrice: 1050,
        proType: 'TECHNICIAN',
        stockAvailability: { totalStock: 3, lowestLeadTime: 1 },
      });

      const res = await service.findOne('i1', 'client-9');

      expect(res.proDiscountType).toBeUndefined();
      expect(res.regularPrice).toBeUndefined();
    });
  });

  describe('checkAvailability', () => {
    it('returns the regular price next to a pro price for the cart', async () => {
      prisma.item.findMany.mockResolvedValue([{ id: 'i1', name: 'Guide Shoe', nameAr: null }]);
      pricingEngine.getItemPrice.mockResolvedValue({
        finalPrice: 1025,
        regularPrice: 1050,
        proType: 'TECHNICIAN',
        stockAvailability: { totalStock: 3, lowestLeadTime: 1 },
      });

      const [line] = await service.checkAvailability([{ itemId: 'i1', quantity: 1 }], 'client-9');

      expect(line.price).toBe(1025);
      expect(line.regularPrice).toBe(1050);
      expect(line.proDiscountType).toBe('TECHNICIAN');
    });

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
