// ========================================================
// DELIVERY NOTE SERVICE - IMPLEMENTATION EXAMPLE
// Description: Complete TypeScript service for DeliveryNote management
// Author: Senior System Designer
// Date: 2026-01-09
// ========================================================

import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../payments/ledger.service';
import { 
  DeliveryNoteStatus, 
  DeliveryConfirmationType, 
  CommissionStatus,
  SubOrderStatus 
} from '@prisma/client';

// ========================================================
// DTOs (Data Transfer Objects)
// ========================================================

interface CreateDeliveryNoteDto {
  subOrderId: string;
  deliveredAt?: Date;
  notes?: string;
}

interface ConfirmDeliveryDto {
  confirmationType: DeliveryConfirmationType;
  confirmedBy: string; // User ID
  notes?: string;
}

interface RejectDeliveryDto {
  reason: string;
  rejectedBy: string; // User ID
}

interface DeliveryNoteFilters {
  status?: DeliveryNoteStatus;
  traderId?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  limit?: number;
}

// ========================================================
// DELIVERY NOTE SERVICE
// ========================================================

@Injectable()
export class DeliveryNoteService {
  private readonly logger = new Logger(DeliveryNoteService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService
  ) {}

  /**
   * Generate unique delivery note number
   * Format: DN-YYYY-NNNNNN (e.g., DN-2026-000042)
   */
  private async generateDeliveryNoteNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `DN-${year}-`;

    // Get latest delivery note for this year
    const latestNote = await this.prisma.deliveryNote.findFirst({
      where: {
        deliveryNoteNumber: {
          startsWith: prefix,
        },
      },
      orderBy: {
        deliveryNoteNumber: 'desc',
      },
    });

    let nextNumber = 1;
    if (latestNote) {
      const currentNumber = parseInt(
        latestNote.deliveryNoteNumber.replace(prefix, '')
      );
      nextNumber = currentNumber + 1;
    }

