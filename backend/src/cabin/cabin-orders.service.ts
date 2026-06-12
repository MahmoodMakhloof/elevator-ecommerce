import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus, Prisma } from '@prisma/client';
import { CommissionService } from '../commissions/commission.service';
import { CabinPricingService } from './cabin-pricing.service';
import { CabinDesignInputDto, SubmitCabinOrderDto } from './dto/cabin-design.dto';
import { POLICY_KEYS, getNumericSetting } from '../common/platform-settings.util';

/**
 * Cabin order status state machine — mirrors ProjectOrders.
 * PENDING → CONFIRMED → SHIPPED → DELIVERED (terminal)
 *        ↓          ↓         ↓
 *        └──────────┴─────────┴→ CANCELLED (terminal)
 */
const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

const ORDER_INCLUDE = {
  manufacturer: { select: { id: true, companyName: true, city: true, governorate: true, logo: true } },
  user: { select: { id: true, name: true, email: true, phone: true } },
  cabinDesign: true,
} satisfies Prisma.CabinOrderInclude;

@Injectable()
export class CabinOrdersService {
  private readonly logger = new Logger(CabinOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricingService: CabinPricingService,
    private readonly commissionService: CommissionService,
  ) {}

  /**
   * Convert a saved design into a real cabin order.
   * Re-quotes server-side (authoritative) — the client-side estimate is never trusted.
   */
  async createFromDesign(userId: string, designId: string, dto: SubmitCabinOrderDto) {
    const design = await this.prisma.cabinDesign.findUnique({ where: { id: designId } });
    if (!design || design.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    if (design.status !== 'DRAFT') {
      throw new BadRequestException('This design has already been submitted');
    }

    const input: CabinDesignInputDto = {
      widthMm: design.widthMm,
      depthMm: design.depthMm,
      heightMm: design.heightMm,
      wallMaterialId: design.wallMaterialId ?? undefined,
      ceilingMaterialId: design.ceilingMaterialId ?? undefined,
      floorOptionId: design.floorOptionId ?? undefined,
      doorStyleId: design.doorStyleId ?? undefined,
      doorPlacements: (design.doorPlacements as any) ?? [],
    };

    const quote = await this.pricingService.quote(design.manufacturerId, input);

    // Mandatory deposit: custom manufacturing carries real cost risk for the
    // manufacturer, so production starts only after the deposit is confirmed.
    const depositPercent = await getNumericSetting(this.prisma, POLICY_KEYS.CABIN_DEPOSIT_PERCENT);
    const depositAmount = depositPercent > 0 ? Math.round(quote.total * depositPercent) : 0;

    const orderNumber = await this.generateOrderNumber();

    const configSnapshot = {
      dimensions: quote.dimensions,
      doorPlacements: design.doorPlacements,
      selections: quote.selections,
      breakdown: quote.breakdown,
      commissionRate: quote.commissionRate,
      currency: quote.currency,
    };

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.cabinOrder.create({
        data: {
          orderNumber,
          cabinDesignId: design.id,
          userId,
          manufacturerId: design.manufacturerId,
          status: 'PENDING',
          paymentStatus: 'PENDING',
          paymentMethod: 'CASH_ON_DELIVERY',
          manufacturerPrice: quote.manufacturerPrice,
          platformMarkup: quote.platformMarkup,
          total: quote.total,
          currency: quote.currency,
          commissionRate: quote.commissionRate,
          configSnapshot: configSnapshot as any,
          notes: dto.notes,
          shippingAddress: dto.shippingAddress ?? undefined,
          billingAddress: dto.billingAddress ?? undefined,
          depositPercent,
          depositAmount,
          depositStatus: depositAmount > 0 ? 'PENDING' : 'NOT_REQUIRED',
        },
        include: ORDER_INCLUDE,
      });

      await tx.cabinDesign.update({
        where: { id: design.id },
        data: { status: 'SUBMITTED', estimatedPrice: quote.total },
      });

      return created;
    });

