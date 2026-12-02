import { categoryAvailableIn, cleanCountryList, filterServiceCategorySlugs, listActiveServiceCategories } from './service-categories';

describe('service categories', () => {
  it('a category without countries is offered everywhere', () => {
    expect(categoryAvailableIn(null, 'SA')).toBe(true);
    expect(categoryAvailableIn([], 'SA')).toBe(true);
    expect(categoryAvailableIn(['EG', 'sa'], 'SA')).toBe(true);
    expect(categoryAvailableIn(['EG'], 'SA')).toBe(false);
    expect(categoryAvailableIn(['EG'], undefined)).toBe(true);
  });

  it('cleans country lists', () => {
    expect(cleanCountryList(['eg', 'EG', ' sa ', 'XXX', 3])).toEqual(['EG', 'SA']);
    expect(cleanCountryList('EG')).toEqual([]);
  });

  it('lists active categories for a country (helper for other modules)', async () => {
    const prisma = {
      serviceCategory: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'a', slug: 'installation', group: 'ELEVATOR', countries: null },
          { id: 'b', slug: 'cranes-transport', group: 'LOGISTICS', countries: ['EG'] },
        ]),
      },
    };
    const sa = await listActiveServiceCategories(prisma, 'SA');
    expect(sa.map((c) => c.slug)).toEqual(['installation']);
    expect((sa[0] as any).countries).toBeUndefined();
    const all = await listActiveServiceCategories(prisma);
    expect(all).toHaveLength(2);
    expect(prisma.serviceCategory.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true } }));
  });

  it('filters tender slugs to active categories offered in the country', async () => {
    const prisma = {
      serviceCategory: {
        findMany: async () => [
          { id: '1', slug: 'installation', countries: null },
          { id: '2', slug: 'motor-rewinding', countries: ['EG'] },
          { id: '3', slug: 'cranes-transport', countries: null },
        ],
      },
    };
    expect(await filterServiceCategorySlugs(prisma, [' Installation ', 'motor-rewinding', 'nope', 'installation'], 'EG')).toEqual(['installation', 'motor-rewinding']);
    expect(await filterServiceCategorySlugs(prisma, ['motor-rewinding', 'cranes-transport'], 'SA')).toEqual(['cranes-transport']);
    expect(await filterServiceCategorySlugs(prisma, 'installation', 'EG')).toEqual([]);
  });
});
