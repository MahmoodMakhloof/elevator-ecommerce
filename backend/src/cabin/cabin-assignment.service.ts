import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { auditRefund, refundCabinWalletPartTx, RefundOutcome } from '../orders/wallet-refund';
import { emitNotificationCreated } from '../notifications/notification-events';
import { POLICY_KEYS, getNumericSetting } from '../common/platform-settings.util';
import { round2, toDecimal, toNumber } from '../common/money.util';
import type { CabinChainMember } from './cabin-market-pricing.service';
import { cabinCancelError, customerCancelProblem } from './cabin-cancel-policy';
import { FALLBACK_TEMPLATES, whatsappFallback } from '../notifications/whatsapp-fallback';

/**
 * Offers a funded cabin order to manufacturers in the order frozen at placement,
 * and moves on when one refuses or goes quiet.
 *
 * The customer price is never touched here. It was built from the worst cost in
 * the chain precisely so that walking down the chain stays invisible to the
 * customer and safe for the platform's margin.
 *
 * Mirrors SupplierAssignService + its timeout cron, which already implement this
 * pattern for part orders.
 */

/** Reliability points lost for refusing or ignoring an offer. Matches the supplier path. */
const REJECTION_PENALTY = 5;

/**
 * Reliability points lost for cancelling a job after accepting it. Worse than a
 * refusal: the customer's order was stalled and has to start over.
 */
export const CANCELLATION_PENALTY = 10;

/** Cabin orders a factory is still working on — what its capacity ceiling counts. */
const OPEN_ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED'];

export type CabinCancellationOutcome = 'REFUND' | 'FORFEIT';

/** Deposit states that mean the money is in hand and production may be committed. */
const FUNDED_DEPOSIT_STATES = ['CONFIRMED', 'WAIVED', 'NOT_REQUIRED'];

@Injectable()
export class CabinAssignmentService {
  private readonly logger = new Logger(CabinAssignmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    // A cancel gives the deposit's wallet part back in its own transaction
    // (orders/wallet-refund.ts); absent → walletRefundPending + retry cron.
    @Optional() private readonly wallet?: WalletService,
  ) {}

  /**
   * Begin offering a funded order to its chain. Idempotent: calling it again
   * while an offer is live, or after someone accepted, does nothing.
   */
  async startChain(cabinOrderId: string): Promise<void> {
    const order = await this.requireOrder(cabinOrderId);

    // A cancelled order is never offered to a factory, whatever its deposit says.
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('A cancelled cabin order cannot be offered to manufacturers');
    }
    if (order.assignmentState === 'OFFERING' || order.assignmentState === 'ASSIGNED') {
      return;
    }
    if (!FUNDED_DEPOSIT_STATES.includes(order.depositStatus)) {
      throw new BadRequestException(
        'A cabin order is only offered to manufacturers once its deposit is settled',
      );
    }

