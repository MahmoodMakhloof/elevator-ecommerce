import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionStatus, SubOrderStatus } from '@prisma/client';

@Injectable()
export class CommissionService {
  private readonly logger = new Logger(CommissionService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Accrue commission for a delivered SubOrder
   * Called when SubOrder status → DELIVERED
   * Idempotent: Can be called multiple times safely
   */
  async accrueCommission(subOrderId: string) {
    this.logger.log(`Accruing commission for SubOrder ${subOrderId}`);

    // 1. Get SubOrder with trader info
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        trader: true,
        order: true,
      },
    });

    if (!subOrder) {
      throw new NotFoundException(`SubOrder ${subOrderId} not found`);
    }

    if (!subOrder.trader) {
      throw new BadRequestException(`SubOrder ${subOrderId} has no trader assigned`);
    }

    // 2. Check if already accrued (idempotent)
    if (subOrder.commissionAccrued) {
      this.logger.warn(`Commission already accrued for SubOrder ${subOrderId}`);
      const existingRecord = await this.prisma.commissionRecord.findFirst({
        where: { subOrderId },
      });
      return existingRecord;
    }

    // Check if SubOrder is delivered
    if (subOrder.status !== SubOrderStatus.DELIVERED) {
      throw new BadRequestException(
        `Cannot accrue commission for SubOrder ${subOrderId} with status ${subOrder.status}. Must be DELIVERED.`
      );
    }

    // 3. Get prices from SubOrder
    const supplierPrice = subOrder.internalPrice || 0;
    const sellingPrice = subOrder.total;
    const margin = subOrder.adminMargin || 0;

    if (!subOrder.internalPrice || !subOrder.adminMargin) {
      throw new BadRequestException(
        `SubOrder ${subOrderId} is missing required pricing information (internalPrice or adminMargin)`
      );
    }

    this.logger.log(
      `Creating commission record: supplierPrice=${supplierPrice} EGP, sellingPrice=${sellingPrice} EGP, margin=${margin} EGP`
    );

    // 4-6. Create CommissionRecord, update SubOrder, update TraderProfile, and create LedgerEntry in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Get current balance from previous ledger entries (if any)
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId: subOrder.traderId },
        orderBy: { createdAt: 'desc' },
      });

      const balanceBefore = previousEntry?.balanceAfter || 0;

      // Create CommissionRecord
      const commissionRecord = await tx.commissionRecord.create({
        data: {
          subOrderId,
          traderId: subOrder.traderId,
          orderId: subOrder.orderId,
          supplierPrice,
          sellingPrice,
          margin,
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      // Use margin from CommissionRecord to ensure consistency
      const commissionMargin = commissionRecord.margin;
      const balanceAfter = balanceBefore + commissionMargin;

      // Update SubOrder
      await tx.subOrder.update({
        where: { id: subOrderId },
        data: {
          commissionAccrued: true,
        },
      });

      // Update TraderProfile balance
      await tx.traderProfile.update({
        where: { id: subOrder.traderId },
        data: {
          commissionBalance: {
            increment: commissionMargin,
          },
        },
      });

      // Create Ledger Entry for ACCRUED commission - use margin from CommissionRecord
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: subOrder.traderId,
          entryType: 'ACCRUED',
          amount: commissionMargin,
          balanceBefore,
          balanceAfter,
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for SubOrder ${subOrderId.slice(0, 8)}...`,
        },
      });

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${result.margin} EGP for SubOrder ${subOrderId} (Trader: ${subOrder.trader.companyName})`
    );

    // 9. Send notification to trader (TODO: implement notification service integration)
    // await this.notificationService.sendCommissionAccruedNotification(subOrder.traderId, result);

    return result;
  }

  /**
   * Accrue commission for a delivered ProjectOrder
   * Called when ProjectOrder status → DELIVERED
   * Idempotent: Can be called multiple times safely
   */
  async accrueProjectOrderCommission(projectOrderId: string) {
    this.logger.log(`Accruing commission for ProjectOrder ${projectOrderId}`);

    // 1. Get ProjectOrder with trader info
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        trader: true,
        items: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`ProjectOrder ${projectOrderId} not found`);
    }

    if (!projectOrder.trader) {
      throw new BadRequestException(`ProjectOrder ${projectOrderId} has no trader assigned`);
    }

    // 2. Check if already accrued (idempotent)
    if (projectOrder.commissionAccrued === true) {
      this.logger.warn(`Commission already accrued for ProjectOrder ${projectOrderId}`);
      const existingRecord = await this.prisma.commissionRecord.findFirst({
        where: { projectOrderId },
      });
      return existingRecord;
    }

    // Check if ProjectOrder is delivered
    if (projectOrder.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Cannot accrue commission for ProjectOrder ${projectOrderId} with status ${projectOrder.status}. Must be DELIVERED.`
      );
    }

    // 3. Calculate commission: margin = total - sum(item.unitPrice * item.quantity)
    const supplierPrice = projectOrder.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const sellingPrice = projectOrder.total;
    const margin = sellingPrice - supplierPrice;

    // Validate margin is not negative
    if (margin < 0) {
      throw new BadRequestException(
        `Cannot accrue commission for ProjectOrder ${projectOrderId}. Negative margin detected: ${margin} EGP. Selling price (${sellingPrice}) is less than supplier price (${supplierPrice}).`
      );
    }

    this.logger.log(
      `Creating commission record: supplierPrice=${supplierPrice} EGP, sellingPrice=${sellingPrice} EGP, margin=${margin} EGP`
    );

    // 4-6. Create CommissionRecord, update ProjectOrder, update TraderProfile, and create LedgerEntry in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Get current balance from previous ledger entries (if any)
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId: projectOrder.traderId },
        orderBy: { createdAt: 'desc' },
      });

      const balanceBefore = previousEntry?.balanceAfter || 0;

      // Create CommissionRecord
      const commissionRecord = await tx.commissionRecord.create({
        data: {
          projectOrderId,
          traderId: projectOrder.traderId,
          supplierPrice,
          sellingPrice,
          margin,
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      // Use margin from CommissionRecord to ensure consistency
      const commissionMargin = commissionRecord.margin;
      const balanceAfter = balanceBefore + commissionMargin;

      // Update ProjectOrder
      await tx.projectOrder.update({
        where: { id: projectOrderId },
        data: {
          commissionAccrued: true,
          commissionAmount: commissionMargin,
        },
      });

      // Update TraderProfile balance
      await tx.traderProfile.update({
        where: { id: projectOrder.traderId },
        data: {
          commissionBalance: {
            increment: commissionMargin,
          },
        },
      });

      // Create Ledger Entry for ACCRUED commission
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: projectOrder.traderId,
          entryType: 'ACCRUED',
          amount: commissionMargin,
          balanceBefore,
          balanceAfter,
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for ProjectOrder ${projectOrder.orderNumber}`,
        },
      });

      // Link commission to delivery note if exists
      const deliveryNote = await tx.deliveryNote.findFirst({
        where: { projectOrderId },
      });

      if (deliveryNote) {
        await tx.deliveryNote.update({
          where: { id: deliveryNote.id },
          data: { commissionRecordId: commissionRecord.id },
        });
      }

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${result.margin} EGP for ProjectOrder ${projectOrderId} (Trader: ${projectOrder.trader.companyName})`
    );

    return result;
  }

  /**
   * Accrue commission for a delivered CabinOrder (Design-Your-Cabin).
   * Called when CabinOrder status → DELIVERED.
   * Mirrors accrueProjectOrderCommission: margin = sellingPrice - supplierPrice,
   * where supplierPrice = manufacturerPrice and sellingPrice = total.
   * Idempotent: safe to call multiple times.
   */
  async accrueCabinOrderCommission(cabinOrderId: string) {
    this.logger.log(`Accruing commission for CabinOrder ${cabinOrderId}`);

    const cabinOrder = await this.prisma.cabinOrder.findUnique({
      where: { id: cabinOrderId },
      include: { manufacturer: true },
    });

    if (!cabinOrder) {
      throw new NotFoundException(`CabinOrder ${cabinOrderId} not found`);
    }
    if (!cabinOrder.manufacturer) {
      throw new BadRequestException(`CabinOrder ${cabinOrderId} has no manufacturer assigned`);
    }

    // Idempotent
    if (cabinOrder.commissionAccrued === true) {
      this.logger.warn(`Commission already accrued for CabinOrder ${cabinOrderId}`);
      return this.prisma.commissionRecord.findFirst({ where: { cabinOrderId } });
    }

    if (cabinOrder.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Cannot accrue commission for CabinOrder ${cabinOrderId} with status ${cabinOrder.status}. Must be DELIVERED.`
      );
    }

    const supplierPrice = cabinOrder.manufacturerPrice;
    const sellingPrice = cabinOrder.total;
    const margin = sellingPrice - supplierPrice;

    if (margin < 0) {
      throw new BadRequestException(
        `Cannot accrue commission for CabinOrder ${cabinOrderId}. Negative margin: ${margin} EGP.`
      );
    }

    const traderId = cabinOrder.manufacturerId;

    const result = await this.prisma.$transaction(async (tx) => {
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId },
        orderBy: { createdAt: 'desc' },
      });
      const balanceBefore = previousEntry?.balanceAfter || 0;

      const commissionRecord = await tx.commissionRecord.create({
        data: {
          cabinOrderId,
          traderId,
          supplierPrice,
          sellingPrice,
          margin,
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
        },
      });

      const commissionMargin = commissionRecord.margin;
      const balanceAfter = balanceBefore + commissionMargin;

      await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: { commissionAccrued: true, commissionAmount: commissionMargin },
      });

      await tx.traderProfile.update({
        where: { id: traderId },
        data: { commissionBalance: { increment: commissionMargin } },
      });

      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'ACCRUED',
          amount: commissionMargin,
          balanceBefore,
          balanceAfter,
          commissionRecordId: commissionRecord.id,
          description: `Commission accrued for CabinOrder ${cabinOrder.orderNumber}`,
        },
      });

      return commissionRecord;
    });

    this.logger.log(
      `Commission accrued: ${result.margin} EGP for CabinOrder ${cabinOrderId} (Manufacturer: ${cabinOrder.manufacturer.companyName})`
    );

    return result;
  }

  /**
   * Calculate commission rate for a trader and suborder
   * Priority: customCommissionRate > defaultCommissionRate > 2.5%
   */
  async calculateCommissionRate(traderId: string, subOrder?: any): Promise<number> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        customCommissionRate: true,
        defaultCommissionRate: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Priority order
    if (trader.customCommissionRate !== null) {
      return trader.customCommissionRate;
    }

    if (trader.defaultCommissionRate !== null) {
      return trader.defaultCommissionRate;
    }

    // Fallback to 2.5%
    return 2.5;
  }

  /**
   * Get trader's commission summary
   */
  async getTraderCommissionSummary(
    traderId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    const whereClause: any = {
      traderId,
    };

    if (startDate || endDate) {
      whereClause.accruedAt = {};
      if (startDate) {
        whereClause.accruedAt.gte = startDate;
      }
      if (endDate) {
        whereClause.accruedAt.lte = endDate;
      }
    }

    const [records, totals] = await Promise.all([
      this.prisma.commissionRecord.findMany({
        where: whereClause,
        include: {
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          projectOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              deliveredAt: true,
            },
          },
          cabinOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              deliveredAt: true,
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
            },
          },
        },
        orderBy: { accruedAt: 'desc' },
      }),
      this.prisma.commissionRecord.groupBy({
        by: ['status'],
        where: whereClause,
        _sum: {
          margin: true,
        },
        _count: true,
      }),
    ]);

    // Calculate summary by status
    const summary = {
      totalAccrued: 0,
      totalInvoiced: 0,
      totalPaid: 0,
      totalWaived: 0,
      countAccrued: 0,
      countInvoiced: 0,
      countPaid: 0,
      countWaived: 0,
      records,
    };

    totals.forEach((item) => {
      const amount = item._sum.margin || 0;
      const count = item._count;

      switch (item.status) {
        case CommissionStatus.ACCRUED:
          summary.totalAccrued = amount;
          summary.countAccrued = count;
          break;
        case CommissionStatus.INVOICED:
          summary.totalInvoiced = amount;
          summary.countInvoiced = count;
          break;
        case CommissionStatus.PAID:
          summary.totalPaid = amount;
          summary.countPaid = count;
          break;
        case CommissionStatus.WAIVED:
          summary.totalWaived = amount;
          summary.countWaived = count;
          break;
      }
    });

    return summary;
  }

  /**
   * Count accrued commissions for a trader
   */
  async countAccruedCommissions(traderId: string): Promise<number> {
    return this.prisma.commissionRecord.count({
      where: {
        traderId,
        status: CommissionStatus.ACCRUED,
      },
    });
  }

  /**
   * Waive commission (admin override)
   */
  async waiveCommission(commissionRecordId: string, reason: string, adminUserId: string) {
    this.logger.log(`Waiving commission record ${commissionRecordId}. Reason: ${reason}`);

    const record = await this.prisma.commissionRecord.findUnique({
      where: { id: commissionRecordId },
      include: { trader: true },
    });

    if (!record) {
      throw new NotFoundException(`Commission record ${commissionRecordId} not found`);
    }

    if (record.status === CommissionStatus.PAID) {
      throw new BadRequestException('Cannot waive a commission that has already been paid');
    }

    // Update record and adjust trader balance in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Update commission record
      const updated = await tx.commissionRecord.update({
        where: { id: commissionRecordId },
        data: {
          status: CommissionStatus.WAIVED,
          notes: `Waived by admin. Reason: ${reason}`,
        },
      });

      // Decrease trader's commission balance (only if not already invoiced/paid)
      if (record.status === CommissionStatus.ACCRUED) {
        await tx.traderProfile.update({
          where: { id: record.traderId },
          data: {
            commissionBalance: {
              decrement: record.margin,
            },
          },
        });
      }

      return updated;
    });

    this.logger.log(
      `Commission waived: ${record.margin} EGP for SubOrder ${record.subOrderId} (Trader: ${record.trader.companyName})`
    );

    return result;
  }

  /**
   * Get commission record by ID
   */
  async getCommissionRecord(id: string) {
    const record = await this.prisma.commissionRecord.findUnique({
      where: { id },
      include: {
        trader: {
          select: {
            id: true,
            companyName: true,
            companySlug: true,
          },
        },
        subOrder: {
          select: {
            id: true,
            orderId: true,
            total: true,
            status: true,
            deliveredAt: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Commission record ${id} not found`);
    }

    return record;
  }

  /**
   * Get all commission records (admin)
   */
  async getAllCommissionRecords(filters?: {
    traderId?: string;
    status?: CommissionStatus;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const { traderId, status, startDate, endDate, page = 1, limit = 50 } = filters || {};

    const whereClause: any = {};

    if (traderId) {
      whereClause.traderId = traderId;
    }

    if (status) {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.accruedAt = {};
      if (startDate) {
        whereClause.accruedAt.gte = startDate;
      }
      if (endDate) {
        whereClause.accruedAt.lte = endDate;
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.commissionRecord.findMany({
        where: whereClause,
        include: {
          trader: {
            select: {
              id: true,
              companyName: true,
              companySlug: true,
            },
          },
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
            },
          },
        },
        orderBy: { accruedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.commissionRecord.count({ where: whereClause }),
    ]);

    return {
      records,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get current trader balance (outstanding commissions)
   */
  async getTraderBalance(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        companyName: true,
        commissionBalance: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Get breakdown by status
    const breakdown = await this.prisma.commissionRecord.groupBy({
      by: ['status'],
      where: { traderId },
        _sum: {
          margin: true,
        },
      _count: true,
    });

    return {
      trader,
      balance: trader.commissionBalance,
      breakdown: breakdown.map((item) => ({
        status: item.status,
        amount: item._sum.margin || 0,
        count: item._count,
      })),
    };
  }
}
