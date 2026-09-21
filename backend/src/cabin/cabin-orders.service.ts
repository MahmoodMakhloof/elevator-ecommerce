import {
  Inject,
  Injectable,
  Logger,
  forwardRef,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus, Prisma } from '@prisma/client';
import { CommissionService } from '../commissions/commission.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { SubmitCabinOrderDto } from './dto/cabin-design.dto';
import { POLICY_KEYS, getNumericSetting } from '../common/platform-settings.util';
import { gt, round2, toDecimal, toNumber } from '../common/money.util';
import { stripSupplierIdentity, stripInternalCostFields } from '../common/supplier-privacy';

/**
 * Cabin order status state machine — mirrors ProjectOrders.
 * PENDING → CONFIRMED → SHIPPED → DELIVERED (terminal)
 *        ↓          ↓         ↓
 *        └──────────┴─────────┴→ CANCELLED (terminal)
 */
const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  // PROCESSING = in production. Nothing used to transition INTO it, so the
  // state existed but was unreachable and a custom cabin — weeks of
  // manufacturing — showed the customer nothing at all between "confirmed"
  // and "shipped". CONFIRMED -> SHIPPED stays legal for a factory that does
  // not want to track the intermediate step.
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
  // Derived for marketplace Orders only; a cabin order never enters it.
  DELIVERY_FAILED: [],
};

const ORDER_INCLUDE = {
  manufacturer: { select: { id: true, companyName: true, city: true, governorate: true, logo: true } },
  user: { select: { id: true, name: true, email: true, phone: true } },
  cabinDesign: true,
} satisfies Prisma.CabinOrderInclude;

/**
 * Customer view of a cabin order: identity-stripped, and with `chainSnapshot`
 * dropped entirely rather than merely de-identified.
 *
 * `chainSnapshot` is the full assignment attempt log — every factory tried,
 * in order, each entry roughly `{attemptOrder, manufacturerId, cost, score}`.
 * Stripping just the ids would still leave Montra's internal per-factory cost
 * and ranking score in a customer-facing payload — exactly the kind of
 * internal pricing this platform protects everywhere else (see
 * supplierTotalPrice/supplierUnitPrice stripping on every non-admin read).
 * It has no customer use, so it is omitted outright. The persisted row is
 * untouched — only this outward view drops it.
 *
 * `manufacturerPrice` ("what the accepting manufacturer is owed") and
 * `platformMarkup` (the platform's margin on top of it) are the same class
 * of internal cost data as the chain's per-attempt `cost` — schema-documented
 * as internal — and are dropped for the same reason (via the shared
 * `stripInternalCostFields`), unconditionally, on every customer read.
 * Before a manufacturer has accepted they are 0 anyway, so the strip is a
 * no-op then; after acceptance they hold a real value, which is exactly
 * when the strip starts to matter.
 */
function toCustomerOrder<T extends { chainSnapshot?: unknown }>(order: T): Omit<T, 'chainSnapshot'> {
  const { chainSnapshot: _chainSnapshot, ...rest } = stripInternalCostFields(
    stripSupplierIdentity(order),
  ) as T & { chainSnapshot?: unknown };
  return rest;
}

@Injectable()
export class CabinOrdersService {
  private readonly logger = new Logger(CabinOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly marketPricing: CabinMarketPricingService,
    private readonly commissionService: CommissionService,
    @Inject(forwardRef(() => CabinAssignmentService))
    private readonly assignmentService: CabinAssignmentService,
  ) {}

