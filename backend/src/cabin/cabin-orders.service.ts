import {
  Inject,
  Injectable,
  Logger,
  forwardRef,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  UnprocessableEntityException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { auditRefund, refundCabinWalletPartTx, RefundOutcome } from '../orders/wallet-refund';
import { emitNotificationCreated } from '../notifications/notification-events';
import { msg, notificationI18n } from '../notifications/notification-i18n';
import { OrderStatus, Prisma } from '@prisma/client';
import { CommissionService } from '../commissions/commission.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { SubmitCabinOrderDto } from './dto/cabin-design.dto';
import { POLICY_KEYS, getNumericSetting } from '../common/platform-settings.util';
import { gt, round2, toDecimal, toNumber } from '../common/money.util';
import { CabinAssignmentService, CANCELLATION_PENALTY } from './cabin-assignment.service';
import {
  MANUFACTURER_ORDER_INCLUDE,
  ManufacturerOrderRow,
  OptionNames,
  layoutOptionIdsOf,
  toManufacturerOrderView,
} from './cabin-manufacturer-view';
import { stripSupplierIdentity, stripInternalCostFields } from '../common/supplier-privacy';
import { defaultCopPlacement } from './cop-placement';
import { layoutProblem, type LayoutInput } from './layout-check';
import { firstNonWallFinish, notAWallFinish } from './layout-finishes';
import { cabinRemainingAmount, canCustomerCancel } from './cabin-cancel-policy';
import { FALLBACK_TEMPLATES, whatsappFallback } from '../notifications/whatsapp-fallback';
import { awaitingTransfer, paymentDueAt } from '../orders/payment-deadline';
import { readRegistryNumber } from '../settings/settings-reader';

export const CABIN_HOLD_HOURS_KEY = 'cabin.depositHoldHours';

/** `cabin.depositHoldHours` (default 72; 0 = unpaid cabin orders never expire). */
export async function readCabinHoldHours(prisma: PrismaService): Promise<number> {
  try {
    const n = await readRegistryNumber(prisma as any, CABIN_HOLD_HOURS_KEY);
    return Number.isFinite(n) ? n : 72;
  } catch {
    return 72;
  }
}

/**
 * Cabin order status state machine.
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
 * A cabin order as its customer may see it. The raw row carries the factory
 * chain (manufacturer ids + their frozen costs), the accepted factory's price,
 * the platform markup and the commission fields — none of which the customer
 * may see (factory identity included — see supplier-privacy.ts). Keeps every
 * field the customer order pages read.
 */
export function toCustomerCabinOrderView(order: any) {
  if (!order) return order;
  const {
    manufacturerPrice,
    platformMarkup,
    chainSnapshot,
    commissionRate,
    commissionAmount,
    commissionAccrued,
    depositConfirmedBy,
    cancelledBy,
    cancellationOutcome,
    escalatedAt,
    // Internal assignment machinery (OFFERING / ESCALATED would tell the
    // customer that factories are refusing the job). The customer pages key
    // off `status` only.
    assignmentState,
    user,
    ...safe
  } = order;
  const {
    commissionRate: rate,
    baseAmount: _base,
    hasFallback: _fallback,
    lines,
    ...snapshot
  } = (order.configSnapshot ?? {}) as Record<string, any>;
  // The snapshot lines are the price-setting factory's NET costs. Gross them up
  // by the frozen commission exactly as toPublicQuote does, so the customer
  // sees the same breakdown they were quoted, and drop the internal groupId.
  if (Array.isArray(lines)) {
    const factor = 1 + (Number(rate) || 0) / 100;
    snapshot.lines = lines.map(({ groupId: _groupId, ...line }: Record<string, any>) => ({
      ...line,
      amount: toNumber(round2(toDecimal(line.amount ?? 0).mul(factor))),
    }));
  }
  // Supplier anonymity: no factory identity and no internal cost field ever
  // reaches the customer, whatever the row happened to include.
  return stripInternalCostFields(
    stripSupplierIdentity({
      ...safe,
      configSnapshot: snapshot,
      user: user ? { id: user.id, name: user.name, phone: user.phone } : user,
      // 60% (total − deposit) is paid in cash to the factory on delivery.
      remainingAmount: cabinRemainingAmount(order),
      // Computed on the raw row only (the factory fields are stripped below); kept on a re-run.
      canCancel: 'canCancel' in order ? order.canCancel : canCustomerCancel({ ...order, assignmentState }),
    }),
  );
}

function toCustomerOrder(order: any) {
  return toCustomerCabinOrderView(order);
}

/** A valid expected-arrival date from the factory (not more than a year out), else null. */
export function cabinEta(v: string | null | undefined, now = new Date()): Date | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() > now.getTime() + 366 * 86_400_000) return null;
  return d;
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
    // A factory cancel (legacy factory-first flow included) gives the
    // unconfirmed deposit's wallet part back in its own transaction.
    @Optional() private readonly wallet?: WalletService,
  ) {}

  /**
   * Convert a saved design into a real cabin order.
   * Re-quotes server-side (authoritative) — the client-side estimate is never trusted.
   */
  /** A layout the factory can build: fixtures clear of doors and the panel, glass only where it can go, and real wall finishes. */
  private async assertBuildableLayout(design: {
    widthMm: number;
    depthMm: number;
    heightMm: number;
    doorPlacements: unknown;
    copPlacement?: unknown;
    layout?: unknown;
  }) {
    const layout = (design.layout ?? null) as LayoutInput | null;
    if (!layout) return;
    const problem = layoutProblem(layout, {
      widthMm: design.widthMm,
      depthMm: design.depthMm,
      heightMm: design.heightMm,
      doorPlacements: (design.doorPlacements as any) ?? [],
      copPlacement: (design.copPlacement as any) ?? null,
    });
    if (problem) throw new UnprocessableEntityException(`${problem}. Fix it in Placement before ordering.`);
    // Saved drafts are checked at save time too, but a finish can be retired
    // or regrouped between saving and ordering.
    const badFinish = await firstNonWallFinish(this.prisma, layout);
    if (badFinish) throw new UnprocessableEntityException(notAWallFinish(badFinish));
  }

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

    // The layout is frozen onto the order and built as-is: refuse one that cannot be.
    await this.assertBuildableLayout(design);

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
      // What kind of lift the factory is building and for what load. Orders
      // placed before these were frozen lack them: readers treat an absent
      // elevatorType as PASSENGER and an absent ratedLoadKg/name as unknown.
      elevatorType: design.elevatorType ?? 'PASSENGER',
      ratedLoadKg: design.ratedLoadKg ?? null,
      name: design.name ?? null,
      dimensions: quote.dimensions,
      doorPlacements: design.doorPlacements,
      // Frozen with the doors: the factory cuts the panel opening from this.
      // A design saved before the panel existed gets the usual spot by the door.
      copPlacement:
        (design as any).copPlacement ??
        defaultCopPlacement((design.doorPlacements as any) ?? [], design),
      // Fixture placement as the customer set it; null = Montra's standard placement.
      layout: (design as any).layout ?? null,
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
              paymentMethod: 'BANK_TRANSFER', // cabin deposit is a transfer to escrow; there is no COD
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

    await this.notifyOrder(order, 'تم استلام طلب الكابينة', undefined, 'RECEIVED');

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

  /** Tell the customer (their portal) and the admin inbox (userId + traderId null). */
  /**
   * `statusKey` names the `cabin.status.<key>` title so the customer's push
   * can be rendered in their language; `customerBodyKey` the custom body
   * (when `customerMessage` is given).
   */
  private async notifyOrder(
    order: any,
    title: string,
    customerMessage?: string,
    statusKey?: string,
    customerBodyKey?: string,
  ) {
    try {
      const message = `${title} — رقم الطلب ${order.orderNumber}`;
      const i18n = statusKey
        ? notificationI18n(
            'cabin.order.title',
            (customerMessage ? customerBodyKey : 'cabin.order.body') as any,
            { title: msg(`cabin.status.${statusKey}`), orderNumber: order.orderNumber },
          )
        : {};
      const [customerNotice] = await Promise.all([
        this.prisma.notification.create({
          data: {
            userId: order.userId,
            type: 'SYSTEM_ALERT',
            title,
            message: customerMessage ?? message,
            link: `/cabin-orders/${order.id}`,
            metadata: {
              cabinOrderId: order.id,
              ...(customerMessage && !customerBodyKey ? {} : i18n),
              // No app: the montra_order_update template ({{1}} order number, {{2}} status text).
              ...whatsappFallback(FALLBACK_TEMPLATES.orderUpdate, [order.orderNumber, title], order.id),
            } as any,
          },
        }),
        this.prisma.notification.create({ data: { type: 'SYSTEM_ALERT', title, message, link: `/dashboard/cabin-orders/${order.id}`, metadata: { cabinOrderId: order.id } } }),
      ]);
      // App push for the customer; the admin row is never pushed. Never throws.
      emitNotificationCreated(customerNotice);
    } catch (error) {
      this.logger.error(`Cabin order notification failed: ${(error as Error).message}`);
    }
  }

  // ───────────────── Manufacturer order management ─────────────────
  //
  // Every manufacturer read returns toManufacturerOrderView, never the raw row:
  // the row carries the platform margin and the other chain members' costs.

  async listManufacturerOrders(manufacturerId: string, status?: OrderStatus) {
    const orders = await this.prisma.cabinOrder.findMany({
      where: { manufacturerId, ...(status ? { status } : {}) },
      include: MANUFACTURER_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    const optionNames = await this.layoutOptionNames(orders);
    return orders.map((o) => this.assignedView(o, optionNames));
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
      include: { cabinOrder: { include: MANUFACTURER_ORDER_INCLUDE } },
    });

    // The offered price is what THEY are paid, not the customer total. Who the
    // customer is stays hidden until they accept.
    const optionNames = await this.layoutOptionNames(offers.map((o) => o.cabinOrder));
    return offers.map((offer) => ({
      offerId: offer.id,
      offeredAt: offer.assignedAt,
      respondBy: offer.timeoutAt,
      yourPrice: toNumber(offer.quotedCost),
      order: toManufacturerOrderView(offer.cabinOrder, {
        yourPrice: offer.quotedCost,
        revealCustomer: false,
        optionNames,
      }),
    }));
  }

  /**
   * One order, as this manufacturer may see it: in full once they have taken it,
   * or — while it is still only offered to them — without the customer's identity.
   */
  async getManufacturerOrder(manufacturerId: string, id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: MANUFACTURER_ORDER_INCLUDE });
    if (!order) throw new NotFoundException('Cabin order not found');
    if (order.manufacturerId === manufacturerId) {
      return { ...this.assignedView(order, await this.layoutOptionNames([order])), offer: null };
    }
    if (!order.manufacturerId) {
      const offer = await this.prisma.cabinOrderAssignment.findFirst({
        where: { cabinOrderId: id, manufacturerId, status: 'PENDING' },
      });
      if (offer) {
        return {
          ...toManufacturerOrderView(order, {
            yourPrice: offer.quotedCost,
            revealCustomer: false,
            optionNames: await this.layoutOptionNames([order]),
          }),
          offer: { offerId: offer.id, offeredAt: offer.assignedAt, respondBy: offer.timeoutAt },
        };
      }
    }
    throw new NotFoundException('Cabin order not found');
  }

  private assignedView(order: ManufacturerOrderRow, optionNames?: OptionNames) {
    return toManufacturerOrderView(order, {
      yourPrice: order.manufacturerPrice,
      revealCustomer: true,
      optionNames,
    });
  }

  /**
   * Names for every option id in these orders' frozen layouts, in one query.
   * Retired options still resolve: the factory builds what was ordered.
   */
  private async layoutOptionNames(orders: ManufacturerOrderRow[]): Promise<OptionNames> {
    const ids = layoutOptionIdsOf(orders);
    if (!ids.length) return new Map();
    const options = await this.prisma.cabinOption.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, nameAr: true },
    });
    return new Map(options.map((o) => [o.id, { name: o.name, nameAr: o.nameAr }]));
  }

  /** Manufacturer-driven status transition; accrues commission on DELIVERED. */
  async updateStatus(
    manufacturerId: string,
    id: string,
    next: OrderStatus,
    cancellationReason?: string,
    shipping: { shippingNote?: string; shippingEta?: string } = {},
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
    const shipNote = next === 'SHIPPED' ? shipping.shippingNote?.trim() || null : null;
    const shipEta = next === 'SHIPPED' ? cabinEta(shipping.shippingEta) : null;
    if (next === 'SHIPPED') {
      data.shippedAt = new Date();
      if (shipNote) data.shippingNote = shipNote;
      if (shipEta) data.shippingEta = shipEta;
    }
    if (next === 'CANCELLED') {
      data.cancellationReason = cancellationReason ?? 'Cancelled by manufacturer';
      data.cancelledFromStatus = order.status;
      // A factory walking away from a job it accepted is never the customer's
      // fault: the deposit always goes back to the customer, and the cancelling
      // factory can never be paid it. Only an admin can decide on a forfeit.
      data.cancelledBy = 'MANUFACTURER';
      data.cancellationOutcome = 'REFUND';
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

    // Re-check under the order row lock (the one deposit confirm/waive and
    // admin cancel take): the status and deposit state read above may be
    // stale, and a cancel must see whether the deposit was confirmed meanwhile.
    let walletRefund: RefundOutcome | null = null;
    const { updated, hadConfirmedDeposit } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${id} FOR UPDATE`;
      const fresh = await tx.cabinOrder.findUnique({
        where: { id },
        select: { status: true, depositStatus: true, manufacturerId: true },
      });
      if (!fresh || fresh.manufacturerId !== manufacturerId) {
        throw new NotFoundException('Cabin order not found');
      }
      if (fresh.status !== order.status || !(VALID_STATUS_TRANSITIONS[fresh.status] ?? []).includes(next)) {
        throw new ConflictException(`The order changed meanwhile (now ${fresh.status}) — reload it`);
      }
      if (
        next === 'CONFIRMED' &&
        (fresh.depositStatus === 'PENDING' || fresh.depositStatus === 'RECEIPT_SUBMITTED')
      ) {
        throw new BadRequestException(
          `Cannot confirm cabin order before the deposit (${toNumber(order.depositAmount)} ${order.currency}) is confirmed by the platform.`,
        );
      }
      const row = await tx.cabinOrder.update({
        where: { id },
        data,
        include: MANUFACTURER_ORDER_INCLUDE,
      });
      // The wallet part of an unconfirmed deposit goes straight back (a
      // confirmed one waits for the admin's refund-deposit).
      if (next === 'CANCELLED') walletRefund = await refundCabinWalletPartTx(tx, this.wallet, id);
      return { updated: row, hadConfirmedDeposit: fresh.depositStatus === 'CONFIRMED' };
    });
    await auditRefund(this.wallet, walletRefund, 'SYSTEM');

    if (next === 'DELIVERED') {
      try {
        await this.commissionService.accrueCabinOrderCommission(id);
      } catch (err) {
        // Don't fail the status update if accrual hiccups; it's idempotent and retryable
        this.logger.error(`Commission accrual failed for cabin order ${id}: ${(err as Error).message}`);
      }
    }

    if (next === 'CANCELLED') {
      await this.assignmentService.penaliseReliability(manufacturerId, CANCELLATION_PENALTY);
      const hasDeposit = hadConfirmedDeposit;
      await this.notifyOrder(
        updated,
        'تم إلغاء طلب الكابينة',
        `اعتذر المصنع عن تنفيذ طلب الكابينة ${order.orderNumber} وتم إلغاؤه.` +
          (hasDeposit ? ' سيتم رد العربون المدفوع لك بالكامل.' : ''),
        'CANCELLED',
        hasDeposit ? 'cabin.factoryCancelled.bodyRefund' : 'cabin.factoryCancelled.body',
      );
      if (hasDeposit) {
        await this.prisma.notification
          .create({
            data: {
              type: 'SYSTEM_ALERT',
              title: 'مطلوب رد عربون طلب كابينة',
              message: `المصنع ألغى طلب الكابينة ${order.orderNumber} بعد قبوله. رد العربون (${toNumber(order.depositAmount)} ج) للعميل.`,
              link: `/dashboard/cabin-orders/${order.id}`,
            },
          })
          .catch((error) =>
            this.logger.error(`Cabin refund alert failed: ${(error as Error).message}`),
          );
      }
    } else {
      const statusLabel = { CONFIRMED: 'تم تأكيد طلب الكابينة', PROCESSING: 'بدأ تصنيع الكابينة', SHIPPED: 'تم شحن الكابينة', DELIVERED: 'تم تسليم الكابينة' }[next as string] || 'تم تحديث طلب الكابينة';
      const statusKey = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(next as string) ? (next as string) : 'UPDATED';
      // SHIPPED with a note / expected arrival: the customer reads them in the notice.
      const shippedText =
        next === 'SHIPPED' && (shipNote || shipEta)
          ? `${statusLabel} — رقم الطلب ${updated.orderNumber}.${shipEta ? ` الوصول المتوقع: ${shipEta.toISOString().slice(0, 10)}.` : ''}${shipNote ? ` ملاحظة المصنع: ${shipNote}` : ''}`
          : undefined;
      await this.notifyOrder(updated, statusLabel, shippedText, statusKey);
    }
    return this.assignedView(updated, await this.layoutOptionNames([updated]));
  }

  // ───────────────────── Client order views ─────────────────────

  async listMyOrders(userId: string) {
    const orders = await this.prisma.cabinOrder.findMany({
      where: { userId },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    const hours = orders.some((o) => awaitingTransfer(o)) ? await readCabinHoldHours(this.prisma) : 0;
    return orders.map((order) => ({ ...toCustomerOrder(order), paymentDueAt: paymentDueAt(order, hours) }));
  }

  async getMyOrder(userId: string, id: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Cabin order not found');
    }
    // When the order is cancelled if the deposit never arrives (cabin.depositHoldHours).
    const due = awaitingTransfer(order) ? paymentDueAt(order, await readCabinHoldHours(this.prisma)) : null;
    return { ...toCustomerOrder(order), paymentDueAt: due };
  }

  // ───────────────────────── Admin views ─────────────────────────

  /**
   * Admin list. `attention` narrows to a work queue: DISPUTED = the customer
   * reported a problem while the deposit is still held (escrow stops, an admin
   * settles by hand); ESCALATED = every factory in the chain refused or timed
   * out (needs a manual assignment).
   */
  listAllOrders(filters: { manufacturerId?: string; status?: OrderStatus; attention?: 'DISPUTED' | 'ESCALATED' }) {
    return this.prisma.cabinOrder.findMany({
      where: {
        ...(filters.manufacturerId ? { manufacturerId: filters.manufacturerId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.attention === 'DISPUTED' ? { disputeOpenedAt: { not: null }, depositStatus: 'CONFIRMED' as const } : {}),
        ...(filters.attention === 'ESCALATED'
          ? { assignmentState: 'ESCALATED' as const, status: { notIn: ['CANCELLED', 'DELIVERED'] as OrderStatus[] } }
          : {}),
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