    return `${prefix}${nextNumber.toString().padStart(6, '0')}`;
  }

  /**
   * Create delivery note for a SubOrder
   * Business Rule: Only ONE delivery note per SubOrder
   */
  async createDeliveryNote(dto: CreateDeliveryNoteDto) {
    // ✅ Check if delivery note already exists
    const existing = await this.prisma.deliveryNote.findUnique({
      where: { subOrderId: dto.subOrderId },
    });

    if (existing) {
      throw new BadRequestException(
        `Delivery note already exists for SubOrder ${dto.subOrderId}`
      );
    }

    // Get SubOrder with related data
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: dto.subOrderId },
      include: {
        order: {
          include: {
            user: true,
          },
        },
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: true,
              },
            },
          },
        },
        trader: true,
      },
    });

    if (!subOrder) {
      throw new NotFoundException(`SubOrder ${dto.subOrderId} not found`);
    }

    // ✅ Validate SubOrder status
    if (!['SHIPPED', 'DELIVERED', 'CASH_RECEIVED'].includes(subOrder.status)) {
      throw new BadRequestException(
        `SubOrder must be in SHIPPED, DELIVERED, or CASH_RECEIVED status to create delivery note`
      );
    }

    // Generate delivery note number
    const deliveryNoteNumber = await this.generateDeliveryNoteNumber();

    // Extract items (NO PRICES)
    const items = subOrder.subOrderItems.map((soi) => ({
      itemId: soi.orderItem.itemId,
      itemName: soi.orderItem.item?.name || 'Unknown Item',
      quantity: soi.orderItem.quantity,
      unit: 'PCS', // Default unit, can be enhanced
    }));

    // Extract customer details from order
    const shippingAddress = subOrder.order.shippingAddress as any;
    const customerDetails = {
      name: shippingAddress?.name || subOrder.order.user.name,
      address: shippingAddress?.street || 'N/A',
      city: shippingAddress?.city || 'N/A',
      phone: shippingAddress?.phone || subOrder.order.user.phone || 'N/A',
    };

    // Create delivery note
    const deliveryNote = await this.prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber,
        subOrderId: dto.subOrderId,
        orderId: subOrder.orderId,
        deliveredBy: subOrder.traderId,
        deliveredAt: dto.deliveredAt || new Date(),
        status: DeliveryNoteStatus.PENDING,
        items,
        customerDetails,
        notes: dto.notes,
      },
      include: {
        subOrder: true,
        vendor: true,
      },
    });

    this.logger.log(
      `Delivery note ${deliveryNoteNumber} created for SubOrder ${dto.subOrderId}`
    );

    return deliveryNote;
  }

  /**
   * Confirm delivery
   * Trigger: Vendor/Client/Admin confirms delivery
   * Effect: Creates commission record and ledger entry
   */
  async confirmDelivery(deliveryNoteId: string, dto: ConfirmDeliveryDto) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
      include: {
        subOrder: {
          include: {
            trader: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      throw new BadRequestException('Delivery already confirmed');
    }

    if (deliveryNote.status === DeliveryNoteStatus.REJECTED) {
      throw new BadRequestException(
        'Cannot confirm a rejected delivery note'
      );
    }

    // ✅ ATOMIC TRANSACTION: Update delivery note + Trigger commission
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Update delivery note
      const updatedNote = await tx.deliveryNote.update({
        where: { id: deliveryNoteId },
        data: {
          status: DeliveryNoteStatus.CONFIRMED,
          confirmationType: dto.confirmationType,
          confirmedAt: new Date(),
          confirmedBy: dto.confirmedBy,
          notes: dto.notes || deliveryNote.notes,
        },
      });

      // 2. Update SubOrder status
      await tx.subOrder.update({
        where: { id: deliveryNote.subOrderId },
        data: { status: SubOrderStatus.DELIVERED },
      });

      // 3. Accrue commission (if not already done)
      let commissionRecord = await tx.commissionRecord.findUnique({
        where: { subOrderId: deliveryNote.subOrderId },
      });

      if (!commissionRecord) {
        commissionRecord = await this.accrueCommission(
          tx,
          deliveryNote.subOrder
        );

        // Link commission to delivery note
        await tx.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { commissionRecordId: commissionRecord.id },
        });

        this.logger.log(
          `Commission accrued: ${commissionRecord.commissionAmount} EGP for SubOrder ${deliveryNote.subOrderId}`
        );
      } else {
        this.logger.warn(
          `Commission already exists for SubOrder ${deliveryNote.subOrderId}`
        );
      }

      return { updatedNote, commissionRecord };
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} confirmed by ${dto.confirmedBy}`
    );

    return result;
  }

  /**
   * Accrue commission for a SubOrder
   * Internal method called during delivery confirmation
   */
  private async accrueCommission(tx: any, subOrder: any) {
    // Get trader's commission rate
    const trader = subOrder.trader;
    if (!trader) {
      throw new BadRequestException(
        `No trader assigned to SubOrder ${subOrder.id}`
      );
    }

    const commissionRate =
      trader.customCommissionRate ?? trader.defaultCommissionRate;
    const baseAmount = subOrder.total;
    const commissionAmount = (baseAmount * commissionRate) / 100;

    // Create commission record
    const commissionRecord = await tx.commissionRecord.create({
      data: {
        subOrderId: subOrder.id,
        traderId: subOrder.traderId,
        orderId: subOrder.orderId,
        commissionRate,
        baseAmount,
        commissionAmount,
        status: CommissionStatus.ACCRUED,
        accruedAt: new Date(),
      },
    });

    // Update SubOrder commission fields
    await tx.subOrder.update({
      where: { id: subOrder.id },
      data: {
        commissionAccrued: true,
        commissionRate,
        commissionAmount,
      },
    });

    // Create ledger entry (COMMISSION_RECEIVED)
    // Note: LedgerService methods may need to accept tx parameter for transactions
    await this.ledgerService.logCommissionReceived({
      orderId: subOrder.orderId,
      subOrderId: subOrder.id,
      amount: commissionAmount,
      commissionRate,
    });

    return commissionRecord;
  }

  /**
   * Reject delivery
   * Use case: Customer disputes delivery or items damaged
   */
  async rejectDelivery(deliveryNoteId: string, dto: RejectDeliveryDto) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      throw new BadRequestException(
        'Cannot reject a confirmed delivery note (use admin override if needed)'
      );
    }

    // Update delivery note
    const updatedNote = await this.prisma.deliveryNote.update({
      where: { id: deliveryNoteId },
      data: {
        status: DeliveryNoteStatus.REJECTED,
        notes: `REJECTED: ${dto.reason}\n${deliveryNote.notes || ''}`,
        confirmedBy: dto.rejectedBy,
        confirmedAt: new Date(),
      },
    });

    // Update SubOrder status
    await this.prisma.subOrder.update({
      where: { id: deliveryNote.subOrderId },
      data: {
        status: SubOrderStatus.REJECTED,
        rejectionReason: dto.reason,
        rejectedAt: new Date(),
      },
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} rejected: ${dto.reason}`
    );

    return updatedNote;
  }

  /**
   * Get delivery note by ID
   */
  async getDeliveryNote(id: string) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        subOrder: {
          include: {
            order: true,
            trader: true,
          },
        },
        vendor: true,
        commissionRecord: true,
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${id} not found`);
    }

    return deliveryNote;
  }

  /**
   * Get delivery note by SubOrder ID
   */
  async getDeliveryNoteBySubOrder(subOrderId: string) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { subOrderId },
      include: {
        subOrder: {
          include: {
            order: true,
            trader: true,
          },
        },
        vendor: true,
        commissionRecord: true,
      },
    });

    // Not finding a delivery note is not necessarily an error
    // (SubOrder may not have been delivered yet)
    return deliveryNote;
  }

  /**
   * List delivery notes with filters
   */
  async listDeliveryNotes(filters: DeliveryNoteFilters) {
    const {
      status,
      traderId,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = filters;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (traderId) {
      where.deliveredBy = traderId;
    }

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [data, total] = await Promise.all([
      this.prisma.deliveryNote.findMany({
        where,
        include: {
          subOrder: true,
          vendor: true,
          commissionRecord: {
            select: {
              id: true,
              commissionAmount: true,
              status: true,
            },
          },
        },
        orderBy: { deliveredAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.deliveryNote.count({ where }),
    ]);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Auto-confirm pending deliveries after timeout
   * Use case: Cron job that runs daily to auto-confirm deliveries after 48 hours
   */
  async autoConfirmPendingDeliveries(timeoutHours: number = 48) {
    const cutoffDate = new Date(Date.now() - timeoutHours * 60 * 60 * 1000);

    const pendingNotes = await this.prisma.deliveryNote.findMany({
      where: {
        status: DeliveryNoteStatus.PENDING,
        deliveredAt: {
          lt: cutoffDate,
        },
      },
    });

    this.logger.log(
      `Auto-confirming ${pendingNotes.length} pending deliveries older than ${timeoutHours} hours`
    );

    const results = [];
    for (const note of pendingNotes) {
      try {
        const result = await this.confirmDelivery(note.id, {
          confirmationType: DeliveryConfirmationType.AUTO,
          confirmedBy: 'system',
          notes: `Auto-confirmed after ${timeoutHours} hour timeout`,
        });
        results.push(result);
      } catch (error) {
        this.logger.error(
          `Failed to auto-confirm delivery note ${note.deliveryNoteNumber}: ${error.message}`
        );
      }
    }

    return {
      confirmed: results.length,
      failed: pendingNotes.length - results.length,
    };
  }

  /**
   * Get delivery notes summary for a trader
   */
  async getTraderSummary(traderId: string, startDate?: Date, endDate?: Date) {
    const where: any = {
      deliveredBy: traderId,
    };

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [total, pending, confirmed, rejected] = await Promise.all([
      this.prisma.deliveryNote.count({ where }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.PENDING },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.REJECTED },
      }),
    ]);

    // Get total commission from confirmed deliveries
    const confirmedNotes = await this.prisma.deliveryNote.findMany({
      where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      include: {
        commissionRecord: {
          select: { commissionAmount: true },
        },
      },
    });

    const totalCommission = confirmedNotes.reduce(
      (sum, note) => sum + (note.commissionRecord?.commissionAmount || 0),
      0
    );

    return {
      traderId,
      summary: {
        total,
        pending,
        confirmed,
        rejected,
        totalCommission,
      },
    };
  }
}

// ========================================================
// USAGE EXAMPLES
// ========================================================

/*
// 1. Create delivery note when vendor ships
const deliveryNote = await deliveryNoteService.createDeliveryNote({
  subOrderId: 'suborder-uuid',
  deliveredAt: new Date(),
  notes: 'Delivered to front desk'
});

// 2. Vendor confirms delivery
const confirmed = await deliveryNoteService.confirmDelivery(
  deliveryNote.id,
  {
    confirmationType: DeliveryConfirmationType.VENDOR_CLICK,
    confirmedBy: 'vendor-user-id',
    notes: 'Signed by customer'
  }
);
// → Creates commission record
// → Creates ledger entry (COMMISSION_RECEIVED)
// → Updates SubOrder status to DELIVERED

// 3. Client acknowledges receipt (optional)
const clientAck = await deliveryNoteService.confirmDelivery(
  deliveryNote.id,
  {
    confirmationType: DeliveryConfirmationType.CLIENT_ACK,
    confirmedBy: 'client-user-id',
    notes: 'Received in good condition'
  }
);

// 4. List pending deliveries for a trader
const pending = await deliveryNoteService.listDeliveryNotes({
  status: DeliveryNoteStatus.PENDING,
  traderId: 'trader-uuid',
  page: 1,
  limit: 20
});

// 5. Get trader's delivery summary
const summary = await deliveryNoteService.getTraderSummary(
  'trader-uuid',
  new Date('2026-01-01'),
  new Date('2026-01-31')
);
// → Returns: { total, pending, confirmed, rejected, totalCommission }

// 6. Cron job: Auto-confirm pending deliveries
// Run daily at midnight
const autoConfirmed = await deliveryNoteService.autoConfirmPendingDeliveries(48);
// → Confirms all deliveries older than 48 hours
*/

// ========================================================
// CONTROLLER ENDPOINTS (Example)
// ========================================================

/*
import { Controller, Post, Get, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DeliveryNoteService } from './delivery-note.service';

@Controller('api/trader/delivery-notes')
@UseGuards(JwtAuthGuard)
export class DeliveryNoteController {
  constructor(private deliveryNoteService: DeliveryNoteService) {}

  // Create delivery note
  @Post()
  async create(@Body() dto: CreateDeliveryNoteDto, @CurrentUser() user: any) {
    return this.deliveryNoteService.createDeliveryNote(dto);
  }

  // Confirm delivery
  @Post(':id/confirm')
  async confirm(@Param('id') id: string, @CurrentUser() user: any) {
    return this.deliveryNoteService.confirmDelivery(id, {
      confirmationType: DeliveryConfirmationType.VENDOR_CLICK,
      confirmedBy: user.id
    });
  }

  // Reject delivery
  @Post(':id/reject')
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectDeliveryDto,
    @CurrentUser() user: any
  ) {
    return this.deliveryNoteService.rejectDelivery(id, {
      ...dto,
      rejectedBy: user.id
    });
  }

  // Get delivery note
  @Get(':id')
  async get(@Param('id') id: string) {
    return this.deliveryNoteService.getDeliveryNote(id);
  }

  // List delivery notes
  @Get()
  async list(@Query() filters: DeliveryNoteFilters, @CurrentUser() user: any) {
    return this.deliveryNoteService.listDeliveryNotes({
      ...filters,
      traderId: user.traderProfile?.id
    });
  }

  // Get summary
  @Get('summary')
  async summary(@CurrentUser() user: any) {
    return this.deliveryNoteService.getTraderSummary(user.traderProfile?.id);
  }
}
*/