    this.logger.log(`Cabin order ${order.orderNumber} created (total ${order.total} ${order.currency})`);
    return order;
  }

  // ───────────────── Manufacturer order management ─────────────────

  listManufacturerOrders(manufacturerId: string, status?: OrderStatus) {
    return this.prisma.cabinOrder.findMany({
      where: { manufacturerId, ...(status ? { status } : {}) },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getManufacturerOrder(manufacturerId: string, id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!order || order.manufacturerId !== manufacturerId) {
      throw new NotFoundException('Cabin order not found');
    }
    return order;
  }

  /** Manufacturer-driven status transition; accrues commission on DELIVERED. */
  async updateStatus(
    manufacturerId: string,
    id: string,
    next: OrderStatus,
    cancellationReason?: string,
  ) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id } });
    if (!order || order.manufacturerId !== manufacturerId) {
      throw new NotFoundException('Cabin order not found');
    }

    const allowed = VALID_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Invalid status transition from ${order.status} to ${next}`,
      );
    }

    // Deposit gate: manufacturing must not start before the deposit is settled
    if (next === 'CONFIRMED' && order.depositStatus === 'PENDING') {
      throw new BadRequestException(
        `Cannot confirm cabin order before the deposit (${order.depositAmount} ${order.currency}) is confirmed. Confirm deposit receipt first.`,
      );
    }

    const data: Prisma.CabinOrderUpdateInput = { status: next };
    if (next === 'SHIPPED') data.shippedAt = new Date();
    if (next === 'CANCELLED') data.cancellationReason = cancellationReason ?? 'Cancelled by manufacturer';
    if (next === 'DELIVERED') {
      data.deliveredAt = new Date();
      // Cash-on-delivery is settled when delivered
      if (order.paymentStatus === 'PENDING') data.paymentStatus = 'PAID';
    }

    const updated = await this.prisma.cabinOrder.update({
      where: { id },
      data,
      include: ORDER_INCLUDE,
    });

    if (next === 'DELIVERED') {
      try {
        await this.commissionService.accrueCabinOrderCommission(id);
      } catch (err) {
        // Don't fail the status update if accrual hiccups; it's idempotent and retryable
        this.logger.error(`Commission accrual failed for cabin order ${id}: ${(err as Error).message}`);
      }
    }

    return updated;
  }

  // ───────────────────── Client order views ─────────────────────

  listMyOrders(userId: string) {
    return this.prisma.cabinOrder.findMany({
      where: { userId },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMyOrder(userId: string, id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Cabin order not found');
    }
    return order;
  }

  // ───────────────────────── Admin views ─────────────────────────

  listAllOrders(filters: { manufacturerId?: string; status?: OrderStatus }) {
    return this.prisma.cabinOrder.findMany({
      where: {
        ...(filters.manufacturerId ? { manufacturerId: filters.manufacturerId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAnyOrder(id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!order) throw new NotFoundException('Cabin order not found');
    return order;
  }

  // ───────────────────── Deposit management ─────────────────────

  /**
   * Confirm the deposit was received (manufacturer for their own orders, or admin).
   * Unlocks the PENDING → CONFIRMED transition.
   */
  async confirmDeposit(orderId: string, confirmedByUserId: string, manufacturerId?: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order || (manufacturerId && order.manufacturerId !== manufacturerId)) {
      throw new NotFoundException('Cabin order not found');
    }
    if (order.depositStatus === 'NOT_REQUIRED') {
      throw new BadRequestException('This order does not require a deposit');
    }
    if (order.depositStatus === 'CONFIRMED' || order.depositStatus === 'WAIVED') {
      return this.prisma.cabinOrder.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
    }

    const updated = await this.prisma.cabinOrder.update({
      where: { id: orderId },
      data: {
        depositStatus: 'CONFIRMED',
        depositConfirmedAt: new Date(),
        depositConfirmedBy: confirmedByUserId,
      },
      include: ORDER_INCLUDE,
    });

    await this.prisma.notification.create({
      data: {
        userId: order.userId,
        type: 'ORDER_STATUS_CHANGED',
        title: 'تم تأكيد استلام العربون',
        message: `تم تأكيد استلام عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج). جاري بدء التصنيع.`,
        link: `/cabin-orders/${order.id}`,
      },
    });

    this.logger.log(`Deposit confirmed for cabin order ${order.orderNumber} by ${confirmedByUserId}`);
    return updated;
  }

  /** Admin-only: waive the deposit for exceptional cases (trusted repeat customers). */
  async waiveDeposit(orderId: string, adminUserId: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Cabin order not found');
    if (order.depositStatus !== 'PENDING') {
      throw new BadRequestException(`Cannot waive deposit with status ${order.depositStatus}`);
    }

    const updated = await this.prisma.cabinOrder.update({
      where: { id: orderId },
      data: {
        depositStatus: 'WAIVED',
        depositConfirmedAt: new Date(),
        depositConfirmedBy: adminUserId,
      },
      include: ORDER_INCLUDE,
    });

    this.logger.log(`Deposit waived for cabin order ${order.orderNumber} by admin ${adminUserId}`);
    return updated;
  }

  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.cabinOrder.count();
    return `CAB-${year}-${String(count + 1).padStart(6, '0')}`;
  }
}
