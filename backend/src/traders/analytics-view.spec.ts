import { withoutRevenue } from './analytics-view';

describe('withoutRevenue (SALES analytics)', () => {
  const analytics = () => ({
    period: { start: new Date('2026-11-06'), end: new Date('2026-12-06'), days: 30 },
    financialSummary: { supplierSales: 900, totalRevenue: 900, revenueGrowth: 5, averageOrderValue: 300, commissionOwed: { total: 20 }, balance: { netBalance: -20 } },
    salesPerformance: { totalOrders: 3, deliveredOrders: 3, fulfillmentRate: 100, trends: [{ date: '2026-12-01', revenue: 300, orders: 1 }] },
    productPerformance: {
      topItems: [{ itemId: 'i1', name: 'Rope', quantity: 4, revenue: 400 }],
      topCategories: [{ categoryId: 'c1', name: 'Ropes', quantity: 4, revenue: 400 }],
      lowStockItems: [{ itemId: 'i2', stock: 1 }],
    },
    customers: { totalCustomers: 2, repeatCustomers: 1, repeatRate: 50, topCustomers: [{ userId: 'u1', name: 'A', ordersCount: 2, totalSpent: 600 }] },
    reviews: { total: 1, averageRating: 5, byRating: { 5: 1 }, recent: [] },
    recentOrders: [{ id: 's1', type: 'SUBORDER', orderNumber: 'O-1', supplierAmount: 300, status: 'DELIVERED' }],
    totalListings: 5,
    activeListings: 4,
    completedOrders: 3,
    topItems: [{ itemId: 'i1', item: { name: 'Rope' }, quantity: 4, revenue: 400 }],
  });

  it('drops the financial summary and every amount, wherever it is', () => {
    const v: any = withoutRevenue(analytics());
    expect(v.financialSummary).toBeUndefined();
    const json = JSON.stringify(v);
    for (const k of ['revenue', 'totalSpent', 'supplierAmount', 'supplierSales', 'averageOrderValue', 'commissionOwed', 'netBalance']) {
      expect(json.includes(`"${k}"`)).toBe(false);
    }
  });

  it('keeps the non-money analytics', () => {
    const v: any = withoutRevenue(analytics());
    expect(v.salesPerformance.trends).toEqual([{ date: '2026-12-01', orders: 1 }]);
    expect(v.productPerformance.topItems).toEqual([{ itemId: 'i1', name: 'Rope', quantity: 4 }]);
    expect(v.customers.topCustomers).toEqual([{ userId: 'u1', name: 'A', ordersCount: 2 }]);
    expect(v.recentOrders[0]).toEqual({ id: 's1', type: 'SUBORDER', orderNumber: 'O-1', status: 'DELIVERED' });
    expect(v.totalListings).toBe(5);
    expect(v.period.start).toBeInstanceOf(Date);
    expect(v.reviews.averageRating).toBe(5);
  });
});