    await this.offerNext(order, []);
  }

  /** A manufacturer takes the job. */
  async accept(manufacturerId: string, cabinOrderId: string) {
    await this.requireOrder(cabinOrderId);
    const assignment = await this.liveOfferFor(manufacturerId, cabinOrderId);

    let customerNotice: unknown = null;
    const accepted = await this.prisma.$transaction(async (tx) => {
      // Lock the order before the offer — the same order cancel and admin-assign
      // take — so an accept cannot interleave with either of them.
      const order = await this.lockOrder(tx, cabinOrderId);
      if (order.status === 'CANCELLED' || order.assignmentState === 'ASSIGNED') {
        throw new ConflictException('This order is no longer available');
      }
      const locked = await this.lockOffer(tx, assignment.id);
      if (locked?.timeoutAt && new Date(locked.timeoutAt).getTime() < Date.now()) {
        throw new BadRequestException('This offer has expired and moved on to another manufacturer');
      }
      // Eligibility can change between the offer and the answer: the factory may
      // have been blocked, deactivated, or filled up with other work since.
      const blocker = await this.acceptBlocker(tx, manufacturerId);
      if (blocker) throw new ConflictException(blocker);

      await tx.cabinOrderAssignment.update({
        where: { id: assignment.id },
        data: { status: 'ACCEPTED', respondedAt: new Date() },
      });

      // The manufacturer is paid the cost frozen at placement. Re-quoting here
      // would let a price-book edit made after placement move the money.
      const cost = toDecimal(assignment.quotedCost);
      const updated = await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: {
          manufacturerId,
          assignmentState: 'ASSIGNED',
          status: 'CONFIRMED',
          manufacturerPrice: round2(cost),
          platformMarkup: round2(toDecimal(order.total).minus(cost)),
        },
      });

      customerNotice = await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER_STATUS_CHANGED',
          title: 'تم إسناد تصنيع الكابينة',
          message: `طلبك ${order.orderNumber} اتأكد ودخل مرحلة التصنيع.`,
          link: `/cabin-orders/${cabinOrderId}`,
          metadata: { cabinOrderId },
        },
      });

      return updated;
    });
    // Announced only once committed (app push); never throws.
    emitNotificationCreated(customerNotice);
    return accepted;
  }

  /** A manufacturer declines. The next chain member is offered the job. */
  async reject(manufacturerId: string, cabinOrderId: string, reason: string) {
    const order = await this.requireOrder(cabinOrderId);
    const assignment = await this.liveOfferFor(manufacturerId, cabinOrderId);

    await this.prisma.$transaction(async (tx) => {
      await this.lockOffer(tx, assignment.id);
      await tx.cabinOrderAssignment.update({
        where: { id: assignment.id },
        data: { status: 'REJECTED', respondedAt: new Date(), rejectionReason: reason },
      });
    });

    await this.penaliseReliability(manufacturerId);
    await this.advance(cabinOrderId);
  }

  /**
   * Cron entry point. Any offer past its deadline is a refusal — a manufacturer
   * who never answers must not be able to stall a funded order indefinitely.
   */
  async handleTimeouts(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.cabinOrderAssignment.findMany({
      where: { status: 'PENDING', timeoutAt: { lt: now } },
      orderBy: { assignedAt: 'asc' },
      take: 50, // safety limit per run, as the supplier cron does
    });

    let handled = 0;
    for (const assignment of expired) {
      try {
        const stillExpired = await this.prisma.$transaction(async (tx) => {
          const locked = await this.lockOffer(tx, assignment.id, { throwOnResolved: false });
          if (!locked) return false;

          await tx.cabinOrderAssignment.update({
            where: { id: assignment.id },
            data: { status: 'TIMEOUT', respondedAt: new Date() },
          });
          return true;
        });

        if (!stillExpired) continue;

        await this.penaliseReliability(assignment.manufacturerId);
        await this.advance(assignment.cabinOrderId);
        handled++;
      } catch (error) {
        // One stuck order must not stop the rest of the run.
        this.logger.error(
          `Failed to time out cabin assignment ${assignment.id}: ${(error as Error).message}`,
        );
      }
    }
    return handled;
  }

  /**
   * Admin rescue for an escalated order. The caller is shown the resulting margin
   * beforehand, so assigning at a loss is a deliberate act rather than an accident.
   */
  async adminAssign(cabinOrderId: string, manufacturerId: string, quotedCost: number) {
    const pre = await this.requireOrder(cabinOrderId);
    this.assertAssignable(pre);

    const assigned = await this.prisma.$transaction(async (tx) => {
      // Re-check under the row lock: a factory may have accepted, or the order
      // been cancelled, between the read above and here.
      const order = await this.lockOrder(tx, cabinOrderId);
      this.assertAssignable(order);

      await tx.cabinOrderAssignment.updateMany({
        where: { cabinOrderId, status: 'PENDING' },
        data: { status: 'SKIPPED', respondedAt: new Date() },
      });
      // The rescue target has usually already been offered the job and refused,
      // and a manufacturer may hold only one assignment row per order — so this
      // updates their existing row rather than adding a second one.
      const attemptOrder = await tx.cabinOrderAssignment.count({ where: { cabinOrderId } });
      await tx.cabinOrderAssignment.upsert({
        where: { cabinOrderId_manufacturerId: { cabinOrderId, manufacturerId } },
        create: {
          cabinOrderId,
          manufacturerId,
          quotedCost: round2(toDecimal(quotedCost)),
          score: 0,
          attemptOrder: attemptOrder + 1,
          status: 'ACCEPTED',
          respondedAt: new Date(),
        },
        update: {
          quotedCost: round2(toDecimal(quotedCost)),
          status: 'ACCEPTED',
          respondedAt: new Date(),
          rejectionReason: null,
        },
      });

      return tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: {
          manufacturerId,
          assignmentState: 'ASSIGNED',
          status: 'CONFIRMED',
          manufacturerPrice: round2(toDecimal(quotedCost)),
          platformMarkup: round2(toDecimal(order.total).minus(toDecimal(quotedCost))),
        },
      });
    });

    // The factory was never offered this job through the chain (or refused it
    // earlier): without a notice it only learns about it by opening the portal.
    try {
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: {
            traderId: manufacturerId,
            type: 'ORDER_STATUS_CHANGED',
            title: 'تم إسناد طلب كابينة إليك',
            message: `أسندت الإدارة إليك طلب الكابينة ${pre.orderNumber}. ابدأ التصنيع حسب المواصفات.`,
            link: `/dashboard/cabin-orders/${cabinOrderId}`,
            metadata: { cabinOrderId },
          },
        }),
      );
    } catch (error) {
      this.logger.error(`Cabin admin-assign notification failed: ${(error as Error).message}`);
    }
    return assigned;
  }

  /**
   * Cancel a funded order that no factory has taken yet.
   *
   * Deferring assignment left these orders with nobody able to cancel them: the
   * customer's money is held, but a cancellation normally comes from the assigned
   * manufacturer and there is none. Without this the deposit could never be
   * refunded.
   */
  async cancelUnassigned(cabinOrderId: string, reason: string) {
    return this.adminCancel(cabinOrderId, reason);
  }

  /**
   * Admin cancellation, before or after a factory has taken the job.
   *
   * Before assignment nothing was built, so the deposit is always refunded. After
   * assignment the admin must decide: REFUND the customer, or — only when the
   * customer is at fault — FORFEIT the deposit to the factory as compensation for
   * work started. The money itself moves later, when the admin records the bank
   * transfer through refund-deposit / forfeit-deposit, which enforce this choice.
   */
  async adminCancel(cabinOrderId: string, reason: string, outcome?: CabinCancellationOutcome) {
    const pre = await this.requireOrder(cabinOrderId);
    this.assertAdminCancellable(pre, outcome);

    let walletRefund: RefundOutcome | null = null;
    const cancelled = await this.prisma.$transaction(async (tx) => {
      // Re-check under the row lock so a concurrent accept cannot slip between
      // the check and the cancel (and leave an unassigned-style cancel on a taken job).
      const order = await this.lockOrder(tx, cabinOrderId);
      const assigned = this.assertAdminCancellable(order, outcome);

      // Withdraw any live offer first, so a manufacturer cannot accept a job that
      // no longer exists.
      await tx.cabinOrderAssignment.updateMany({
        where: { cabinOrderId, status: 'PENDING' },
        data: { status: 'SKIPPED', respondedAt: new Date(), rejectionReason: 'Order cancelled' },
      });

      const row = await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: {
          status: 'CANCELLED',
          // An order no factory took was never in production, whatever its status.
          cancelledFromStatus: assigned ? order.status : 'PENDING',
          cancelledBy: 'ADMIN',
          cancellationOutcome: assigned ? outcome : 'REFUND',
          cancellationReason: reason,
        },
      });
      // An unconfirmed deposit's wallet part goes back in this transaction: a
      // failed credit rolls the cancel back, nothing is stranded.
      walletRefund = await refundCabinWalletPartTx(tx, this.wallet, cabinOrderId);
      return row;
    });
    await auditRefund(this.wallet, walletRefund, 'SYSTEM');

    await this.notifyCancellation(cancelled, reason);
    return cancelled;
  }

  /**
   * The customer cancels their own cabin order — allowed until a factory
   * accepts it (cabin-cancel-policy.ts). The wallet part of an unconfirmed
   * deposit goes back in the same transaction, exactly once (keyed ledger
   * credit); a confirmed transfer deposit is flagged for finance
   * (financeRefundDueAt) and refunded through refund-deposit.
   * `by` SYSTEM: the unpaid-deposit expiry (cabin-payment-expiry.service.ts).
   */
  async cancelBeforeAcceptance(
    cabinOrderId: string,
    opts: { userId?: string; by: 'CUSTOMER' | 'SYSTEM'; reason?: string | null; expectDepositStatus?: string },
  ) {
    let walletRefund: RefundOutcome | null = null;
    let financeRefund = false;
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const order = await this.lockOrder(tx, cabinOrderId);
      if (opts.userId && order.userId !== opts.userId) throw new NotFoundException('Cabin order not found');
      const problem = customerCancelProblem(order);
      if (problem) throw cabinCancelError(problem);
      if (opts.expectDepositStatus && order.depositStatus !== opts.expectDepositStatus) {
        throw new ConflictException('The order changed meanwhile');
      }
      financeRefund = order.depositStatus === 'CONFIRMED' && toNumber(order.depositAmount) - toNumber(order.walletPaidAmount ?? 0) > 0;
      await tx.cabinOrderAssignment.updateMany({
        where: { cabinOrderId, status: 'PENDING' },
        data: { status: 'SKIPPED', respondedAt: new Date(), rejectionReason: 'Order cancelled' },
      });
      const row = await tx.cabinOrder.update({
        where: { id: cabinOrderId },
        data: {
          status: 'CANCELLED',
          cancelledFromStatus: 'PENDING',
          cancelledBy: opts.by,
          cancellationOutcome: 'REFUND',
          cancellationReason: opts.reason?.trim() || (opts.by === 'SYSTEM' ? 'Deposit not received in time' : 'Cancelled by the customer'),
          ...(order.depositStatus === 'CONFIRMED' ? { financeRefundDueAt: new Date() } : {}),
        },
      });
      walletRefund = await refundCabinWalletPartTx(tx, this.wallet, cabinOrderId);
      return row;
    });
    await auditRefund(this.wallet, walletRefund, opts.by === 'CUSTOMER' ? opts.userId ?? 'SYSTEM' : 'SYSTEM');
    if (financeRefund || cancelled.depositStatus === 'CONFIRMED') {
      try {
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              type: 'SYSTEM_ALERT',
              title: 'مطلوب رد عربون طلب كابينة',
              message: `ألغى العميل طلب الكابينة ${cancelled.orderNumber} قبل قبول أي مصنع. ردّ العربون المحوَّل (${toNumber(cancelled.depositAmount)} ${cancelled.currency}) من صفحة الطلب.`,
              link: `/dashboard/cabin-orders/${cancelled.id}`,
              metadata: { cabinOrderId: cancelled.id, kind: 'CABIN_REFUND_DUE' },
            },
          }),
        );
      } catch (error) {
        this.logger.error(`Cabin refund alert failed: ${(error as Error).message}`);
      }
    }
    return cancelled;
  }

  /** Returns whether a factory holds the order; throws when it cannot be cancelled this way. */
  private assertAdminCancellable(order: any, outcome?: CabinCancellationOutcome): boolean {
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') {
      throw new BadRequestException(`Cannot cancel an order that is ${order.status}`);
    }
    const assigned = !!order.manufacturerId || order.assignmentState === 'ASSIGNED';
    if (assigned && !outcome) {
      throw new BadRequestException(
        'A factory has already taken this order — choose whether the deposit is refunded to the customer (REFUND) or forfeited to the factory (FORFEIT)',
      );
    }
    if (!assigned && outcome === 'FORFEIT') {
      throw new BadRequestException(
        'No factory has taken this order, so there is nobody to forfeit the deposit to',
      );
    }
    return assigned;
  }

  private assertAssignable(order: any) {
    if (order.assignmentState === 'ASSIGNED' || order.manufacturerId) {
      throw new BadRequestException('This order already has a manufacturer');
    }
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED') {
      throw new BadRequestException(`Cannot assign an order that is ${order.status}`);
    }
  }

  private async notifyCancellation(order: any, reason: string) {
    try {
      const refund = order.cancellationOutcome !== 'FORFEIT';
      emitNotificationCreated(await this.prisma.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER_STATUS_CHANGED',
          title: 'تم إلغاء طلب الكابينة',
          message:
            `تم إلغاء طلب الكابينة ${order.orderNumber}. السبب: ${reason}.` +
            (refund ? ' سيتم رد العربون المدفوع بالكامل.' : ''),
          link: `/cabin-orders/${order.id}`,
          metadata: {
            cabinOrderId: order.id,
            ...whatsappFallback(FALLBACK_TEMPLATES.orderUpdate, [order.orderNumber, 'تم إلغاء طلب الكابينة'], order.id),
          } as any,
        },
      }));
      if (order.manufacturerId) {
        emitNotificationCreated(await this.prisma.notification.create({
          data: {
            traderId: order.manufacturerId,
            type: 'ORDER_STATUS_CHANGED',
            title: 'تم إلغاء طلب كابينة من الإدارة',
            message: `تم إلغاء طلب الكابينة ${order.orderNumber} من الإدارة. أوقف أي تصنيع لهذا الطلب.`,
            link: `/dashboard/cabin-orders/${order.id}`,
            metadata: { cabinOrderId: order.id },
          },
        }));
      }
    } catch (error) {
      this.logger.error(`Cabin cancellation notification failed: ${(error as Error).message}`);
    }
  }

  // ───────────────────────── chain walking ─────────────────────────

  /** Move to the next untried chain member, or escalate when there is none left. */
  private async advance(cabinOrderId: string): Promise<void> {
    const order = await this.requireOrder(cabinOrderId);
    if (order.assignmentState === 'ASSIGNED') return;

    const history = await this.prisma.cabinOrderAssignment.findMany({
      where: { cabinOrderId },
      orderBy: { attemptOrder: 'asc' },
    });
    await this.offerNext(order, history);
  }

  /**
   * Offer the order to the first chain member who has not been tried yet and is
   * still eligible. Members who have dropped out get a SKIPPED row so the audit
   * trail explains the gap instead of silently omitting them.
   */
  private async offerNext(order: any, history: { manufacturerId: string }[]): Promise<void> {
    const chain = this.chainOf(order);
    const tried = new Set(history.map((h) => h.manufacturerId));
    const remaining = chain.filter((c) => !tried.has(c.manufacturerId));

    if (!remaining.length) {
      await this.escalate(order);
      return;
    }

    const eligibility = await this.eligibilityOf(remaining.map((c) => c.manufacturerId));
    let attemptOrder = history.length;

    for (const member of remaining) {
      attemptOrder++;
      if (!eligibility.get(member.manufacturerId)) {
        await this.prisma.cabinOrderAssignment.create({
          data: {
            cabinOrderId: order.id,
            manufacturerId: member.manufacturerId,
            quotedCost: round2(toDecimal(member.cost)),
            score: member.score,
            attemptOrder,
            status: 'SKIPPED',
            respondedAt: new Date(),
            rejectionReason: 'No longer eligible when their turn came',
          },
        });
        continue;
      }

      const timeoutHours = await getNumericSetting(
        this.prisma,
        POLICY_KEYS.CABIN_ASSIGN_TIMEOUT_HOURS,
      );
      const timeoutAt = new Date(Date.now() + timeoutHours * 3_600_000);

      await this.prisma.cabinOrderAssignment.create({
        data: {
          cabinOrderId: order.id,
          manufacturerId: member.manufacturerId,
          quotedCost: round2(toDecimal(member.cost)),
          score: member.score,
          attemptOrder,
          status: 'PENDING',
          timeoutAt,
        },
      });
      await this.prisma.cabinOrder.update({
        where: { id: order.id },
        data: { assignmentState: 'OFFERING' },
      });
      emitNotificationCreated(await this.prisma.notification.create({
        data: {
          traderId: member.manufacturerId,
          type: 'ORDER_STATUS_CHANGED',
          title: 'طلب تصنيع كابينة جديد',
          message: `لديك طلب ${order.orderNumber} ينتظر موافقتك. إن لم ترد خلال ${timeoutHours} ساعة فسيُحوَّل إلى مصنع آخر.`,
          link: `/dashboard/cabin-orders/${order.id}`,
          // `offer` tells the app push this is an expiring offer, not an assigned order.
          metadata: { cabinOrderId: order.id, orderNumber: order.orderNumber, timeoutAt, offer: true },
        },
      }));
      return;
    }

    // Everyone left in the chain turned out to be ineligible.
    await this.escalate(order);
  }

  private async escalate(order: any): Promise<void> {
    await this.prisma.cabinOrder.update({
      where: { id: order.id },
      data: { assignmentState: 'ESCALATED', escalatedAt: new Date() },
    });
    await this.prisma.notification.create({
      data: {
        type: 'SYSTEM_ALERT',
        title: 'طلب كابينة يحتاج إسنادًا يدويًا',
        message: `رفضت كل المصانع المرشحة الطلب ${order.orderNumber} أو لم ترد عليه، ويحتاج إلى إسناد يدوي.`,
        link: `/dashboard/cabin-orders/${order.id}`,
        metadata: { cabinOrderId: order.id },
      },
    });
    this.logger.warn(`Cabin order ${order.orderNumber} escalated: chain exhausted`);
  }

  // ───────────────────────── helpers ─────────────────────────

  private chainOf(order: any): CabinChainMember[] {
    const chain = order.chainSnapshot;
    return Array.isArray(chain) ? (chain as CabinChainMember[]) : [];
  }

  private async requireOrder(cabinOrderId: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: cabinOrderId } });
    if (!order) throw new NotFoundException('Cabin order not found');
    return order;
  }

  /** The manufacturer's live, unexpired offer for this order. */
  private async liveOfferFor(manufacturerId: string, cabinOrderId: string) {
    const assignment = await this.prisma.cabinOrderAssignment.findFirst({
      where: { cabinOrderId, manufacturerId, status: 'PENDING' },
    });
    if (!assignment) {
      throw new ForbiddenException('You have no open offer for this cabin order');
    }
    if (assignment.timeoutAt && new Date(assignment.timeoutAt).getTime() < Date.now()) {
      throw new BadRequestException('This offer has expired and moved on to another manufacturer');
    }
    return assignment;
  }

  /**
   * Lock the offer row and re-check it is still pending, so a concurrent accept,
   * reject and timeout cannot all resolve the same offer.
   */
  private async lockOffer(tx: any, assignmentId: string, opts?: { throwOnResolved?: boolean }) {
    const rows: { id: string; status: string; timeoutAt: Date | null }[] = await tx.$queryRaw`
      SELECT id, status, timeoutAt FROM cabin_order_assignments WHERE id = ${assignmentId} FOR UPDATE`;
    const locked = rows?.[0];
    const stillPending = !!locked && locked.status === 'PENDING';

    if (!stillPending && opts?.throwOnResolved !== false) {
      throw new BadRequestException('This offer has already been answered');
    }
    return stillPending ? locked : null;
  }

  /** Lock the cabin_orders row and return a fresh read of it. */
  private async lockOrder(tx: any, cabinOrderId: string) {
    await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${cabinOrderId} FOR UPDATE`;
    const order = await tx.cabinOrder.findUnique({ where: { id: cabinOrderId } });
    if (!order) throw new NotFoundException('Cabin order not found');
    return order;
  }

  /** Why this factory cannot take a job right now, or null when it can. */
  private async acceptBlocker(tx: any, manufacturerId: string): Promise<string | null> {
    const row = await tx.traderProfile.findUnique({
      where: { id: manufacturerId },
      select: {
        isActive: true,
        isCabinManufacturer: true,
        creditBlocked: true,
        cabinPricingProfile: { select: { isActive: true, maxOpenOrders: true } },
      },
    });
    if (!row || !row.isActive || !row.isCabinManufacturer) {
      return 'Your factory account is not active, so it cannot take new orders';
    }
    if (row.creditBlocked) {
      return 'Your account is blocked for unpaid platform dues — settle them to take new orders';
    }
    if (!row.cabinPricingProfile?.isActive) {
      return 'Your cabin pricing is switched off, so you cannot take new orders';
    }
    const max = row.cabinPricingProfile.maxOpenOrders;
    if (await this.atCapacity(tx, manufacturerId, max)) {
      return `You already have ${max} open cabin orders, your capacity — finish one or raise your capacity to take more`;
    }
    return null;
  }

  /** A factory at its maxOpenOrders ceiling is not offered, and cannot accept, new work. */
  private async atCapacity(db: any, manufacturerId: string, maxOpenOrders?: number | null) {
    if (!maxOpenOrders || maxOpenOrders <= 0) return false;
    const open = await db.cabinOrder.count({
      where: { manufacturerId, status: { in: OPEN_ORDER_STATUSES } },
    });
    return (open ?? 0) >= maxOpenOrders;
  }

  /** Which of these manufacturers can still take work right now. */
  private async eligibilityOf(manufacturerIds: string[]): Promise<Map<string, boolean>> {
    const rows = await this.prisma.traderProfile.findMany({
      where: { id: { in: manufacturerIds } },
      select: {
        id: true,
        isActive: true,
        isCabinManufacturer: true,
        creditBlocked: true,
        cabinPricingProfile: { select: { isActive: true, maxOpenOrders: true } },
      },
    });

    const result = new Map<string, boolean>(manufacturerIds.map((id) => [id, false]));
    for (const row of rows) {
      const ok =
        row.isActive &&
        row.isCabinManufacturer &&
        !row.creditBlocked &&
        !!row.cabinPricingProfile?.isActive &&
        !(await this.atCapacity(this.prisma, row.id, row.cabinPricingProfile?.maxOpenOrders));
      result.set(row.id, ok);
    }
    return result;
  }

  /** Refusing or ignoring an offer costs reliability, exactly as it does for suppliers. */
  async penaliseReliability(manufacturerId: string, points = REJECTION_PENALTY): Promise<void> {
    try {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: manufacturerId },
        select: { reliabilityScore: true },
      });
      if (!trader) return;

      const before = trader.reliabilityScore ?? 100;
      const after = Math.max(0, Math.min(100, before - points));
      if (after === before) return;

      await this.prisma.traderProfile.update({
        where: { id: manufacturerId },
        data: { reliabilityScore: after, totalRejections: { increment: 1 } },
      });
    } catch (error) {
      // A scoring failure must never block the reassignment itself.
      this.logger.error(
        `Failed to apply reliability penalty to ${manufacturerId}: ${(error as Error).message}`,
      );
    }
  }
}

export { toNumber };
