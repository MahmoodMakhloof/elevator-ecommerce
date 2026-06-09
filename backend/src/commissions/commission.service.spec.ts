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
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    commissionLedgerEntry: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    deliveryNote: {
      findFirst: jest.fn(),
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
      internalPrice: 9000,
      adminMargin: 1000,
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
      mockPrismaService.commissionLedgerEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.commissionRecord.create.mockResolvedValue({
        id: 'commission-1',
        subOrderId: 'suborder-1',
        traderId: 'trader-1',
        supplierPrice: 9000,
        sellingPrice: 10000,
        margin: 1000,
        status: CommissionStatus.ACCRUED,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.margin).toBe(1000);
      expect(result.status).toBe(CommissionStatus.ACCRUED);
      expect(mockPrismaService.commissionRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            supplierPrice: 9000,
            sellingPrice: 10000,
            margin: 1000,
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
      // Service looks up the already-accrued record via findFirst(by subOrderId).
      mockPrismaService.commissionRecord.findFirst.mockResolvedValue({
        id: 'existing-commission',
        subOrderId: 'suborder-1',
        margin: 1000,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.id).toBe('existing-commission');
      expect(mockPrismaService.commissionRecord.create).not.toHaveBeenCalled();
    });

    it('should accrue commission with correct prices', async () => {
      const testSubOrder = {
        ...mockSubOrder,
        total: 12000,
        internalPrice: 10000,
        adminMargin: 2000,
      };
      mockPrismaService.subOrder.findUnique.mockResolvedValue(testSubOrder);
      mockPrismaService.commissionLedgerEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.commissionRecord.create.mockResolvedValue({
        id: 'commission-1',
        supplierPrice: 10000,
        sellingPrice: 12000,
        margin: 2000,
      });

      const result = await service.accrueCommission('suborder-1');

      expect(result.margin).toBe(2000);
      expect(result.supplierPrice).toBe(10000);
      expect(result.sellingPrice).toBe(12000);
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
      margin: 1000,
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
              decrement: 1000,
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
          margin: 1000,
          status: CommissionStatus.ACCRUED,
        },
        {
          id: 'comm-2',
          margin: 2000,
          status: CommissionStatus.PAID,
        },
      ]);

      mockPrismaService.commissionRecord.groupBy.mockResolvedValue([
        {
          status: CommissionStatus.ACCRUED,
          _sum: { margin: 1000 },
          _count: 1,
        },
        {
          status: CommissionStatus.PAID,
          _sum: { margin: 2000 },
          _count: 1,
        },
      ]);

      const result = await service.getTraderCommissionSummary('trader-1');

      expect(result.totalAccrued).toBe(1000);
      expect(result.totalPaid).toBe(2000);
      expect(result.countAccrued).toBe(1);
      expect(result.countPaid).toBe(1);
      expect(result.records).toHaveLength(2);
    });
  });

  describe('accrueProjectOrderCommission - Edge Cases', () => {
    const mockProjectOrder = {
      id: 'project-order-1',
      orderNumber: 'PO-2026-001',
      traderId: 'trader-1',
      total: 10000,
      status: 'DELIVERED',
      commissionAccrued: false,
      items: [
        { id: 'item-1', unitPrice: 4500, quantity: 2 },
      ],
      trader: {
        id: 'trader-1',
        companyName: 'Test Trader',
        commissionBalance: 5000,
      },
    };

    beforeEach(() => {
      mockPrismaService.projectOrder = {
        findUnique: jest.fn(),
        update: jest.fn(),
      };
    });

    it('should handle commission with zero margin', async () => {
      const zeroMarginOrder = {
        ...mockProjectOrder,
        total: 9000,
        items: [{ id: 'item-1', unitPrice: 4500, quantity: 2 }],
      };
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(zeroMarginOrder);
      mockPrismaService.commissionLedgerEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.deliveryNote.findFirst.mockResolvedValue(null);
      mockPrismaService.commissionRecord.create.mockResolvedValue({
        id: 'commission-1',
        projectOrderId: 'project-order-1',
        traderId: 'trader-1',
        supplierPrice: 9000,
        sellingPrice: 9000,
        margin: 0,
        status: CommissionStatus.ACCRUED,
      });

      const result = await service.accrueProjectOrderCommission('project-order-1');

      expect(result.margin).toBe(0);
      expect(result.status).toBe(CommissionStatus.ACCRUED);
      expect(mockPrismaService.commissionRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            margin: 0,
          }),
        })
      );
    });

    it('should handle commission with negative margin gracefully', async () => {
      const negativeMarginOrder = {
        ...mockProjectOrder,
        total: 8000,
        items: [{ id: 'item-1', unitPrice: 4500, quantity: 2 }],
      };
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(negativeMarginOrder);
      mockPrismaService.commissionLedgerEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.deliveryNote.findFirst.mockResolvedValue(null);

      await expect(
        service.accrueProjectOrderCommission('project-order-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should rollback transaction on commission accrual failure', async () => {
      mockPrismaService.projectOrder.findUnique.mockResolvedValue(mockProjectOrder);
      mockPrismaService.commissionLedgerEntry.findFirst.mockResolvedValue(null);
      mockPrismaService.commissionRecord.create.mockRejectedValue(
        new Error('Database error')
      );

      await expect(
        service.accrueProjectOrderCommission('project-order-1')
      ).rejects.toThrow();

      expect(mockPrismaService.projectOrder.update).not.toHaveBeenCalled();
      expect(mockPrismaService.traderProfile.update).not.toHaveBeenCalled();
    });
  });
});
