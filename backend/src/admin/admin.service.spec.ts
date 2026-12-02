import { BadRequestException } from '@nestjs/common';
import { AdminService } from './admin.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('AdminService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let financialService: { getAllTradersBalances: jest.Mock };
  let service: AdminService;

  beforeEach(() => {
    prisma = createMockPrisma(['systemSetting', 'commissionRecord']);
    financialService = { getAllTradersBalances: jest.fn().mockResolvedValue([]) };
    service = new AdminService(prisma as any, financialService as any);
  });

  describe('updatePricingSettings validation', () => {
    it.each([
      [{ commissionRate: -0.1 }],
      [{ commissionRate: 1.5 }],
      [{ commissionMaxCap: -1 }],
      [{ minimumMarginRate: 2 }],
      [{ platformCommissionRate: -0.5 }],
    ])('rejects %j with BadRequestException before touching the DB', async (dto) => {
      await expect(service.updatePricingSettings(dto as any, 'admin-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.systemSetting.update).not.toHaveBeenCalled();
    });

    it('updates only the provided keys and stamps updatedBy', async () => {
      prisma.systemSetting.update.mockResolvedValue({});
      prisma.systemSetting.findMany.mockResolvedValue([]); // getPricingSettings re-read (batch)

      await service.updatePricingSettings({ commissionRate: 0.05 }, 'admin-1');

      expect(prisma.systemSetting.update).toHaveBeenCalledTimes(1);
      expect(prisma.systemSetting.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'commission_rate' },
          data: expect.objectContaining({ value: '0.05', updatedBy: 'admin-1' }),
        }),
      );
    });
  });

  describe('getPricingSettings', () => {
    it('falls back to documented defaults when no settings exist', async () => {
      prisma.systemSetting.findMany.mockResolvedValue([]);

      const res = await service.getPricingSettings();

      expect(res).toMatchObject({
        commissionRate: 0.03,
        commissionMaxCap: 1000,
        minimumMarginRate: 0.01,
        platformCommissionRate: 0.025,
        currency: 'EGP',
      });
      // No commission_bands row → the default degressive bands are the active scheme.
      expect(res.commissionBandsActive).toBe(true);
      expect(res.examples).toHaveLength(5);
      // Banded: 25000*5% + 25000*3% = 2000; min margin 1% -> 50500; final 52000.
      const ex = res.examples.find((e: any) => e.supplierPrice === 50000)!;
      expect(ex.commission).toBe(2000);
      expect(ex.finalPrice).toBe(52000);
    });
  });

  describe('deprecated endpoints keep a stable contract', () => {
    it('getLedgerEntries returns an empty, well-shaped payload', async () => {
      const res = await service.getLedgerEntries({ limit: 5, offset: 10 });
      expect(res.entries).toEqual([]);
      expect(res.pagination).toEqual({ total: 0, limit: 5, offset: 10 });
      expect(res.message).toMatch(/deprecated/i);
    });

    it('getUserLedgerBalance returns a zero balance', async () => {
      const res = await service.getUserLedgerBalance('u1');
      expect(res).toMatchObject({ userId: 'u1', currentBalance: 0, user: null });
    });

    it('getWebhookEvents returns no events', async () => {
      const res = await service.getWebhookEvents({});
      expect(res.events).toEqual([]);
    });
  });

  describe('updateSystemSettings category inference', () => {
    it.each([
      ['assignment_timeout', 'assignment'],
      ['availability_window', 'assignment'],
      ['order_assignment_mode', 'orders'],
      ['commission_floor', 'pricing'],
      ['pricing_strategy', 'pricing'],
      ['supplier_response_timeout', 'orders'],
      ['random_flag', 'general'],
    ])('key %s is created under category %s', async (key, category) => {
      prisma.systemSetting.upsert.mockResolvedValue({});
      prisma.systemSetting.findMany.mockResolvedValue([]);

      await service.updateSystemSettings([{ key, value: 'automatic' }], 'admin-1');

      expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key },
          create: expect.objectContaining({ key, value: 'automatic', category }),
        }),
      );
    });
  });

  describe('getSystemSettings', () => {
    it('groups settings by category', async () => {
      prisma.systemSetting.findMany.mockResolvedValue([
        { key: 'a', value: '1', category: 'pricing', label: null, description: null, updatedAt: new Date() },
        { key: 'b', value: '2', category: 'pricing', label: null, description: null, updatedAt: new Date() },
        { key: 'c', value: '3', category: 'general', label: null, description: null, updatedAt: new Date() },
      ]);

      const res = await service.getSystemSettings();
      expect(Object.keys(res).sort()).toEqual(['general', 'pricing']);
      expect(res.pricing.map((s: any) => s.key)).toEqual(['a', 'b']);
    });
  });

  describe('payment rules (no cash on delivery)', () => {
    it('reports only the deposit switch and percent — the COD cap is gone', async () => {
      prisma.systemSetting.findMany.mockResolvedValue([]);
      const res: any = await service.getPricingSettings();
      expect(res).toMatchObject({ orderDepositEnabled: true, orderDepositPercent: 0.25 });
      expect(res).not.toHaveProperty('codCapBase');
      expect(res).not.toHaveProperty('codCapIncrement');
      expect(res).not.toHaveProperty('codCapMax');
    });

    it('saves the deposit switch and percent without touching any cap key', async () => {
      prisma.systemSetting.upsert.mockResolvedValue({});
      prisma.systemSetting.findMany.mockResolvedValue([]);

      await service.updatePricingSettings({ orderDepositEnabled: false, orderDepositPercent: 0.3 } as any, 'admin-1');

      const keys = prisma.systemSetting.upsert.mock.calls.map((c: any[]) => c[0].where.key);
      expect(keys.sort()).toEqual(['order_deposit_enabled', 'order_deposit_percent']);
    });
  });
});
