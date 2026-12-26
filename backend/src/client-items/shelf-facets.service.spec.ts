import { ShelfFacetsService } from './shelf-facets.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const category = { id: 'c1', slug: 'geared-machines', name: 'Geared', nameAr: 'ماكينات جير', image: null };
const row = (id: string, nameAr: string, hp: number, brand: string | null, over: object = {}) => ({
  id,
  slug: id,
  name: id,
  nameAr,
  images: [],
  specifications: { القدرة: `${hp} حصان` },
  updatedAt: new Date(`2026-12-${String(hp + 1).padStart(2, '0')}`),
  category,
  brandRef: brand ? { slug: brand, name: brand, nameAr: brand, country: null, isActive: true } : null,
  ...over,
});

describe('ShelfFacetsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: ShelfFacetsService;
  beforeEach(() => {
    prisma = createMockPrisma(['item']);
    prisma.item.findMany.mockResolvedValue([
      row('m10', 'ماكينة مصعد 10 حصان', 10, 'sicor'),
      row('m9', 'ماكينة مصعد 9 حصان', 9, 'sicor'),
      row('n10', 'ماكينة مصعد جديدة 10 حصان', 10, null),
      row('o10', 'ماكينة مصعد ياباني 10 حصان', 10, 'fuji', { specifications: ['not a map'] }),
      row('p10', 'ماكينة مصعد يوناني 10 حصان', 10, 'gone', { brandRef: { slug: 'gone', name: 'gone', nameAr: null, country: null, isActive: false } }),
      row('x', 'باب', 0, 'sicor', { category: { ...category, id: 'c2', slug: 'doors' } }),
    ]);
    service = new ShelfFacetsService(prisma as any);
  });

  it('reads what customers can see only, once a minute', async () => {
    await Promise.all([service.shelf('geared-machines'), service.all(), service.similarIds('m9', 4)]);
    expect(prisma.item.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.item.findMany.mock.calls[0][0].where).toEqual({ isActive: true, category: { isActive: true } });
    service.invalidate();
    await service.all();
    expect(prisma.item.findMany).toHaveBeenCalledTimes(2);
  });

  it('names every product of a shelf, sizes in order, each with its choices', async () => {
    const shelf = (await service.shelf('geared-machines'))!;
    expect(shelf.shelf).toEqual(category);
    expect(shelf.total).toBe(5);
    expect(shelf.facets.map((f) => [f.slug, f.count])).toEqual([['10-hp', 3]]);
    expect(shelf.models.map((m) => m.id).indexOf('m9')).toBeLessThan(shelf.models.map((m) => m.id).indexOf('m10'));
    expect(shelf.models.find((m) => m.id === 'm10')).toEqual({ id: 'm10', slug: 'm10', name: 'm10', nameAr: 'ماكينة مصعد 10 حصان', brand: { slug: 'sicor', name: 'sicor', nameAr: 'sicor' }, facets: ['10-hp'], facts: { power: '10 حصان' } });
    // A maker taken off the site has no page to lead to.
    expect(shelf.models.find((m) => m.id === 'p10')!.brand).toBeNull();
    expect(await service.shelf('nothing')).toBeNull();
  });

  it('finds the products of a choice, of several at once, and of none', async () => {
    expect((await service.idsOf('c1', ['10-hp'])).sort()).toEqual(['m10', 'n10', 'p10']);
    expect(await service.idsOf('c1', ['10-hp', 'nonsense'])).toEqual([]);
    expect(await service.idsOf('elsewhere', ['10-hp'])).toEqual([]);
  });

  it('says when each shelf and each choice last changed', async () => {
    prisma.item.findMany.mockResolvedValue([row('a', 'ماكينة 9 حصان', 9, null), ...['b', 'c', 'd'].map((id) => row(id, 'ماكينة 10 حصان', 10, null)), row('e', 'ماكينة 20 حصان', 20, null)]);
    service.invalidate();
    const [shelf] = await service.all();
    expect([shelf.shelf, shelf.updatedAt.toISOString().slice(0, 10)]).toEqual(['geared-machines', '2026-12-21']);
    expect(shelf.facets.map((f) => [f.slug, f.updatedAt.toISOString().slice(0, 10)])).toEqual([['10-hp', '2026-12-11']]);
  });

  it('knows what stands next to a product on its own shelf', async () => {
    expect((await service.similarIds('m9', 8)).sort()).toEqual(['m10', 'n10', 'o10', 'p10']);
    expect(await service.similarIds('hidden', 8)).toEqual([]);
  });
});
