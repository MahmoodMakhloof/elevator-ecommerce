import { Test, TestingModule } from '@nestjs/testing';
import { AccrualReconciliationCronService } from './accrual-reconciliation-cron.service';
import { CommissionService } from './commission.service';
import { CronLockService } from '../common/cron-lock.service';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('AccrualReconciliationCronService', () => {
  let service: AccrualReconciliationCronService;
  let prisma: MockPrisma;
  let commissionService: {
    accrueCommission: jest.Mock;
    accrueProjectOrderCommission: jest.Mock;
    accrueCabinOrderCommission: jest.Mock;
  };

  beforeEach(async () => {
    prisma = createMockPrisma(['subOrder', 'projectOrder', 'cabinOrder']);
    prisma.subOrder.findMany.mockResolvedValue([]);
    prisma.projectOrder.findMany.mockResolvedValue([]);
    prisma.cabinOrder.findMany.mockResolvedValue([]);
    commissionService = {
      accrueCommission: jest.fn(),
      accrueProjectOrderCommission: jest.fn(),
      accrueCabinOrderCommission: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccrualReconciliationCronService,
        { provide: PrismaService, useValue: prisma },
        { provide: CommissionService, useValue: commissionService },
        { provide: CronLockService, useValue: { withLock: (_name: string, _ttl: number, fn: () => any) => fn() } },
      ],
    }).compile();
    service = module.get(AccrualReconciliationCronService);
  });

  it('re-accrues delivered rows that are missing commission, per entity type', async () => {
    prisma.subOrder.findMany.mockResolvedValue([{ id: 'so-1' }, { id: 'so-2' }]);
    prisma.projectOrder.findMany.mockResolvedValue([{ id: 'po-1' }]);
    prisma.cabinOrder.findMany.mockResolvedValue([{ id: 'co-1' }]);

    const res = await service.reconcileMissingAccruals();

    expect(commissionService.accrueCommission).toHaveBeenCalledWith('so-1');
    expect(commissionService.accrueCommission).toHaveBeenCalledWith('so-2');
    expect(commissionService.accrueProjectOrderCommission).toHaveBeenCalledWith('po-1');
    expect(commissionService.accrueCabinOrderCommission).toHaveBeenCalledWith('co-1');
    expect(res).toEqual({
      subOrders: { found: 2, recovered: 2, failed: 0 },
      projectOrders: { found: 1, recovered: 1, failed: 0 },
      cabinOrders: { found: 1, recovered: 1, failed: 0 },
    });
  });

  it('only sweeps DELIVERED rows with commissionAccrued=false outside the grace window', async () => {
    await service.reconcileMissingAccruals();

    expect(prisma.subOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'DELIVERED',
          commissionAccrued: false,
          traderId: { not: null },
          updatedAt: { lt: expect.any(Date) },
        }),
        take: 100,
      }),
    );
    expect(prisma.cabinOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'DELIVERED',
          commissionAccrued: false,
        }),
      }),
    );
  });

  it('a failing accrual is counted and does not stop the sweep', async () => {
    prisma.subOrder.findMany.mockResolvedValue([{ id: 'so-bad' }, { id: 'so-ok' }]);
    commissionService.accrueCommission
      .mockRejectedValueOnce(new Error('missing pricing'))
      .mockResolvedValueOnce({ id: 'cr-1' });

    const res = await service.reconcileMissingAccruals();

    expect(res.subOrders).toEqual({ found: 2, recovered: 1, failed: 1 });
    expect(commissionService.accrueCommission).toHaveBeenCalledTimes(2);
  });
});
