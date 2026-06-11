import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { FinancialService } from './financial.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

/**
 * Unit coverage for the read-only FinancialService money math. These methods
 * aggregate platform commission as the sum of `adminMargin` over DELIVERED
 * SubOrders of COD orders. No controller exposes them directly (they back
 * admin/financial views), so we test the math at the unit level.
 */
describe('FinancialService', () => {
  let service: FinancialService;
  let prisma: MockPrisma;

  beforeEach(async () => {
    prisma = createMockPrisma(['subOrder', 'order', 'traderProfile', 'projectOrder', 'commissionRecord']);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinancialService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(FinancialService);
  });

  describe('getTraderBalance', () => {
    it('receivable = sum of adminMargin over DELIVERED COD suborders; payable is 0; net is -receivable', async () => {
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 750 } });
      const res = await service.getTraderBalance('trader-1');
      expect(res.receivable).toBe(750);
      expect(res.payable).toBe(0);
      expect(res.netBalance).toBe(-750);
      // Must filter to DELIVERED + COD.
      expect(prisma.subOrder.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            traderId: 'trader-1',
            status: 'DELIVERED',
            order: { paymentMethod: 'CASH_ON_DELIVERY' },
          }),
          _sum: { adminMargin: true },
        }),
      );
    });

    it('treats a null aggregate (no delivered suborders) as 0', async () => {
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: null } });
      const res = await service.getTraderBalance('trader-2');
      expect(res.receivable).toBe(0);
      expect(res.netBalance).toBe(0);
    });
  });

  describe('getOrderFinancialDetails', () => {
    it('throws NotFound for a missing order', async () => {
      prisma.order.findUnique.mockResolvedValue(null);
      await expect(
        service.getOrderFinancialDetails('missing'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('reports platformCommission as the sum of DELIVERED COD adminMargin', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'ORD-1',
        total: 5000,
        subOrders: [],
      });
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 420 } });
      const res = await service.getOrderFinancialDetails('order-1');
      expect(res.platformCommission).toBe(420);
      expect(res.orderNumber).toBe('ORD-1');
    });
  });

  describe('getPlatformCommissionSummary', () => {
    it('sums adminMargin as totalCommission; totalPaid is 0 (Payment model removed) so totalOwed == totalCommission', async () => {
      prisma.subOrder.findMany.mockResolvedValue([
        { adminMargin: 100, traderId: 't1', deliveredAt: new Date(), trader: { id: 't1', user: { name: 'A' } }, order: { orderNumber: 'O1' } },
        { adminMargin: 250, traderId: 't1', deliveredAt: new Date(), trader: { id: 't1', user: { name: 'A' } }, order: { orderNumber: 'O2' } },
      ]);
      const res = await service.getPlatformCommissionSummary();
      expect(res.totalCommission).toBe(350);
      expect(res.totalPaid).toBe(0);
      expect(res.totalOwed).toBe(350);
    });
  });
});