  /**
   * Convert a saved design into a real cabin order.
   * Re-quotes server-side (authoritative) — the client-side estimate is never trusted.
   */
  async createFromDesign(userId: string, designId: string, dto: SubmitCabinOrderDto) {
    const design = await this.prisma.cabinDesign.findUnique({
      where: { id: designId },
      include: { selections: true },
    });
    if (!design || design.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    if (design.status !== 'DRAFT') {
      throw new BadRequestException('This design has already been submitted');
    }

    // Authoritative re-quote against the whole market. The draft estimate is never
    // trusted, and this is the moment the chain and the price are frozen together.
    const quote = await this.marketPricing.quote({
      widthMm: design.widthMm,
      depthMm: design.depthMm,
      heightMm: design.heightMm,
      doorPlacements: (design.doorPlacements as any) ?? [],
      optionIds: (design.selections ?? []).map((s) => s.optionId),
    });

    // Mandatory deposit: custom manufacturing carries real cost risk for the
    // manufacturer, so production starts only after the deposit is confirmed.
    const depositPercent = await getNumericSetting(this.prisma, POLICY_KEYS.CABIN_DEPOSIT_PERCENT);
    const depositAmount = depositPercent > 0
      ? toDecimal(Math.round(toDecimal(quote.total).mul(depositPercent).toNumber()))
      : toDecimal(0);

    // Immutable copy of what was ordered and how the price was built. Read by the
    // invoice, the manufacturer's job sheet, and any later dispute — none of which
    // may be affected by a subsequent catalog or price-book edit.
    const configSnapshot = {
      dimensions: quote.dimensions,
      doorPlacements: design.doorPlacements,
      lines: quote.lines,
      baseAmount: quote.baseAmount,
      commissionRate: quote.commissionRate,
      currency: quote.currency,
      estimatedLeadTimeDays: quote.estimatedLeadTimeDays,
      hasFallback: quote.hasFallback,
    };

    // Retry on order-number unique-constraint collisions. The random suffix makes
    // collisions unlikely, but under high concurrency Date.now() can collide.
    const maxRetries = 5;
    let order: any;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const orderNumber = this.generateOrderNumber();
      try {
        order = await this.prisma.$transaction(async (tx) => {
          // Lock the design row and re-check status inside the transaction so
          // concurrent submit calls cannot create multiple orders from the same
          // DRAFT design.
          await tx.$queryRaw`SELECT id, status FROM cabin_designs WHERE id = ${design.id} FOR UPDATE`;
          const lockedDesign = await tx.cabinDesign.findUnique({ where: { id: design.id } });
          if (!lockedDesign || lockedDesign.status !== 'DRAFT') {
            throw new BadRequestException('This design has already been submitted');
          }

          const created = await tx.cabinOrder.create({
            data: {
              orderNumber,
              cabinDesignId: design.id,
              userId,
              // No manufacturer yet — the assignment chain picks one once the
              // deposit is confirmed. manufacturerPrice/platformMarkup stay 0
              // until whoever accepts fixes what they are actually paid.
              status: 'PENDING',
              paymentStatus: 'PENDING',
              paymentMethod: 'CASH_ON_DELIVERY',
              assignmentState: 'NOT_STARTED',
              chainSnapshot: quote.chain as any,
              total: quote.total,
              currency: quote.currency,
              commissionRate: quote.commissionRate,
              configSnapshot: configSnapshot as any,
              notes: dto.notes,
              shippingAddress: dto.shippingAddress ?? undefined,
              billingAddress: dto.billingAddress ?? undefined,
              depositPercent,
              depositAmount,
              depositStatus: gt(depositAmount, 0) ? 'PENDING' : 'NOT_REQUIRED',
            },
            include: ORDER_INCLUDE,
          });

          await tx.cabinDesign.update({
            where: { id: design.id },
            data: { status: 'SUBMITTED', estimatedPrice: quote.total },
          });

          return created;
        });
        break; // success
      } catch (err: any) {
        // Only retry on order-number unique constraint collisions.
        if (err.code === 'P2002' && err.meta?.target?.includes('orderNumber')) {
          continue;
        }
        throw err;
      }
    }

    if (!order) {
      throw new InternalServerErrorException(
        `Failed to create cabin order after ${maxRetries} attempts due to order-number collisions`,
      );
    }

    await this.notifyOrder(order, 'تم استلام طلب الكابينة');

    // Nothing to wait for when no deposit is due, so offer the job now.
    // The assignment chain is otherwise only ever started by
    // DepositEscrowService on confirm/waive, which means an order created
    // while cabin_deposit_percent is 0 would sit at NOT_STARTED forever with
    // nobody offered it and no alert. Non-fatal: the order exists either way,
    // and an unstarted chain is recoverable by the timeout cron or an admin.
    if (order.depositStatus === 'NOT_REQUIRED') {
      try {
        await this.assignmentService.startChain(order.id);
      } catch (error) {
        this.logger.error(
          `Cabin order ${order.orderNumber} needs no deposit but the assignment chain did not start: ${(error as Error).message}`,
        );
      }
    }

    this.logger.log(`Cabin order ${order.orderNumber} created (total ${toNumber(order.total)} ${order.currency})`);
    return toCustomerOrder(order);
  }

  private async notifyOrder(order: any, title: string) {
    try {
      const message = `${title} — رقم الطلب ${order.orderNumber}`;
      await Promise.all([
        this.prisma.notification.create({ data: { userId: order.userId, type: 'SYSTEM_ALERT', title, message, link: `/cabin-orders/${order.id}` } }),
        this.prisma.notification.create({ data: { type: 'SYSTEM_ALERT', title, message, link: `/dashboard/cabin-orders/${order.id}` } }),
      ]);
    } catch (error) {
      this.logger.error(`Cabin order notification failed: ${(error as Error).message}`);
    }
  }

