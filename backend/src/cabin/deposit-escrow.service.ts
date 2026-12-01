import {
  Injectable,
  Logger,
  Optional,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { startOfMonth, endOfMonth } from 'date-fns';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { money, notificationI18n } from '../notifications/notification-i18n';
import { CabinAssignmentService } from './cabin-assignment.service';
import { CommissionService } from '../commissions/commission.service';
import { TraderLedgerService } from '../commissions/trader-ledger.service';
import { lockTraderLedger, latestLedgerBalance, nextLedgerTimestamp } from '../commissions/ledger-lock.util';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { Decimal, gt, round2, toDecimal, toNumber } from '../common/money.util';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { WalletService } from '../wallet/wallet.service';
import { auditRefund, refundCabinWalletPartTx, RefundOutcome } from '../orders/wallet-refund';

/**
 * Deposit escrow for cabin (custom-manufacturing) orders.
 *
 * The platform holds the deposit through manufacturing and settles it to the
 * manufacturer (deposit − dues) after delivery. Every money movement is written
 * to DepositTransaction; platform dues remain the single source of truth in
 * CommissionRecord + CommissionLedgerEntry, so settling a deposit can never
 * double-bill the manufacturer's monthly commission invoice.
 *
 *   PENDING → RECEIPT_SUBMITTED → CONFIRMED → SETTLED
 *                              ↘ (reject) PENDING
 *   CONFIRMED + cancel, outcome REFUND  → REFUNDED  (full refund to customer)
 *   CONFIRMED + cancel, outcome FORFEIT → FORFEITED (full deposit to manufacturer)
 *
 * The outcome is fixed when the order is cancelled (see resolveOutcome): a factory
 * cancelling, or any cancel before a factory took the job, is always REFUND.
 * FORFEIT exists only when an admin cancelled a taken job with the customer at fault.
 *
 * Settlement is admin-only (CabinAdminController is @Roles('ADMIN')). A factory
 * marking its own order DELIVERED unlocks settlement, so the admin confirms with
 * the customer that the cabin really arrived before settling — cabin orders have
 * no customer dispute flow of their own.
 *   PENDING | RECEIPT_SUBMITTED → WAIVED        (admin, exceptional)
 */
@Injectable()
export class DepositEscrowService {
  private readonly logger = new Logger(DepositEscrowService.name);

  /**
   * What a cancelled order's held deposit is owed to. Orders cancelled before the
   * outcome was recorded were cancelled either before assignment (PENDING) or by
   * the factory itself — the only party that could cancel a taken job then — so
   * both are refunds.
   */
  static resolveOutcome(order: { cancellationOutcome?: string | null }): 'REFUND' | 'FORFEIT' {
    return order.cancellationOutcome === 'FORFEIT' ? 'FORFEIT' : 'REFUND';
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
    private readonly traderLedgerService: TraderLedgerService,
    private readonly assignmentService: CabinAssignmentService,
    private readonly assets: UploadedAssetService,
    // Wallet ledger: the deposit's wallet part goes back inside the refund /
    // waive transaction (orders/wallet-refund.ts). Absent (unit specs) → the
    // order is marked walletRefundPending and the retry cron finishes it.
    @Optional() private readonly wallet?: WalletService,
  ) {}

  // ─────────────────────────── Client: submit receipt ───────────────────────────

  /** Customer uploads a transfer receipt + reference; PENDING → RECEIPT_SUBMITTED. */
  async submitReceipt(userId: string, orderId: string, receiptUrl: string, reference: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Cabin order not found');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('This cabin order is cancelled');
    }
    if (order.depositStatus !== 'PENDING' && order.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException(
        `Cannot submit a deposit receipt while the deposit is ${order.depositStatus}`,
      );
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, receiptUrl);

    // Conditional write: a cancel or confirm landing between the read above and
    // this update must not be overwritten with RECEIPT_SUBMITTED.
    const { count } = await this.prisma.cabinOrder.updateMany({
      where: {
        id: orderId,
        userId,
        status: { not: 'CANCELLED' },
        depositStatus: { in: ['PENDING', 'RECEIPT_SUBMITTED'] },
      },
      data: {
        depositStatus: 'RECEIPT_SUBMITTED',
        depositReceiptUrl: url,
        depositReference: reference,
        depositReceiptAt: new Date(),
      },
    });
    if (count === 0) {
      throw new BadRequestException('This cabin order no longer accepts a deposit receipt');
    }
    await this.assets.markAttached(asset.id);
    const updated = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });

    await this.notify(
      order.userId,
      'تم استلام إيصال العربون',
      `استلمنا إيصال تحويل عربون طلب الكابينة ${order.orderNumber}. جاري التحقق من وصول المبلغ لحساب المنصة.`,
      `/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.receiptReceived.title', 'cabin.receiptReceived.body', { orderNumber: order.orderNumber }),
    );
    this.logger.log(`Deposit receipt submitted for cabin order ${order.orderNumber}`);
    return updated;
  }

  // ─────────────────────────── Admin: verify / reject ───────────────────────────

  /** Admin verifies funds arrived in the platform account; → CONFIRMED + RECEIVED tx. */
  async confirmDeposit(orderId: string, adminUserId: string) {
    const order = await this.requireOrder(orderId);
    if (order.depositStatus === 'NOT_REQUIRED') {
      throw new BadRequestException('This order does not require a deposit');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cannot confirm the deposit of a cancelled cabin order');
    }
    if (!['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED'].includes(order.depositStatus)) {
      throw new BadRequestException(`Cannot confirm a deposit that is ${order.depositStatus}`);
    }

    const { order: updated, changed } = await this.prisma.$transaction(async (tx) => {
      // Lock the order row and re-read its deposit status so concurrent
      // confirm/waive/reject/cancel calls serialize and cannot produce
      // duplicate RECEIVED transactions.
      const freshOrder = await this.lockDeposit(tx, orderId);
      if (freshOrder.status === 'CANCELLED') {
        throw new ConflictException('Cannot confirm the deposit of a cancelled cabin order');
      }
      if (freshOrder.depositStatus === 'CONFIRMED') {
        // A second confirm (double click, retry) is a no-op: no second
        // RECEIVED movement, no second notification, no second chain start.
        return { order: await tx.cabinOrder.findUnique({ where: { id: orderId } }), changed: false };
      }
      if (freshOrder.depositStatus !== 'PENDING' && freshOrder.depositStatus !== 'RECEIPT_SUBMITTED') {
        // WAIVED included: confirming would claim money was received that no
        // one checked.
        throw new ConflictException(`Cannot confirm a deposit that is ${freshOrder.depositStatus}`);
      }

      const o = await tx.cabinOrder.update({
        where: { id: orderId },
        data: {
          depositStatus: 'CONFIRMED',
          depositConfirmedAt: new Date(),
          depositConfirmedBy: adminUserId,
        },
      });
      await tx.depositTransaction.create({
        data: {
          cabinOrderId: orderId,
          type: 'RECEIVED',
          amount: freshOrder.depositAmount,
          reference: freshOrder.depositReference,
          receiptUrl: freshOrder.depositReceiptUrl,
          performedById: adminUserId,
        },
      });
      return { order: o, changed: true };
    });
    if (!changed) return updated;

    await this.notify(
      order.userId,
      'تم تأكيد استلام العربون',
      `تم تأكيد استلام عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج) لدى المنصة. جاري بدء التصنيع.`,
      `/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.depositConfirmed.title', 'cabin.depositConfirmed.body', { orderNumber: order.orderNumber, amount: money(toNumber(order.depositAmount), 'EGP') }),
    );
    // Only orders assigned under the old manufacturer-first flow have someone to tell.
    // New orders have no manufacturer yet — the chain below is what finds one.
    if (order.manufacturerId) {
      await this.notifyManufacturer(
        order.manufacturerId,
        'العربون محجوز لدى المنصة',
        `عربون طلب الكابينة ${order.orderNumber} محجوز لدى المنصة — يمكنك بدء التصنيع بأمان.`,
        `/dashboard/cabin-orders/${order.id}`,
        order.id,
        notificationI18n('cabin.depositHeld.title', 'cabin.depositHeld.body', { orderNumber: order.orderNumber }),
      );
    }
    this.logger.log(`Deposit confirmed (escrow) for cabin order ${order.orderNumber} by ${adminUserId}`);

    await this.startAssignmentChain(orderId);
    return updated;
  }

  /** Admin rejects a submitted receipt; RECEIPT_SUBMITTED → PENDING (customer re-uploads). */
  async rejectReceipt(orderId: string, adminUserId: string, reason: string) {
    const order = await this.requireOrder(orderId);
    if (order.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException(`No receipt awaiting verification (status ${order.depositStatus})`);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      // Re-check under the same row lock confirm and cancel take: a confirm
      // that committed after the read above must not be turned back into
      // PENDING with its receipt wiped while its RECEIVED movement stands.
      const fresh = await this.lockDeposit(tx, orderId);
      if (fresh.status === 'CANCELLED' || fresh.depositStatus !== 'RECEIPT_SUBMITTED') {
        throw new ConflictException(
          `The deposit changed meanwhile (now ${fresh.depositStatus}) — reload the order`,
        );
      }
      return tx.cabinOrder.update({
        where: { id: orderId },
        data: {
          depositStatus: 'PENDING',
          depositReceiptUrl: null,
          depositReference: null,
          depositReceiptAt: null,
        },
      });
    });
    await this.notify(
      order.userId,
      'لم يتم تأكيد إيصال العربون',
      `لم نتمكن من تأكيد إيصال عربون طلب الكابينة ${order.orderNumber}. السبب: ${reason}. برجاء إعادة رفع الإيصال.`,
      `/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.receiptRejected.title', 'cabin.receiptRejected.body', { orderNumber: order.orderNumber, reason }),
    );
    this.logger.log(`Deposit receipt rejected for cabin order ${order.orderNumber} by ${adminUserId}: ${reason}`);
    return updated;
  }

  /** Admin waives the deposit (exceptional, trusted customer). No money moves. */
  async waiveDeposit(orderId: string, adminUserId: string) {
    const order = await this.requireOrder(orderId);
    if (order.depositStatus !== 'PENDING' && order.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException(`Cannot waive a deposit that is ${order.depositStatus}`);
    }
    let walletRefund: RefundOutcome | null = null;
    const updated = await this.prisma.$transaction(async (tx) => {
      // Same lock as confirm/cancel: a deposit confirmed (money held, RECEIVED
      // recorded) or an order cancelled meanwhile must not become WAIVED.
      const fresh = await this.lockDeposit(tx, orderId);
      if (fresh.status === 'CANCELLED') {
        throw new ConflictException('The order was cancelled meanwhile — reload it');
      }
      if (fresh.depositStatus !== 'PENDING' && fresh.depositStatus !== 'RECEIPT_SUBMITTED') {
        throw new ConflictException(
          `The deposit changed meanwhile (now ${fresh.depositStatus}) — reload the order`,
        );
      }
      await tx.cabinOrder.update({
        where: { id: orderId },
        data: {
          depositStatus: 'WAIVED',
          depositConfirmedAt: new Date(),
          depositConfirmedBy: adminUserId,
        },
      });
      // Nothing is held for a waived deposit: a wallet part already taken goes
      // back to the wallet in this transaction (exactly once, keyed per order).
      walletRefund = await refundCabinWalletPartTx(tx, this.wallet, orderId);
      return tx.cabinOrder.findUnique({ where: { id: orderId } });
    });
    await auditRefund(this.wallet, walletRefund, adminUserId);
    this.logger.log(`Deposit waived for cabin order ${order.orderNumber} by admin ${adminUserId}`);

    // Only after the commit, so a rolled-back waive never offers the job.
    await this.startAssignmentChain(orderId);
    return updated;
  }

  /**
   * The wallet completed the deposit (cabin-commerce.service.ts): tell the
   * customer as an admin confirm would, and offer the job to factories.
   */
  async startChainAfterFunding(orderId: string): Promise<void> {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order) return;
    await this.notify(
      order.userId,
      'تم تأكيد استلام العربون',
      `تم دفع عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج) من محفظتك وهو محجوز لدى المنصة. جاري بدء التصنيع.`,
      `/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.depositConfirmed.title', 'cabin.depositConfirmed.body', { orderNumber: order.orderNumber, amount: money(toNumber(order.depositAmount), 'EGP') }),
    ).catch(() => undefined);
    await this.startAssignmentChain(orderId);
  }

  /** Row-locks the order (the lock every deposit/cancel writer takes) and returns its fresh state. */
  private async lockDeposit(tx: Prisma.TransactionClient, orderId: string) {
    await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
    const fresh = await tx.cabinOrder.findUnique({
      where: { id: orderId },
      select: {
        status: true,
        depositStatus: true,
        depositAmount: true,
        depositReference: true,
        depositReceiptUrl: true,
      },
    });
    if (!fresh) throw new NotFoundException('Cabin order not found');
    return fresh;
  }

  // ─────────────────────────── Admin: settle after delivery ───────────────────────────

  /**
   * Post-delivery settlement: transfer (deposit − dues) to the manufacturer and
   * collect the platform dues from the held deposit. Atomic.
   */
  async settleDeposit(orderId: string, adminUserId: string, reference: string, notes?: string) {
    const order = await this.requireOrder(orderId);
    if (order.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Cannot settle the deposit before delivery (order status ${order.status})`,
      );
    }
    if (order.depositStatus === 'SETTLED') {
      // Idempotent retry with the SAME reference is allowed; a different
      // reference means someone is trying to re-settle the same deposit.
      const existingSettledTx = await this.prisma.depositTransaction.findFirst({
        where: { cabinOrderId: orderId, type: 'SETTLED' },
      });
      if (existingSettledTx?.reference === reference) {
        return order;
      }
      throw new BadRequestException('Deposit already settled for this order');
    }
    if (order.depositStatus !== 'CONFIRMED') {
      throw new BadRequestException(
        `Cannot settle a deposit that is ${order.depositStatus} (must be CONFIRMED)`,
      );
    }

    const record = await this.prisma.commissionRecord.findFirst({ where: { cabinOrderId: orderId } });
    if (!record) {
      throw new BadRequestException(
        'No commission record found for this order — re-trigger commission accrual before settling.',
      );
    }
    if (record.status === 'INVOICED') {
      throw new BadRequestException(
        'Commission for this order is already on an invoice — mark that invoice paid, then settle the deposit.',
      );
    }

    const traderId = order.manufacturerId;

    const { settledOrder: updated, finalPayout: payout, finalDues: dues, finalCollectFromDeposit: collectFromDeposit } = await this.prisma.$transaction(async (tx) => {
      // Lock the order row so concurrent settlements serialize.
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
      const freshOrder = await tx.cabinOrder.findUnique({
        where: { id: orderId },
        select: { depositStatus: true },
      });
      if (freshOrder?.depositStatus === 'SETTLED') {
        // Idempotent: already settled by another concurrent call.
        const settledOrder = await tx.cabinOrder.findUnique({ where: { id: orderId } }) as any;
        return { settledOrder, finalPayout: toDecimal(0), finalDues: toDecimal(0), finalCollectFromDeposit: false };
      }
      if (freshOrder?.depositStatus !== 'CONFIRMED') {
        throw new BadRequestException(
          `Cannot settle a deposit that is ${freshOrder?.depositStatus} (must be CONFIRMED)`,
        );
      }

      // Trader ledger lock before the record lock (same order as every other
      // ledger writer), so the ledger chain below cannot fork.
      if (traderId) {
        await lockTraderLedger(tx, traderId);
      }

      // Re-read and lock the commission record inside the transaction so an
      // invoice created concurrently cannot be missed. The monthly invoice run
      // keys off trader/period (it never takes the cabin-order lock), so the
      // record row itself must be locked to close the write-write window.
      await tx.$queryRaw`SELECT id FROM commission_records WHERE cabinOrderId = ${orderId} FOR UPDATE`;
      const freshRecord = await tx.commissionRecord.findFirst({
        where: { cabinOrderId: orderId },
      });
      if (!freshRecord) {
        throw new BadRequestException(
          'No commission record found for this order — re-trigger commission accrual before settling.',
        );
      }
      if (freshRecord.status === 'INVOICED') {
        throw new BadRequestException(
          'Commission for this order is already on an invoice — mark that invoice paid, then settle the deposit.',
        );
      }
      const freshCollectFromDeposit = freshRecord.status === 'ACCRUED';
      const freshDues = freshCollectFromDeposit ? toDecimal(freshRecord.margin) : toDecimal(0);
      if (freshCollectFromDeposit && gt(freshDues, order.depositAmount)) {
        throw new BadRequestException(
          `Platform dues (${toNumber(freshDues)}) exceed the held deposit (${order.depositAmount}). ` +
            'Settle this order through the commission invoice instead.',
        );
      }
      const freshPayout = round2(toDecimal(order.depositAmount).minus(freshDues));

      if (freshCollectFromDeposit) {
        await tx.commissionRecord.update({
          where: { id: freshRecord.id },
          data: {
            status: 'PAID',
            paidAt: new Date(),
            notes: 'Collected from deposit escrow',
          },
        });
      }

      // Orders delivered since the payable was introduced have the deposit on
      // the ledger as owed to the factory (DEPOSIT_PAYABLE), netted against the
      // dues. Older orders only have ACCRUED +dues.
      const payableBooked = await tx.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: freshRecord.id, entryType: 'DEPOSIT_PAYABLE' },
      });

      if (payableBooked || freshCollectFromDeposit) {
        const balanceBefore = await latestLedgerBalance(tx, traderId);
        const entryAt = await nextLedgerTimestamp(tx, traderId);

        if (payableBooked) {
          // Paying the factory clears what the ledger says it is owed. Written
          // even when the record was already settled some other way, otherwise
          // the booked payable would leave the balance negative for good.
          const balanceAfter = round2(balanceBefore.plus(freshPayout));
          await tx.traderProfile.update({
            where: { id: traderId },
            data: { commissionBalance: { increment: toNumber(freshPayout) } },
          });
          await tx.commissionLedgerEntry.create({
            data: {
              traderId,
              entryType: 'PAYOUT',
              amount: freshPayout,
              balanceBefore,
              balanceAfter,
              commissionRecordId: freshRecord.id,
              description: `Deposit paid out to the factory for CabinOrder ${order.orderNumber} (ref ${reference})`,
              metadata: { kind: 'CABIN_DEPOSIT_SETTLEMENT', reference, cabinOrderId: orderId },
              createdAt: entryAt,
            },
          });
        } else {
          // Legacy path: collect the dues out of the deposit, mirroring
          // CommissionInvoiceService.markInvoicePaid.
          const balanceAfter = round2(balanceBefore.minus(freshDues));
          await tx.traderProfile.update({
            where: { id: traderId },
            // Never an absolute write: that could erase a concurrent accrual.
            data: { commissionBalance: { decrement: toNumber(freshDues) } },
          });
          await tx.commissionLedgerEntry.create({
            data: {
              traderId,
              entryType: 'PAID',
              amount: freshDues.neg(),
              balanceBefore,
              balanceAfter,
              commissionRecordId: freshRecord.id,
              description: `Dues collected from deposit escrow for CabinOrder ${order.orderNumber}`,
              createdAt: entryAt,
            },
          });
        }
      }

      await tx.depositTransaction.create({
        data: {
          cabinOrderId: orderId,
          type: 'SETTLED',
          amount: freshPayout,
          duesCollected: freshDues,
          reference,
          performedById: adminUserId,
          notes,
        },
      });

      const settledOrder = await tx.cabinOrder.update({
        where: { id: orderId },
        // PAID is recorded here, not at DELIVERED: this is the moment an admin
        // has actually reconciled the held deposit against the dues, rather
        // than the factory asserting the customer paid them in cash.
        data: {
          depositStatus: 'SETTLED',
          depositSettledAt: new Date(),
          paymentStatus: 'PAID',
        },
      });
      return { settledOrder, finalPayout: freshPayout, finalDues: freshDues, finalCollectFromDeposit: freshCollectFromDeposit };
    });

    if (collectFromDeposit) {
      // Non-fatal post-commit hooks, matching markInvoicePaid.
      await this.commissionService.checkCreditLimit(traderId);
      try {
        const now = new Date();
        await this.traderLedgerService.updateLedgerForPeriod(traderId, startOfMonth(now), endOfMonth(now));
      } catch (err) {
        this.logger.error(`Ledger period update failed after settlement: ${(err as Error).message}`);
      }
    }

    await this.notifyManufacturer(
      traderId,
      'تمت تسوية العربون',
      // The platform's cut is deliberately not shown to the factory.
      `تمت تسوية عربون طلب الكابينة ${order.orderNumber}: تم تحويل ${toNumber(payout)} ج إليك.`,
      `/dashboard/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.depositSettled.title', 'cabin.depositSettled.body', { orderNumber: order.orderNumber, amount: money(toNumber(payout), 'EGP') }),
    );
    this.logger.log(
      `Deposit settled for cabin order ${order.orderNumber}: payout ${toNumber(payout)}, dues ${toNumber(dues)} (by ${adminUserId})`,
    );
    return updated;
  }

  // ─────────────── Customer-confirmed delivery: automatic release ───────────────

  /**
   * Releases a delivered order's escrow once the customer confirmed receipt
   * and the dispute window passed (cabin-commerce.service.ts runs it). Unlike
   * settleDeposit nothing is transferred here: the dues are taken from the
   * deposit and the rest stays on the factory's ledger as owed by the platform
   * (DEPOSIT_PAYABLE), so it shows in supplier payables and finance pays it
   * through recordSupplierPayout with a real transfer reference.
   *
   * Skips (returns null) when the order is not eligible any more — disputed,
   * already settled, commission on an invoice, or dues above the deposit;
   * those stay on the admin path (settleDeposit).
   */
  async releaseToPayables(orderId: string, actorId = 'SYSTEM'): Promise<{ payout: number; dues: number } | null> {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.cabinOrder.findUnique({ where: { id: orderId } });
      if (
        !order ||
        order.status !== 'DELIVERED' ||
        order.depositStatus !== 'CONFIRMED' ||
        !order.customerConfirmedAt ||
        order.disputeOpenedAt ||
        !order.manufacturerId
      ) {
        return null;
      }
      const traderId = order.manufacturerId;
      await lockTraderLedger(tx, traderId);
      await tx.$queryRaw`SELECT id FROM commission_records WHERE cabinOrderId = ${orderId} FOR UPDATE`;
      const record = await tx.commissionRecord.findFirst({ where: { cabinOrderId: orderId } });
      if (!record || record.status === 'INVOICED') return null;
      const collect = record.status === 'ACCRUED';
      const dues = collect ? toDecimal(record.margin).minus(record.reversedAmount ?? 0) : toDecimal(0);
      if (gt(dues, order.depositAmount)) return null;
      const payout = round2(toDecimal(order.depositAmount).minus(dues));

      if (collect) {
        await tx.commissionRecord.update({
          where: { id: record.id },
          data: { status: 'PAID', paidAt: new Date(), notes: 'Collected from deposit escrow (customer-confirmed delivery)' },
        });
      }
      const payableBooked = await tx.commissionLedgerEntry.findFirst({
        where: { commissionRecordId: record.id, entryType: 'DEPOSIT_PAYABLE' },
      });
      if (!payableBooked) {
        // Legacy accrual (dues only on the ledger): book the deposit as owed to
        // the factory so the net is «platform owes payout».
        const balanceBefore = await latestLedgerBalance(tx, traderId);
        const amount = toDecimal(order.depositAmount);
        await tx.traderProfile.update({ where: { id: traderId }, data: { commissionBalance: { decrement: toNumber(amount) } } });
        await tx.commissionLedgerEntry.create({
          data: {
            traderId,
            entryType: 'DEPOSIT_PAYABLE',
            amount: amount.neg(),
            balanceBefore,
            balanceAfter: round2(balanceBefore.minus(amount)),
            commissionRecordId: record.id,
            description: `Deposit for CabinOrder ${order.orderNumber} released to the factory — owed by the platform`,
            metadata: { source: 'CABIN_ESCROW_RELEASE', cabinOrderId: orderId },
            createdAt: await nextLedgerTimestamp(tx, traderId),
          },
        });
      }
      await tx.depositTransaction.create({
        data: {
          cabinOrderId: orderId,
          type: 'SETTLED',
          amount: payout,
          duesCollected: dues,
          reference: `AUTO-${order.orderNumber}`.slice(0, 120),
          performedById: actorId,
          notes: 'Released after the customer confirmed delivery and the dispute window passed; payout queued in supplier payables.',
        },
      });
      await tx.cabinOrder.update({
        where: { id: orderId },
        data: { depositStatus: 'SETTLED', depositSettledAt: new Date(), paymentStatus: 'PAID' },
      });
      return { order, traderId, payout, dues };
    });
    if (!result) return null;
    await this.commissionService.checkCreditLimit(result.traderId).catch(() => undefined);
    try {
      const now = new Date();
      await this.traderLedgerService.updateLedgerForPeriod(result.traderId, startOfMonth(now), endOfMonth(now));
    } catch (err) {
      this.logger.error(`Ledger period update failed after escrow release: ${(err as Error).message}`);
    }
    await this.notifyManufacturer(
      result.traderId,
      'تم تحرير العربون',
      `أكد العميل استلام كابينة الطلب ${result.order.orderNumber}، وتم تحرير ${toNumber(result.payout)} ج لصالحك. سيتم تحويلها ضمن مستحقاتك.`,
      `/dashboard/cabin-orders/${orderId}`,
      orderId,
      notificationI18n('cabin.depositReleased.title', 'cabin.depositReleased.body', { orderNumber: result.order.orderNumber, amount: money(toNumber(result.payout), 'EGP') }),
    );
    this.logger.log(`Escrow released to payables for cabin order ${result.order.orderNumber}: payout ${toNumber(result.payout)}`);
    return { payout: toNumber(result.payout), dues: toNumber(result.dues) };
  }

  // ─────────────────────────── Admin: refund / forfeit ───────────────────────────

  /** Full refund to the customer — any cancellation not decided as FORFEIT. */
  async refundDeposit(orderId: string, adminUserId: string, reference: string) {
    const order = await this.requireCancelledWithEscrow(orderId, 'REFUNDED');
    if (order.depositStatus === 'REFUNDED') {
      return order; // idempotent — already refunded, no duplicate transactions
    }
    if (DepositEscrowService.resolveOutcome(order) !== 'REFUND') {
      throw new BadRequestException(
        'This order was cancelled with the customer at fault — the deposit is forfeited to the factory, not refundable.',
      );
    }
    const updated = await this.recordTerminalMovement(order, 'REFUNDED', adminUserId, reference);
    await this.notify(
      order.userId,
      'تم استرداد العربون',
      `تم استرداد عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج) بالكامل.`,
      `/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.depositRefunded.title', 'cabin.depositRefunded.body', { orderNumber: order.orderNumber, amount: money(toNumber(order.depositAmount), 'EGP') }),
    );
    this.logger.log(`Deposit refunded for cabin order ${order.orderNumber} by ${adminUserId}`);
    return updated;
  }

  /** Full deposit to the manufacturer — only for an admin cancel with outcome FORFEIT. */
  async forfeitDeposit(orderId: string, adminUserId: string, reference: string) {
    const order = await this.requireCancelledWithEscrow(orderId, 'FORFEITED');
    if (order.depositStatus === 'FORFEITED') {
      return order; // idempotent — already forfeited, no duplicate transactions
    }
    if (DepositEscrowService.resolveOutcome(order) !== 'FORFEIT' || !order.manufacturerId) {
      throw new BadRequestException(
        'The deposit on this order is owed back to the customer — refund it. Only an admin ' +
          'cancelling a taken order with the customer at fault can forfeit it to the factory.',
      );
    }
    const updated = await this.recordTerminalMovement(order, 'FORFEITED', adminUserId, reference);
    await this.notifyManufacturer(
      order.manufacturerId!,
      'تعويض إلغاء طلب كابينة',
      `تم تحويل عربون طلب الكابينة الملغى ${order.orderNumber} (${order.depositAmount} ج) إليك كتعويض عن بدء التصنيع.`,
      `/dashboard/cabin-orders/${order.id}`,
      order.id,
      notificationI18n('cabin.depositForfeited.title', 'cabin.depositForfeited.body', { orderNumber: order.orderNumber, amount: money(toNumber(order.depositAmount), 'EGP') }),
    );
    this.logger.log(`Deposit forfeited to manufacturer for cabin order ${order.orderNumber} by ${adminUserId}`);
    return updated;
  }

  // ─────────────────────────── Queries ───────────────────────────

  async listDeposits(filter: { depositStatus?: string } = {}) {
    const rows = await this.prisma.cabinOrder.findMany({
      where: { ...(filter.depositStatus ? { depositStatus: filter.depositStatus as any } : {}) },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        manufacturer: { select: { id: true, companyName: true } },
        depositTransactions: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    // Finance verifies (and refunds by bank) only the transfer part.
    return rows.map((o) => ({
      ...o,
      walletPaid: toNumber(round2(toDecimal(o.walletPaidAmount ?? 0))),
      transferDue: Math.max(0, toNumber(round2(toDecimal(o.depositAmount).minus(toDecimal(o.walletPaidAmount ?? 0))))),
    }));
  }

  /** Platform bank/InstaPay details for the customer pay-deposit screen. */
  getPaymentDetails() {
    return getPlatformBankDetails(this.prisma);
  }

  // ─────────────────────────── helpers ───────────────────────────

  private async requireOrder(orderId: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Cabin order not found');
    return order;
  }

  private async requireCancelledWithEscrow(
    orderId: string,
    allowedTerminalStatus?: 'REFUNDED' | 'FORFEITED',
  ) {
    const order = await this.requireOrder(orderId);
    if (allowedTerminalStatus && order.depositStatus === allowedTerminalStatus) {
      return order; // idempotent retry path
    }
    if (order.depositStatus !== 'CONFIRMED') {
      throw new BadRequestException(
        `No confirmed funds in escrow to release (deposit is ${order.depositStatus}).`,
      );
    }
    if (order.status !== 'CANCELLED') {
      throw new BadRequestException('Order is not cancelled — cannot refund or forfeit the deposit.');
    }
    return order;
  }

  private async recordTerminalMovement(
    order: { id: string; depositAmount: Decimal; cabinOrderId?: string },
    type: 'REFUNDED' | 'FORFEITED',
    adminUserId: string,
    reference: string,
  ) {
    let walletRefund: RefundOutcome | null = null;
    const result = await this.prisma.$transaction(async (tx) => {
      // Lock the order row so two concurrent refund/forfeit calls serialize.
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${order.id} FOR UPDATE`;
      const freshOrder = await tx.cabinOrder.findUnique({
        where: { id: order.id },
        select: { depositStatus: true },
      });
      if (freshOrder?.depositStatus === type) {
        // Already processed by another concurrent call — idempotent no-op.
        return tx.cabinOrder.findUnique({ where: { id: order.id } });
      }
      if (freshOrder?.depositStatus !== 'CONFIRMED') {
        throw new BadRequestException(
          `Cannot record ${type.toLowerCase()} movement: deposit is ${freshOrder?.depositStatus}`,
        );
      }

      await tx.depositTransaction.create({
        data: {
          cabinOrderId: order.id,
          type,
          amount: order.depositAmount,
          duesCollected: 0,
          reference,
          performedById: adminUserId,
        },
      });
      await tx.cabinOrder.update({
        where: { id: order.id },
        data: { depositStatus: type },
      });
      // REFUNDED: the wallet part goes back to the wallet in the same
      // transaction; `reference` covers only the bank-transfer part.
      if (type === 'REFUNDED') walletRefund = await refundCabinWalletPartTx(tx, this.wallet, order.id);
      return tx.cabinOrder.findUnique({ where: { id: order.id } });
    });
    await auditRefund(this.wallet, walletRefund, adminUserId);
    return result;
  }

  /** `i18n` (notificationI18n) lets the push render in the recipient's language. */
  private async notify(userId: string, title: string, message: string, link: string, cabinOrderId: string, i18n: object = {}) {
    const n = await this.prisma.notification.create({
      data: { userId, type: 'ORDER_STATUS_CHANGED', title, message, link, metadata: { cabinOrderId, ...i18n } },
    });
    // Side channels (app push) hear about it; never throws.
    emitNotificationCreated(n);
    return n;
  }

  /**
   * The order is funded, so it can now be offered to manufacturers.
   *
   * Deliberately not inside the deposit transaction and never allowed to throw:
   * the money is already confirmed, and a failure to find a manufacturer must not
   * roll that back. A stuck order is picked up by the timeout cron or an admin.
   */
  private async startAssignmentChain(orderId: string): Promise<void> {
    try {
      await this.assignmentService.startChain(orderId);
    } catch (error) {
      this.logger.error(
        `Deposit settled for cabin order ${orderId} but the assignment chain did not start: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Notify a manufacturer. The trader portal reads notifications by traderId
   * (TraderProfile id), not by the owning user's id.
   */
  private async notifyManufacturer(
    manufacturerId: string | null,
    title: string,
    message: string,
    link: string,
    cabinOrderId: string,
    i18n: object = {},
  ) {
    if (!manufacturerId) return;
    emitNotificationCreated(
      await this.prisma.notification.create({
        data: { traderId: manufacturerId, type: 'ORDER_STATUS_CHANGED', title, message, link, metadata: { cabinOrderId, ...i18n } },
      }),
    );
  }
}
