import { NotFoundException } from '@nestjs/common';
import { InternalService } from './internal.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('InternalService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let pricingEngine: { getItemPrice: jest.Mock };
  let service: InternalService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'order']);
    pricingEngine = { getItemPrice: jest.fn() };
    service = new InternalService(prisma as any, pricingEngine as any);
  });

  describe('getSupplierSelection', () => {
    it('404s for an unknown item without calling the pricing engine', async () => {
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(service.getSupplierSelection('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(pricingEngine.getItemPrice).not.toHaveBeenCalled();
    });

    it('marks exactly the pricing-engine-selected listing and exposes internal pricing', async () => {
      prisma.item.findUnique.mockResolvedValue({
        id: 'i1',
        name: 'Motor',
        category: { name: 'Motors' },
        supplierListings: [
          {
            supplierId: 'sup-cheap',
            supplier: { companyName: 'Cheap Co', user: {} },
            supplierPrice: 100,
            stock: 10,
            leadTimeDays: 2,
            status: 'ACTIVE',
          },
          {
            supplierId: 'sup-pricy',
            supplier: { companyName: 'Pricy Co', user: {} },
            supplierPrice: 200,
            stock: 5,
            leadTimeDays: 5,
            status: 'ACTIVE',
          },
        ],
      });
      pricingEngine.getItemPrice.mockResolvedValue({
        selectedSupplierId: 'sup-cheap',
        finalPrice: 202,
        internalSupplierPrice: 100,
        adminMargin: 102,
      });

      const res = await service.getSupplierSelection('i1');

      expect(res.item).toEqual({ id: 'i1', name: 'Motor', category: 'Motors' });
      const selected = res.supplierListings.filter((l) => l.isSelected);
      expect(selected).toHaveLength(1);
      expect(selected[0].supplierId).toBe('sup-cheap');
      expect(res.selectedSupplier?.supplierId).toBe('sup-cheap');
      expect(res.pricing).toEqual({
        finalPrice: 202,
        internalSupplierPrice: 100,
        adminMargin: 102,
      });
    });
  });

  describe('getMargins', () => {
    it('sums and averages adminMargin and maps the supplier grouping', async () => {
      prisma.order.aggregate.mockResolvedValue({
        _sum: { adminMargin: 150 },
        _count: { id: 2 },
      });
      prisma.order.groupBy.mockResolvedValue([
        { traderId: 't1', _sum: { adminMargin: 150 }, _count: { id: 2 } },
      ]);

      const res = await service.getMargins();

      expect(res.summary).toEqual({ totalOrders: 2, totalMargin: 150, averageMargin: 75 });
      expect(res.bySupplier).toEqual([
        { supplierId: 't1', totalMargin: 150, orderCount: 2 },
      ]);
    });

    it('returns zeroed summary when there are no margin orders', async () => {
      prisma.order.aggregate.mockResolvedValue({
        _sum: { adminMargin: null },
        _count: { id: 0 },
      });
      prisma.order.groupBy.mockResolvedValue([]);

      const res = await service.getMargins();
      expect(res.summary).toEqual({ totalOrders: 0, totalMargin: 0, averageMargin: 0 });
      expect(res.bySupplier).toEqual([]);
    });
  });

  describe('getOrderMargins', () => {
    it('404s for an unknown order', async () => {
      prisma.order.findUnique.mockResolvedValue(null);
      await expect(service.getOrderMargins('nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('maps a supplier-less order with null supplier and "Unknown" item names', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'o1',
        orderNumber: 'N1',
        total: 100,
        trader: null,
        user: { id: 'u1', name: 'U', email: 'u@x' },
        internalSupplierPrice: null,
        adminMargin: null,
        createdAt: new Date(),
        orderItems: [
          {
            id: 'oi1',
            item: null,
            quantity: 1,
            price: 100,
            subtotal: 100,
            internalSupplierPrice: null,
            adminMargin: null,
          },
        ],
      });

      const res = await service.getOrderMargins('o1');
      expect(res.order.supplier).toBeNull();
      expect(res.items[0].itemName).toBe('Unknown');
    });
  });
});
