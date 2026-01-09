import { Test, TestingModule } from '@nestjs/testing';
import { CommissionService } from './commission.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { CommissionStatus, SubOrderStatus } from '@prisma/client';

describe('CommissionService', () => {
  let service: CommissionService;
  let prisma: PrismaService;

  const mockPrismaService = {
    subOrder: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    traderProfile: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    commissionRecord: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockPrismaService)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommissionService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<CommissionService>(CommissionService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('accrueCommission', () => {
    const mockSubOrder = {
      id: 'suborder-1',
      orderId: 'order-1',
      traderId: 'trader-1',
      total: 10000,
      status: SubOrderStatus.DELIVERED,
      commissionAccrued: false,
      trader: {
        id: 'trader-1',
        companyName: 'Test Trader',
        defaultCommissionRate: 2.5,
        customCommissionRate: null,
      },
      order: { id: 'order-1' },
    };

    it('should accrue commission for delivered SubOrder', async () => {
      mockPrismaService.subOrder.findUnique.mockResolvedValue(mockSubOrder);
      mockPrismaService.commissionRecord.create.mockResolvedValue({
        id: 'commission-1',
        subOrderId: 'suborder-1',
        traderId: 'trader-1',
        commissionRate: 2.5,
        baseAmount: 10000,
        commissionAmount: 250,
        status: CommissionStatus.ACCRUED,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.commissionAmount).toBe(250);
      expect(result.status).toBe(CommissionStatus.ACCRUED);
      expect(mockPrismaService.commissionRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            commissionRate: 2.5,
            baseAmount: 10000,
            commissionAmount: 250,
          }),
        })
      );
    });

    it('should throw NotFoundException if SubOrder not found', async () => {
      mockPrismaService.subOrder.findUnique.mockResolvedValue(null);

      await expect(service.accrueCommission('invalid-id')).rejects.toThrow(
        NotFoundException
      );
    });

    it('should throw BadRequestException if no trader assigned', async () => {
      mockPrismaService.subOrder.findUnique.mockResolvedValue({
        ...mockSubOrder,
        traderId: null,
        trader: null,
      });

      await expect(service.accrueCommission('suborder-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should return existing record if already accrued', async () => {
      const accruedSubOrder = { ...mockSubOrder, commissionAccrued: true };
      mockPrismaService.subOrder.findUnique.mockResolvedValue(accruedSubOrder);
      mockPrismaService.commissionRecord.findUnique.mockResolvedValue({
        id: 'existing-commission',
        subOrderId: 'suborder-1',
        commissionAmount: 250,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.id).toBe('existing-commission');
      expect(mockPrismaService.commissionRecord.create).not.toHaveBeenCalled();
    });

    it('should use custom commission rate if available', async () => {
      const customRateSubOrder = {
        ...mockSubOrder,
        trader: {
          ...mockSubOrder.trader,
          customCommissionRate: 1.5,
        },
      };
      mockPrismaService.subOrder.findUnique.mockResolvedValue(customRateSubOrder);
      mockPrismaService.commissionRecord.create.mockResolvedValue({
        id: 'commission-1',
        commissionRate: 1.5,
        commissionAmount: 150,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.commissionAmount).toBe(150);
    });
  });

  describe('calculateCommissionRate', () => {
    it('should return custom rate if available', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue({
        customCommissionRate: 1.5,
        defaultCommissionRate: 2.5,
      });

      const rate = await service.calculateCommissionRate('trader-1');

      expect(rate).toBe(1.5);
    });

    it('should return default rate if no custom rate', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue({
        customCommissionRate: null,
        defaultCommissionRate: 3.0,
      });

      const rate = await service.calculateCommissionRate('trader-1');

      expect(rate).toBe(3.0);
    });

    it('should return 2.5% if no rates defined', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue({
        customCommissionRate: null,
        defaultCommissionRate: null,
      });

      const rate = await service.calculateCommissionRate('trader-1');

      expect(rate).toBe(2.5);
    });

    it('should throw NotFoundException if trader not found', async () => {
      mockPrismaService.traderProfile.findUnique.mockResolvedValue(null);

      await expect(service.calculateCommissionRate('invalid-id')).rejects.toThrow(
        NotFoundException
      );
    });
  });

  describe('waiveCommission', () => {
    const mockCommissionRecord = {
      id: 'commission-1',
      subOrderId: 'suborder-1',
      traderId: 'trader-1',
      commissionAmount: 250,
      status: CommissionStatus.ACCRUED,
      trader: { companyName: 'Test Trader' },
    };

    it('should waive commission successfully', async () => {
      mockPrismaService.commissionRecord.findUnique.mockResolvedValue(
        mockCommissionRecord
      );
      mockPrismaService.commissionRecord.update.mockResolvedValue({
        ...mockCommissionRecord,
        status: CommissionStatus.WAIVED,
      });

      const result = await service.waiveCommission(
        'commission-1',
        'Test reason',
        'admin-1'
      );

      expect(result.status).toBe(CommissionStatus.WAIVED);
      expect(mockPrismaService.traderProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            commissionBalance: {
              decrement: 250,
            },
          },
        })
      );
    });

    it('should throw BadRequestException if already paid', async () => {
      mockPrismaService.commissionRecord.findUnique.mockResolvedValue({
        ...mockCommissionRecord,
        status: CommissionStatus.PAID,
      });

      await expect(
        service.waiveCommission('commission-1', 'Test reason', 'admin-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should not adjust balance if already invoiced', async () => {
      const invoicedRecord = {
        ...mockCommissionRecord,
        status: CommissionStatus.INVOICED,
      };
      mockPrismaService.commissionRecord.findUnique.mockResolvedValue(invoicedRecord);
      mockPrismaService.commissionRecord.update.mockResolvedValue({
        ...invoicedRecord,
        status: CommissionStatus.WAIVED,
      });

      await service.waiveCommission('commission-1', 'Test reason', 'admin-1');

      expect(mockPrismaService.traderProfile.update).not.toHaveBeenCalled();
    });
  });

  describe('getTraderCommissionSummary', () => {
    it('should return trader commission summary', async () => {
      mockPrismaService.commissionRecord.findMany.mockResolvedValue([
        {
          id: 'comm-1',
          commissionAmount: 250,
          status: CommissionStatus.ACCRUED,
        },
        {
          id: 'comm-2',
          commissionAmount: 500,
          status: CommissionStatus.PAID,
        },
      ]);

      mockPrismaService.commissionRecord.groupBy.mockResolvedValue([
        {
          status: CommissionStatus.ACCRUED,
          _sum: { commissionAmount: 250 },
          _count: 1,
        },
        {
          status: CommissionStatus.PAID,
          _sum: { commissionAmount: 500 },
          _count: 1,
        },
      ]);

      const result = await service.getTraderCommissionSummary('trader-1');

      expect(result.totalAccrued).toBe(250);
      expect(result.totalPaid).toBe(500);
      expect(result.countAccrued).toBe(1);
      expect(result.countPaid).toBe(1);
      expect(result.records).toHaveLength(2);
    });
  });
});
