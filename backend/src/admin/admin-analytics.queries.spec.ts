import { AdminService } from './admin.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

// getAnalytics used to run one findUnique per sold item (twice) and per top
// customer, and one count per section. These tests pin the batched version:
// same output, a fixed number of queries however many rows there are.
describe('AdminService.getAnalytics batching', () => {
  const build = () => {
    const prisma = createMockPrisma([
      'order', 'commissionRecord', 'traderProfile', 'orderItem', 'item', 'user', 'review', 'section',
    ]);
    prisma.order.findMany.mockResolvedValue([]);
    prisma.order.count.mockResolvedValue(0);
    prisma.order.aggregate.mockResolvedValue({ _sum: { total: 0 } });
    prisma.order.groupBy.mockResolvedValue([
      { userId: 'u1', _count: { id: 1 }, _sum: { total: 100 } },
      { userId: 'u2', _count: { id: 3 }, _sum: { total: 900 } },
    ]);
    prisma.commissionRecord.findMany.mockResolvedValue([]);
    prisma.traderProfile.count.mockResolvedValue(0);
    prisma.traderProfile.groupBy.mockResolvedValue([{ pickupSectionId: 's2', _count: { _all: 4 } }]);
    prisma.orderItem.groupBy.mockResolvedValue([
      { itemId: 'i1', _sum: { subtotal: 50, quantity: 1 } },
      { itemId: 'i2', _sum: { subtotal: 500, quantity: 2 } },
      { itemId: 'i3', _sum: { subtotal: 20, quantity: 5 } },
    ]);
    const cat = (id: string) => ({ id, name: `cat-${id}` });
    prisma.item.findMany.mockImplementation(async (args: any) => {
      if (args?.where?.id?.in) {
        return [
          { id: 'i1', name: 'one', category: cat('c1') },
          { id: 'i2', name: 'two', category: cat('c1') },
          { id: 'i3', name: 'three', category: cat('c2') },
        ].filter((it) => args.where.id.in.includes(it.id));
      }
      return []; // low-stock query
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'u2', name: 'Two', email: 't@x', role: 'CUSTOMER' },
      { id: 'u1', name: 'One', email: 'o@x', role: 'CUSTOMER' },
    ]);
    prisma.review.findMany.mockResolvedValue([]);
    prisma.section.findMany.mockResolvedValue([
      { id: 's1', name: 'A', nameAr: 'أ', isActive: true },
      { id: 's2', name: 'B', nameAr: 'ب', isActive: true },
    ]);
    const financial = { getAllTradersBalances: jest.fn().mockResolvedValue([]) };
    return { prisma, service: new AdminService(prisma as any, financial as any) };
  };

  it('loads sold items, top customers and section counts in one query each', async () => {
    const { prisma, service } = build();
    const res: any = await service.getAnalytics();

    expect(prisma.item.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.traderProfile.count).toHaveBeenCalledTimes(1); // active traders total only
    const byId = prisma.item.findMany.mock.calls.filter((c: any[]) => c[0]?.where?.id?.in);
    expect(byId).toHaveLength(1);
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);

    const json = JSON.stringify(res);
    expect(json).toContain('"itemId":"i2"');
    expect(json).toContain('cat-c1');
    expect(json).toContain('"tradersCount":4');
  });

  it('keeps the revenue order for top items and top customers', async () => {
    const { service } = build();
    const res: any = await service.getAnalytics();
    const find = (o: any, key: string): any => {
      if (!o || typeof o !== 'object') return undefined;
      if (key in o) return o[key];
      for (const v of Object.values(o)) { const r = find(v, key); if (r !== undefined) return r; }
    };
    const topItems = find(res, 'topItems');
    expect(topItems.map((t: any) => t.itemId)).toEqual(['i2', 'i1', 'i3']);
    expect(topItems[0].item.name).toBe('two');
    const topCustomers = find(res, 'topSpenders');
    expect(topCustomers.map((c: any) => c.userId)).toEqual(['u2', 'u1']);
    expect(topCustomers[0].user.name).toBe('Two');
    const sections = find(res.sections ?? res, 'stats') ?? find(res, 'bySection');
    expect(sections.map((s: any) => s.tradersCount)).toEqual([0, 4]);
  });
});