  // ───────────────── Manufacturer order management ─────────────────

  listManufacturerOrders(manufacturerId: string, status?: OrderStatus) {
    return this.prisma.cabinOrder.findMany({
      where: { manufacturerId, ...(status ? { status } : {}) },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Orders currently offered to this manufacturer and awaiting an answer.
   *
   * These have no manufacturerId yet — that is only set on acceptance — so they
   * are invisible to listManufacturerOrders. Without this the manufacturer would
   * simply never see the work being offered to them.
   */
  async listOfferedOrders(manufacturerId: string) {
    const offers = await this.prisma.cabinOrderAssignment.findMany({
      where: { manufacturerId, status: 'PENDING' },
      orderBy: { assignedAt: 'desc' },
      include: {
        cabinOrder: {
          include: {
            user: { select: { id: true, name: true, phone: true } },
            cabinDesign: {
              include: { selections: { include: { option: { include: { group: true } } } } },
            },
          },
        },
      },
    });

    // The offered price is what THEY are paid, not the customer total — showing
    // the customer total here would misrepresent the job's value to them.
    return offers.map((offer) => ({
      offerId: offer.id,
      offeredAt: offer.assignedAt,
      respondBy: offer.timeoutAt,
      attemptOrder: offer.attemptOrder,
      yourPrice: toNumber(offer.quotedCost),
      order: offer.cabinOrder,
    }));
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

    // Deposit gate: manufacturing must not start until funds are verified in the
    // platform account (CONFIRMED) or explicitly waived. PENDING/RECEIPT_SUBMITTED
    // both mean money hasn't been confirmed yet.
    if (
      next === 'CONFIRMED' &&
      (order.depositStatus === 'PENDING' || order.depositStatus === 'RECEIPT_SUBMITTED')
    ) {
      throw new BadRequestException(
        `Cannot confirm cabin order before the deposit (${toNumber(order.depositAmount)} ${order.currency}) is confirmed by the platform.`,
      );
    }

    const data: Prisma.CabinOrderUpdateInput = { status: next };
    if (next === 'SHIPPED') data.shippedAt = new Date();
    if (next === 'CANCELLED') {
      data.cancellationReason = cancellationReason ?? 'Cancelled by manufacturer';
      // Record the status we cancelled from — drives the refund vs forfeit policy
      // for any deposit held in escrow.
      data.cancelledFromStatus = order.status;
    }
    if (next === 'DELIVERED') {
      data.deliveredAt = new Date();
      // paymentStatus is deliberately NOT set here. The factory makes this
      // call themselves and collects the remaining balance in cash, which the
      // platform never sees — so flipping the order to PAID asserted a payment
      // nobody had verified, on the word of the party being paid. It is not
      // load-bearing either: escrow settlement gates on status === 'DELIVERED'.
      // DepositEscrowService.settleDeposit records PAID instead, at the point
      // an admin actually reconciles the money.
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

    const statusLabel = { CONFIRMED: 'تم تأكيد طلب الكابينة', PROCESSING: 'بدأ تصنيع الكابينة', SHIPPED: 'تم شحن الكابينة', DELIVERED: 'تم تسليم الكابينة', CANCELLED: 'تم إلغاء طلب الكابينة' }[next] || 'تم تحديث طلب الكابينة';
    await this.notifyOrder(updated, statusLabel);
    return updated;
  }

  // ───────────────────── Client order views ─────────────────────

  async listMyOrders(userId: string) {
    const orders = await this.prisma.cabinOrder.findMany({
      where: { userId },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((order) => toCustomerOrder(order));
  }

  async getMyOrder(userId: string, id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Cabin order not found');
    }
    return toCustomerOrder(order);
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
    const order = await this.prisma.cabinOrder.findUnique({
      where: { id },
      include: {
        ...ORDER_INCLUDE,
        // Admins need the whole offer trail — who was asked, in what order, and
        // why they said no — to resolve an escalated order sensibly.
        assignments: {
          orderBy: { attemptOrder: 'asc' },
          include: { manufacturer: { select: { id: true, companyName: true } } },
        },
      },
    });
    if (!order) throw new NotFoundException('Cabin order not found');
    return order;
  }

  // Deposit lifecycle now lives in DepositEscrowService (funds are held by the
  // platform, so only the platform/admin can verify and settle them).

  private generateOrderNumber(): string {
    const year = new Date().getFullYear();
    const suffix = Math.random().toString(36).substr(2, 9).toUpperCase();
    return `CAB-${year}-${Date.now()}-${suffix}`;
  }
}
