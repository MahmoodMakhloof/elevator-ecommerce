import { CatalogRankingService, scoreItem, RankingSignals } from './catalog-ranking.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const signals = (over: Partial<RankingSignals> = {}): RankingSignals => ({
  inStock: false,
  priced: false,
  orders: 0,
  favorites: 0,
  reviews: 0,
  listings: 0,
  hasImage: false,
  ...over,
});

describe('scoreItem', () => {
  it('a purchasable item outranks any unpurchasable one, however popular', () => {
    const purchasable = scoreItem(signals({ inStock: true, priced: true, listings: 1 }));
    const popularButGone = scoreItem(
      signals({ priced: true, orders: 500, favorites: 500, reviews: 500, listings: 50, hasImage: true }),
    );
    expect(purchasable).toBeGreaterThan(popularButGone);
  });

  it('a priced (quotable) item outranks an unpriced one', () => {
    expect(scoreItem(signals({ priced: true }))).toBeGreaterThan(
      scoreItem(signals({ hasImage: true, listings: 0 })),
    );
  });

  it('within a tier, items that sold rank above items that did not', () => {
    const base = signals({ inStock: true, priced: true, listings: 1 });
    expect(scoreItem({ ...base, orders: 3 })).toBeGreaterThan(scoreItem(base));
    expect(scoreItem({ ...base, orders: 3 })).toBeGreaterThan(
      scoreItem({ ...base, favorites: 3, reviews: 3, hasImage: true }),
    );
  });

  it('favorites, reviews, supplier count and a photo each add a little', () => {
    const base = signals({ inStock: true, priced: true, listings: 1 });
    for (const bump of [{ favorites: 1 }, { reviews: 1 }, { listings: 2 }, { hasImage: true }]) {
      expect(scoreItem({ ...base, ...bump })).toBeGreaterThan(scoreItem(base));
    }
  });

  it('popularity signals saturate so one runaway item cannot distort the scale', () => {
    const base = signals({ inStock: true, priced: true, listings: 1 });
    expect(scoreItem({ ...base, orders: 1_000 })).toBe(scoreItem({ ...base, orders: 10_000 }));
    expect(scoreItem({ ...base, favorites: 1_000 })).toBe(scoreItem({ ...base, favorites: 10_000 }));
  });
});

describe('CatalogRankingService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: CatalogRankingService;

  const row = (
    id: string,
    over: {
      listings?: { stock: number; reservedStock: number }[];
      orders?: number;
      favorites?: number;
      reviews?: number;
      images?: string[] | null;
      createdAt?: Date;
    } = {},
  ) => ({
    id,
    createdAt: over.createdAt ?? new Date('2026-01-01'),
    images: over.images ?? null,
    supplierListings: over.listings ?? [],
    _count: {
      orderItems: over.orders ?? 0,
      favorites: over.favorites ?? 0,
      reviews: over.reviews ?? 0,
    },
  });

  beforeEach(() => {
    prisma = createMockPrisma(['item']);
    service = new CatalogRankingService(prisma as any);
  });

  it('orders the catalogue: purchasable first, then sold, then quotable, then the rest', async () => {
    prisma.item.findMany.mockResolvedValue([
      row('unpriced-new', { createdAt: new Date('2026-06-01') }),
      row('quotable', { listings: [{ stock: 0, reservedStock: 0 }] }),
      row('in-stock', { listings: [{ stock: 2, reservedStock: 0 }] }),
      row('in-stock-sold', { listings: [{ stock: 2, reservedStock: 0 }], orders: 4 }),
      row('unpriced-old', { createdAt: new Date('2025-01-01') }),
    ]);

    const ranking = await service.rank();

    expect(ranking.orderedIds).toEqual([
      'in-stock-sold',
      'in-stock',
      'quotable',
      'unpriced-new',
      'unpriced-old',
    ]);
  });

  it('stock reserved for pending orders does not count as purchasable', async () => {
    prisma.item.findMany.mockResolvedValue([
      row('all-reserved', { listings: [{ stock: 3, reservedStock: 3 }] }),
      row('free', { listings: [{ stock: 3, reservedStock: 2 }] }),
    ]);

    const ranking = await service.rank();

    expect([...ranking.inStockIds]).toEqual(['free']);
    expect(ranking.orderedIds).toEqual(['free', 'all-reserved']);
  });

  it('only counts listings the pricing engine would: ACTIVE, from active verified suppliers', async () => {
    prisma.item.findMany.mockResolvedValue([]);

    await service.rank();

    expect(prisma.item.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          supplierListings: {
            where: { status: 'ACTIVE', supplier: { isActive: true, isVerified: true } },
            select: { stock: true, reservedStock: true },
          },
          _count: {
            select: {
              orderItems: { where: { order: { status: { not: 'CANCELLED' } } } },
              favorites: true,
              reviews: { where: { isPublic: true } },
            },
          },
        }),
      }),
    );
  });

  it('caches the ranking briefly so a catalogue page does not re-scan every item', async () => {
    prisma.item.findMany.mockResolvedValue([row('a')]);

    await service.rank();
    await service.rank();

    expect(prisma.item.findMany).toHaveBeenCalledTimes(1);
  });

  it('invalidate() forces the next rank() to re-read', async () => {
    prisma.item.findMany.mockResolvedValue([row('a')]);

    await service.rank();
    service.invalidate();
    await service.rank();

    expect(prisma.item.findMany).toHaveBeenCalledTimes(2);
  });

  it('positions() maps ids to their rank, unknown ids get none', async () => {
    prisma.item.findMany.mockResolvedValue([row('b'), row('a', { images: ['x.jpg'] })]);

    const ranking = await service.rank();

    expect(ranking.position.get('a')).toBe(0);
    expect(ranking.position.get('b')).toBe(1);
    expect(ranking.position.get('zzz')).toBeUndefined();
  });
});
