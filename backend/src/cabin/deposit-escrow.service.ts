import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { startOfMonth, endOfMonth } from 'date-fns';
import { PrismaService } from '../prisma/prisma.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { CommissionService } from '../commissions/commission.service';
import { TraderLedgerService } from '../commissions/trader-ledger.service';
import { POLICY_KEYS, getJsonSetting } from '../common/platform-settings.util';
import { Decimal, gt, round2, toDecimal, toNumber } from '../common/money.util';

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
 *   CONFIRMED + cancel(before mfg) → REFUNDED   (full refund to customer)
 *   CONFIRMED + cancel(after  mfg) → FORFEITED  (full deposit to manufacturer)
 *   PENDING | RECEIPT_SUBMITTED → WAIVED        (admin, exceptional)
 */
@Injectable()
export class DepositEscrowService {
  private readonly logger = new Logger(DepositEscrowService.name);

  /** Order statuses that mean manufacturing had already started at cancellation. */
  private static readonly MANUFACTURING_STARTED = ['CONFIRMED', 'PROCESSING', 'SHIPPED'];

  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
    private readonly traderLedgerService: TraderLedgerService,
    private readonly assignmentService: CabinAssignmentService,
  ) {}

  // ─────────────────────────── Client: submit receipt ───────────────────────────

  /** Customer uploads a transfer receipt + reference; PENDING → RECEIPT_SUBMITTED. */
  async submitReceipt(userId: string, orderId: string, receiptUrl: string, reference: string) {
    const order = await this.prisma.cabinOrder.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('Cabin order not found');
    }
    if (order.depositStatus !== 'PENDING' && order.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException(
        `Cannot submit a deposit receipt while the deposit is ${order.depositStatus}`,
      );
    }

    const updated = await this.prisma.cabinOrder.update({
      where: { id: orderId },
      data: {
        depositStatus: 'RECEIPT_SUBMITTED',
        depositReceiptUrl: receiptUrl,
        depositReference: reference,
        depositReceiptAt: new Date(),
      },
    });

    await this.notify(
      order.userId,
      'تم استلام إيصال العربون',
      `استلمنا إيصال تحويل عربون طلب الكابينة ${order.orderNumber}. جاري التحقق من وصول المبلغ لحساب المنصة.`,
      `/cabin-orders/${order.id}`,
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

    const updated = await this.prisma.$transaction(async (tx) => {
      // Lock the order row and re-read its deposit status so concurrent
      // confirm/waive/reject calls serialize and cannot produce duplicate
      // RECEIVED transactions.
      await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
      const freshOrder = await tx.cabinOrder.findUnique({
        where: { id: orderId },
        select: { depositStatus: true, depositAmount: true, depositReference: true, depositReceiptUrl: true },
      });
      if (!freshOrder) {
        throw new NotFoundException('Cabin order not found');
      }
      if (freshOrder.depositStatus === 'CONFIRMED' || freshOrder.depositStatus === 'WAIVED') {
        return tx.cabinOrder.findUnique({ where: { id: orderId } });
      }
      if (freshOrder.depositStatus !== 'PENDING' && freshOrder.depositStatus !== 'RECEIPT_SUBMITTED') {
        throw new BadRequestException(`Cannot confirm a deposit that is ${freshOrder.depositStatus}`);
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
      return o;
    });

    await this.notify(
      order.userId,
      'تم تأكيد استلام العربون',
      `تم تأكيد استلام عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج) لدى المنصة. جاري بدء التصنيع.`,
      `/cabin-orders/${order.id}`,
    );
    // Only orders assigned under the old manufacturer-first flow have someone to tell.
    // New orders have no manufacturer yet — the chain below is what finds one.
    if (order.manufacturerId) {
      await this.notifyManufacturer(
        order.manufacturerId,
        'العربون محجوز لدى المنصة',
        `عربون طلب الكابينة ${order.orderNumber} محجوز لدى المنصة — يمكنك بدء التصنيع بأمان.`,
        `/dashboard/cabin-orders/${order.id}`,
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
    const updated = await this.prisma.cabinOrder.update({
      where: { id: orderId },
      data: {
        depositStatus: 'PENDING',
        depositReceiptUrl: null,
        depositReference: null,
        depositReceiptAt: null,
      },
    });
    await this.notify(
      order.userId,
      'لم يتم تأكيد إيصال العربون',
      `لم نتمكن من تأكيد إيصال عربون طلب الكابينة ${order.orderNumber}. السبب: ${reason}. برجاء إعادة رفع الإيصال.`,
      `/cabin-orders/${order.id}`,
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
    const updated = await this.prisma.cabinOrder.update({
      where: { id: orderId },
      data: {
        depositStatus: 'WAIVED',
        depositConfirmedAt: new Date(),
        depositConfirmedBy: adminUserId,
      },
    });
    this.logger.log(`Deposit waived for cabin order ${order.orderNumber} by admin ${adminUserId}`);

    await this.startAssignmentChain(orderId);
    return updated;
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
        const previousEntry = await tx.commissionLedgerEntry.findFirst({
          where: { traderId },
          orderBy: { createdAt: 'desc' },
        });
        const balanceBefore = toDecimal(previousEntry?.balanceAfter ?? 0);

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
      `تمت تسوية عربون طلب الكابينة ${order.orderNumber}: تم تحويل ${toNumber(payout)} ج إليك` +
        (gt(dues, 0) ? ` بعد خصم مستحقات المنصة (${toNumber(dues)} ج).` : '.'),
      `/dashboard/cabin-orders/${order.id}`,
    );
    this.logger.log(
      `Deposit settled for cabin order ${order.orderNumber}: payout ${toNumber(payout)}, dues ${toNumber(dues)} (by ${adminUserId})`,
    );
    return updated;
  }

  // ─────────────────────────── Admin: refund / forfeit ───────────────────────────

  /** Cancel before manufacturing: full refund to customer. */
  async refundDeposit(orderId: string, adminUserId: string, reference: string) {
    const order = await this.requireCancelledWithEscrow(orderId, 'REFUNDED');
    if (order.depositStatus === 'REFUNDED') {
      return order; // idempotent — already refunded, no duplicate transactions
    }
    if (order.cancelledFromStatus !== 'PENDING') {
      throw new BadRequestException(
        'Manufacturing had already started — the deposit is forfeited, not refundable.',
      );
    }
    const updated = await this.recordTerminalMovement(order, 'REFUNDED', adminUserId, reference);
    await this.notify(
      order.userId,
      'تم استرداد العربون',
      `تم استرداد عربون طلب الكابينة ${order.orderNumber} (${order.depositAmount} ج) بالكامل.`,
      `/cabin-orders/${order.id}`,
    );
    this.logger.log(`Deposit refunded for cabin order ${order.orderNumber} by ${adminUserId}`);
    return updated;
  }

  /** Cancel after manufacturing started: full deposit forfeited to the manufacturer. */
  async forfeitDeposit(orderId: string, adminUserId: string, reference: string) {
    const order = await this.requireCancelledWithEscrow(orderId, 'FORFEITED');
    if (order.depositStatus === 'FORFEITED') {
      return order; // idempotent — already forfeited, no duplicate transactions
    }
    if (!DepositEscrowService.MANUFACTURING_STARTED.includes(order.cancelledFromStatus ?? '')) {
      throw new BadRequestException(
        'Manufacturing had not started — refund the customer, do not forfeit.',
      );
    }
    const updated = await this.recordTerminalMovement(order, 'FORFEITED', adminUserId, reference);
    await this.notifyManufacturer(
      order.manufacturerId,
      'تعويض إلغاء طلب كابينة',
      `تم تحويل عربون طلب الكابينة الملغى ${order.orderNumber} (${order.depositAmount} ج) إليك كتعويض عن بدء التصنيع.`,
      `/dashboard/cabin-orders/${order.id}`,
    );
    this.logger.log(`Deposit forfeited to manufacturer for cabin order ${order.orderNumber} by ${adminUserId}`);
    return updated;
  }

  // ─────────────────────────── Queries ───────────────────────────

  listDeposits(filter: { depositStatus?: string } = {}) {
    return this.prisma.cabinOrder.findMany({
      where: { ...(filter.depositStatus ? { depositStatus: filter.depositStatus as any } : {}) },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        manufacturer: { select: { id: true, companyName: true } },
        depositTransactions: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Platform bank/InstaPay details for the customer pay-deposit screen. */
  getPaymentDetails() {
    return getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS);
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
    return this.prisma.$transaction(async (tx) => {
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
      return tx.cabinOrder.update({
        where: { id: order.id },
        data: { depositStatus: type },
      });
    });
  }

  private notify(userId: string, title: string, message: string, link: string) {
    return this.prisma.notification.create({
      data: { userId, type: 'ORDER_STATUS_CHANGED', title, message, link },
    });
  }

  /** Notify a manufacturer's owning user (TraderProfile → userId). */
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

  private async notifyManufacturer(manufacturerId: string, title: string, message: string, link: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: manufacturerId },
      select: { userId: true },
    });
    if (trader?.userId) {
      await this.notify(trader.userId, title, message, link);
    }
  }
}
