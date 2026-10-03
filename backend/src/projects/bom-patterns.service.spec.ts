import { BomPatternsService, ADMIN_CATALOG_TTL_MS } from './bom-patterns.service';

describe('BomPatternsService', () => {
  const catalog = [
    { id: 'i1', name: 'IT 10', categoryId: 'c1', categoryParentId: null, brandId: null,
      specifications: { 'المنشأ': 'إيطالي' }, minSupplierPrice: 10 },
  ];
  let resolver: { loadCatalog: jest.Mock };
  let prisma: any;
  let service: BomPatternsService;
  const alt = { label: 'x', categoryId: 'c1', specs: [{ key: 'المنشأ', op: 'eq', value: 'إيطالي' }] };

  beforeEach(() => {
    resolver = { loadCatalog: jest.fn().mockResolvedValue(catalog) };
    prisma = {
      bomPattern: {
        create: jest.fn().mockResolvedValue({ id: 'p1', items: [] }),
        findUnique: jest.fn().mockResolvedValue({ id: 'p1', items: [], coverageExclusions: null }),
      },
      category: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', name: 'c', nameAr: 'c', parentId: null }]) },
    };
    service = new BomPatternsService(prisma, resolver as any);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('admin catalogue cache (R14)', () => {
    it('reuses one catalogue load across previews and coverage within the TTL', async () => {
      const results = await Promise.all([1, 2, 3].map(() => service.previewAlternative(alt)));
      expect(results.every((r) => r.matchCount === 1)).toBe(true);
      await service.coverage('p1');
      expect(resolver.loadCatalog).toHaveBeenCalledTimes(1);
    });

    it('reloads once the TTL has passed', async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      await service.previewAlternative(alt);
      now.mockReturnValue(1_000_000 + ADMIN_CATALOG_TTL_MS + 1);
      await service.previewAlternative(alt);
      expect(resolver.loadCatalog).toHaveBeenCalledTimes(2);
    });

    it('does not cache a failed load', async () => {
      resolver.loadCatalog.mockRejectedValueOnce(new Error('db down'));
      await expect(service.previewAlternative(alt)).rejects.toThrow('db down');
      await service.previewAlternative(alt);
      expect(resolver.loadCatalog).toHaveBeenCalledTimes(2);
    });
  });

  it('normalises coverageExclusions on create', async () => {
    await service.create({ name: 'p', coverageExclusions: { categoryIds: ['c1', 5, null], itemIds: 'nope' } as any });
    expect(prisma.bomPattern.create.mock.calls[0][0].data.coverageExclusions).toEqual({
      categoryIds: ['c1'],
      itemIds: [],
    });
  });
});
