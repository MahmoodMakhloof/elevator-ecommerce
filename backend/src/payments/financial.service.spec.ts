import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { FinancialService } from './financial.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';
import { COLLECTS_CASH_ORDER_WHERE } from '../orders/order-payment.util';

/**
 * Unit coverage for the read-only FinancialService money math. Under the
 * dual-revenue model the trader-facing balance methods source dues from
 * CommissionRecord (margin = priceMargin + supplierCommission, net of
 * reversals); legacy admin views still aggregate `adminMargin`.
 */
describe('FinancialService', () => {
  let service: FinancialService;
  let prisma: MockPrisma;

  beforeEach(async () => {
    prisma = createMockPrisma(['subOrder', 'order', 'traderProfile', 'commissionRecord', 'cabinOrder', 'depositTransaction']);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinancialService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(FinancialService);
  });

  describe('getTraderBalance', () => {
    it('derives from traderProfile.commissionBalance: positive = trader owes the platform', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ commissionBalance: 950 });
      const res = await service.getTraderBalance('trader-1');
      expect(res.receivable).toBe(950);
      expect(res.payable).toBe(0);
      expect(res.netBalance).toBe(-950);
    });

    it('a negative balance is money the platform owes the trader (held deposits/prepayments)', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ commissionBalance: -400 });
      const res = await service.getTraderBalance('trader-1');
      expect(res.receivable).toBe(0);
      expect(res.payable).toBe(400);
      expect(res.netBalance).toBe(400);
    });

    it('treats a zero balance as settled', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ commissionBalance: 0 });
      const res = await service.getTraderBalance('trader-2');
      expect(res.receivable).toBe(0);
      expect(res.netBalance).toBe(0);
    });

    it('an unknown trader has zero balances', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      expect(await service.getTraderBalance('nope')).toEqual({ payable: 0, receivable: 0, netBalance: 0 });
    });
  });

  describe('getDepositEscrowSummary', () => {
    it('reports held escrow (CONFIRMED deposits) and lifetime movement totals by type', async () => {
      // Held: CONFIRMED cabin-order deposits currently in the platform account.
      prisma.cabinOrder.aggregate.mockResolvedValue({ _count: { _all: 3 }, _sum: { depositAmount: 30000 } });
      // Lifetime movements, grouped by DepositTransaction.type.
      prisma.depositTransaction.groupBy.mockResolvedValue([
        { type: 'RECEIVED', _sum: { amount: 50000, duesCollected: 0 } },
        { type: 'SETTLED', _sum: { amount: 17000, duesCollected: 3000 } },
        { type: 'REFUNDED', _sum: { amount: 8000, duesCollected: 0 } },
        { type: 'FORFEITED', _sum: { amount: 5000, duesCollected: 0 } },
      ]);

      const res = await service.getDepositEscrowSummary();

      expect(res.heldCount).toBe(3);
      expect(res.heldTotal).toBe(30000);
      expect(res.receivedTotal).toBe(50000);
      expect(res.settledTotal).toBe(17000);
      expect(res.duesCollectedTotal).toBe(3000);
      expect(res.refundedTotal).toBe(8000);
      expect(res.forfeitedTotal).toBe(5000);

      // Held figure must filter to CONFIRMED deposits only.
      expect(prisma.cabinOrder.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where: { depositStatus: 'CONFIRMED' } }),
      );
    });

    it('treats absent rows/sums as 0', async () => {
      prisma.cabinOrder.aggregate.mockResolvedValue({ _count: { _all: 0 }, _sum: { depositAmount: null } });
      prisma.depositTransaction.groupBy.mockResolvedValue([]);
      const res = await service.getDepositEscrowSummary();
      expect(res).toEqual({
        heldCount: 0,
        heldTotal: 0,
        receivedTotal: 0,
        settledTotal: 0,
        duesCollectedTotal: 0,
        refundedTotal: 0,
        forfeitedTotal: 0,
      });
    });
  });

  describe('getTraderBalanceBreakdown', () => {
    it('reports per-suborder dues from the commission record, falling back to adminMargin', async () => {
      prisma.subOrder.findMany.mockResolvedValue([
        {
          id: 'so-1',
          orderId: 'o-1',
          total: 1050,
          adminMargin: 50,
          status: 'DELIVERED',
          deliveredAt: new Date('2026-06-13'),
          order: { id: 'o-1', orderNumber: 'ORD-1', total: 1050, subOrders: [] },
        },
        {
          id: 'so-2',
          orderId: 'o-2',
          total: 500,
          adminMargin: 20,
          status: 'DELIVERED',
          deliveredAt: new Date('2026-06-13'),
          order: { id: 'o-2', orderNumber: 'ORD-2', total: 500, subOrders: [] },
        },
      ]);
      // so-1 accrued with dual revenue (dues 100); so-2 has no record yet.
      prisma.commissionRecord.findMany.mockResolvedValue([
        { subOrderId: 'so-1', margin: 100, reversedAmount: 0, status: 'ACCRUED' },
      ]);

      const rows = await service.getTraderBalanceBreakdown('trader-1');

      expect(rows.find((r) => r.subOrderId === 'so-1')!.adminMargin).toBe(100);
      expect(rows.find((r) => r.subOrderId === 'so-2')!.adminMargin).toBe(20);
    });

    it('a waived record owes nothing — never falls back to the spread', async () => {
      prisma.subOrder.findMany.mockResolvedValue([
        { id: 'so-1', orderId: 'o-1', total: 1050, adminMargin: 50, status: 'DELIVERED', deliveredAt: null, order: { id: 'o-1', orderNumber: 'ORD-1' } },
      ]);
      prisma.commissionRecord.findMany.mockResolvedValue([
        { subOrderId: 'so-1', margin: 50, reversedAmount: 0, status: 'WAIVED' },
      ]);
      const rows = await service.getTraderBalanceBreakdown('trader-1');
      expect(rows[0].adminMargin).toBe(0);
    });
  });

  describe('returns netted out of dues (partial + full return)', () => {
    const so = (id: string) => ({
      id, orderId: `o-${id}`, total: 1000, adminMargin: 999, status: 'DELIVERED', deliveredAt: null,
      order: { id: `o-${id}`, orderNumber: `ORD-${id}` },
    });
    // balance 250 = 100 untouched + 150 left after a partial return; full return owes 0
    const records = [
      { subOrderId: 'a', margin: 100, reversedAmount: 0, status: 'ACCRUED' },
      { subOrderId: 'b', margin: 200, reversedAmount: 50, status: 'ACCRUED' },
      { subOrderId: 'c', margin: 300, reversedAmount: 300, status: 'REVERSED' },
    ];

    beforeEach(() => {
      prisma.subOrder.findMany.mockResolvedValue([so('a'), so('b'), so('c')]);
      prisma.commissionRecord.findMany.mockResolvedValue(records);
      prisma.traderProfile.findUnique.mockResolvedValue({ commissionBalance: 250 });
    });

    it('breakdown rows carry reduced dues and total equals the balance', async () => {
      const rows = await service.getTraderBalanceBreakdown('trader-1');
      expect(rows.map((r) => r.adminMargin)).toEqual([100, 150, 0]);
      const balance = await service.getTraderBalance('trader-1');
      expect(rows.reduce((a, r) => a + r.adminMargin, 0)).toBe(balance.receivable);
    });

    it('unified breakdown is net, shows returned amounts and equals the balance', async () => {
      const res = await service.getTraderBalanceBreakdownUnified('trader-1');
      expect(res.subOrders.map((r) => r.commission)).toEqual([100, 150, 0]);
      expect(res.subOrders.map((r) => r.returned)).toEqual([0, 50, 300]);
      expect(res.summary.totalCommission).toBe(250);
      expect(res.summary.totalReturned).toBe(350);
      const balance = await service.getTraderBalance('trader-1');
      expect(res.summary.totalCommission).toBe(balance.receivable);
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

  describe('getPlatformCommissionSummary net of returns', () => {
    const so = (id: string, adminMargin: number) => ({
      id, adminMargin, traderId: 't1', deliveredAt: new Date(), cashReceivedAt: new Date('2026-05-10'),
      trader: { id: 't1', user: { name: 'A' } }, order: { orderNumber: id },
    });

    it('nets a partial and a full return out of totals, byTrader and byPeriod', async () => {
      prisma.subOrder.findMany.mockResolvedValue([so('s1', 100), so('s2', 200), so('s3', 50)]);
      prisma.commissionRecord.findMany.mockResolvedValue([
        { subOrderId: 's1', margin: 100, reversedAmount: 30, status: 'ACCRUED' },
        { subOrderId: 's2', margin: 200, reversedAmount: 200, status: 'REVERSED' },
        // s3 has no record: falls back to adminMargin
      ]);
      const res = await service.getPlatformCommissionSummary();
      expect(res.totalCommission).toBe(120); // 70 + 0 + 50
      expect(res.totalReturned).toBe(230);
      expect(res.totalOwed).toBe(120);
      expect(res.byTrader[0].totalOwed).toBe(120);
      expect(res.byPeriod[0].commissionOwed).toBe(120);
    });

    it('a waived record owes nothing (no fallback to adminMargin)', async () => {
      prisma.subOrder.findMany.mockResolvedValue([so('s1', 100)]);
      prisma.commissionRecord.findMany.mockResolvedValue([
        { subOrderId: 's1', margin: 100, reversedAmount: 0, status: 'WAIVED' },
      ]);
      const res = await service.getPlatformCommissionSummary();
      expect(res.totalCommission).toBe(0);
      expect(res.totalReturned).toBe(0);
    });
  });

  describe('cash-collected orders include bank-transfer DEPOSIT orders', () => {
    const orderWith = (paymentMethod: string, depositPercent: number) => ({
      id: 'o-9', orderNumber: 'ORD-9', total: 1000, paymentMethod, depositPercent,
      subOrders: [{
        id: 'so-9', traderId: 't1', total: 1000, adminMargin: 80, status: 'DELIVERED', deliveredAt: null,
        trader: { companyName: 'Co', user: { name: 'A' } },
      }],
    });

    it('counts a DEPOSIT order whose balance the supplier collected', async () => {
      prisma.order.findUnique.mockResolvedValue(orderWith('BANK_TRANSFER', 0.25));
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 80 } });
      const res = await service.getOrderFinancialDetails('o-9');
      expect(res.traders[0].receivable).toBe(80);
      expect(prisma.subOrder.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ order: COLLECTS_CASH_ORDER_WHERE }) }),
      );
    });

    it('does not count a FULL prepaid order as cash collected', async () => {
      prisma.order.findUnique.mockResolvedValue(orderWith('BANK_TRANSFER', 1));
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 0 } });
      const res = await service.getOrderFinancialDetails('o-9');
      expect(res.traders[0].receivable).toBe(0);
    });

    it('filters the commission summary with the shared predicate', async () => {
      prisma.subOrder.findMany.mockResolvedValue([]);
      await service.getPlatformCommissionSummary();
      expect(prisma.subOrder.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ order: COLLECTS_CASH_ORDER_WHERE }) }),
      );
    });
  });
});
