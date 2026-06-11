import { StockService } from './stock.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for StockService.getStockSummary — the admin inventory
 * roll-up. The math under test: totalStock = sum of ACTIVE listing stock,
 * availableStock = total - reserved, averageSupplierPrice over listings with
 * a non-zero price, traderCount = ACTIVE listing count, and the EMPTY/LOW/OK
 * status thresholds against item.minStock. Verified with explicit numbers.
 *
 * NOTE: this service is read-only aggregation; it has no stock-mutation /
 * floor-at-zero path. The "negative adjustment cannot push stock below 0"
 * guarantee lives in SubOrdersService.assignSubOrderToTrader's race-safe
 * `stock: { gte: quantity }`-guarded updateMany, not here — see report.
 */
describe('StockService.getStockSummary', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: StockService;

  const makeItem = (overrides: Record<string, any> = {}) => ({
    id: 'item-1',
    name: 'Cabin Rail',
    nameAr: null,
    categoryId: 'cat-1',
    category: { name: 'Rails' },
    brand: null,
    images: null,
    minStock: 5,
    supplierListings: [],
    ...overrides,
  });

  const listing = (stock: number, reservedStock: number, supplierPrice: number) => ({
    status: 'ACTIVE',
    stock,
    reservedStock,
    supplierPrice,
  });

  beforeEach(() => {
    prisma = createMockPrisma(['item']);
    service = new StockService(prisma as any);
  });

  it('sums stock, derives availableStock, averages non-zero prices, counts traders', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({
        supplierListings: [
          listing(10, 2, 100),
          listing(5, 1, 200),
          listing(3, 0, 0), // zero price excluded from the average
        ],
      }),
    ]);

    const [summary] = await service.getStockSummary();

    expect(summary.totalStock).toBe(18); // 10 + 5 + 3
    expect(summary.availableStock).toBe(15); // 18 - (2 + 1 + 0)
    expect(summary.traderCount).toBe(3); // all three are ACTIVE
    expect(summary.averageSupplierPrice).toBe(150); // (100 + 200) / 2
    expect(summary.status).toBe('OK'); // 18 >= minStock 5
  });

  it('marks an item with zero total stock as EMPTY', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({ minStock: 5, supplierListings: [listing(0, 0, 100)] }),
    ]);
    const [summary] = await service.getStockSummary();
    expect(summary.totalStock).toBe(0);
    expect(summary.status).toBe('EMPTY');
  });

  it('marks an item below minStock (but above 0) as LOW', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({ minStock: 10, supplierListings: [listing(4, 0, 100)] }),
    ]);
    const [summary] = await service.getStockSummary();
    expect(summary.totalStock).toBe(4);
    expect(summary.status).toBe('LOW');
  });

  it('average is 0 when no listing carries a price', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({ supplierListings: [listing(5, 0, 0)] }),
    ]);
    const [summary] = await service.getStockSummary();
    expect(summary.averageSupplierPrice).toBe(0);
  });

  it('rounds the average price to two decimals', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({
        supplierListings: [listing(1, 0, 100), listing(1, 0, 100), listing(1, 0, 101)],
      }),
    ]);
    const [summary] = await service.getStockSummary();
    // (100 + 100 + 101) / 3 = 100.333... -> 100.33
    expect(summary.averageSupplierPrice).toBe(100.33);
  });

  it('filters the result set by status when a status filter is given', async () => {
    prisma.item.findMany.mockResolvedValue([
      makeItem({ id: 'ok', supplierListings: [listing(20, 0, 100)] }),
      makeItem({ id: 'empty', supplierListings: [listing(0, 0, 100)] }),
      makeItem({ id: 'low', minStock: 10, supplierListings: [listing(2, 0, 100)] }),
    ]);

    const empties = await service.getStockSummary({ status: 'EMPTY' });
    expect(empties.map((s) => s.itemId)).toEqual(['empty']);

    const lows = await service.getStockSummary({ status: 'LOW' });
    expect(lows.map((s) => s.itemId)).toEqual(['low']);
  });

  it('passes search and category filters through to the item query', async () => {
    prisma.item.findMany.mockResolvedValue([]);
    await service.getStockSummary({ search: 'rail', categoryId: 'cat-9' });

    expect(prisma.item.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          categoryId: 'cat-9',
          OR: [
            { name: { contains: 'rail' } },
            { nameAr: { contains: 'rail' } },
            { brand: { contains: 'rail' } },
          ],
        }),
      }),
    );
  });
});
