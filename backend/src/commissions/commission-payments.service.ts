import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CommissionInvoiceStatus, CommissionStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { round2, toDecimal, toNumber } from '../common/money.util';
import { CommissionInvoiceService } from './commission-invoice.service';
import { CommissionService } from './commission.service';
import { TraderLedgerService } from './trader-ledger.service';
import { lockTraderLedger } from './ledger-lock.util';
import { canPayFromHeld, payableInvoice } from './commission-payments.policy';

/**
 * Traders pay their dues in-app (docs/STORE.md "Trader dues").
 *
 *  «سدّد المستحقات» on an ISSUED/OVERDUE commission invoice:
 *   - BANK_TRANSFER: the trader uploads a transfer receipt (one receipt pays
 *     one payment — UploadedAsset.exclusiveTo, the claimExclusive pattern);
 *     the payment waits in PENDING_REVIEW until finance confirms it in admin,
 *     which marks the invoice paid through CommissionInvoiceService.markInvoicePaid
 *     (PAID ledger entry, balance down, credit block re-checked). Reject = the
 *     trader sees why and can upload again.
 *   - HELD_BALANCE: when the platform holds at least the invoice total for the
 *     trader (getTraderPosition.heldForYou), the invoice is closed against that
 *     money on the spot — the same netting recordSupplierPayout already does
 *     (no ledger entry: the net balance already counts both sides).
 *
 * Only whole invoices are paid: a free amount against the statement would
 * leave records billed later as well (double counting), so it is not offered.
 */
@Injectable()
export class CommissionPaymentsService {
  private readonly logger = new Logger(CommissionPaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: UploadedAssetService,
    private readonly invoices: CommissionInvoiceService,
    private readonly commission: CommissionService,
    private readonly ledger: TraderLedgerService,
  ) {}

  /** What the trader may do for one invoice: amount, bank details, held money, pending payment. */
  async payOptions(traderId: string, invoiceId: string) {
    const invoice = await this.requireOwnInvoice(traderId, invoiceId);
    const position = await this.ledger.getTraderPosition(traderId);
    const pending = await this.prisma.commissionPayment.findFirst({
      where: { invoiceId, status: 'PENDING_REVIEW' },
      orderBy: { createdAt: 'desc' },
    });
    const lastRejected = await this.prisma.commissionPayment.findFirst({
      where: { invoiceId, status: 'REJECTED' },
      orderBy: { createdAt: 'desc' },
    });
    return {
      invoiceId,
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      amount: toNumber(invoice.totalCommission),
      payable: payableInvoice(invoice.status),
      heldForYou: position.heldForYou,
      canPayFromHeld: payableInvoice(invoice.status) && canPayFromHeld(position.heldForYou, invoice.totalCommission),
      bankDetails: await getPlatformBankDetails(this.prisma),
      pendingPayment: pending ? CommissionPaymentsService.view(pending) : null,
      lastRejection: lastRejected && !pending ? { reason: lastRejected.rejectionReason, at: lastRejected.reviewedAt } : null,
    };
  }

  /** Trader: transfer receipt for one invoice → PENDING_REVIEW. */
  async submitTransfer(traderId: string, userId: string, invoiceId: string, body: { receiptUrl: string; reference?: string }) {
    await this.requireOwnInvoice(traderId, invoiceId);
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, body.receiptUrl);
    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM commission_invoices WHERE id = ${invoiceId} FOR UPDATE`;
        const invoice = await tx.commissionInvoice.findUnique({ where: { id: invoiceId } });
        if (!invoice || !payableInvoice(invoice.status)) {
          throw new ConflictException({ statusCode: 409, code: 'INVOICE_NOT_PAYABLE', message: `This invoice is ${invoice?.status ?? 'missing'}` });
        }
        const open = await tx.commissionPayment.findFirst({ where: { invoiceId, status: 'PENDING_REVIEW' } });
        if (open) {
          throw new ConflictException({ statusCode: 409, code: 'PAYMENT_PENDING', message: 'A payment for this invoice is already waiting for review' });
        }
        const created = await tx.commissionPayment.create({
          data: {
            traderId,
            invoiceId,
            method: 'BANK_TRANSFER',
            status: 'PENDING_REVIEW',
            amount: invoice.totalCommission,
            receiptUrl: url,
            receiptAssetId: asset.id,
            reference: body.reference?.trim().slice(0, 120) || null,
            submittedById: userId,
          },
        });
        await this.assets.claimExclusive(tx, asset.id, `CommissionPayment:${created.id}`);
        return created;
      });
      await this.notifyFinance(
        'سداد مستحقات بانتظار المراجعة',
        `مورد أرفق إيصال تحويل بقيمة ${toNumber(payment.amount)} ج لسداد فاتورة مستحقات. راجعه من صفحة مدفوعات المستحقات.`,
        { commissionPaymentId: payment.id, invoiceId },
      );
      return CommissionPaymentsService.view(payment);
    } catch (err) {
      if (err instanceof ConflictException && /already attached/.test(String((err as any).message))) {
        throw new ConflictException({ statusCode: 409, code: 'RECEIPT_USED', message: 'This receipt is already attached to another payment' });
      }
      throw err;
    }
  }

  /** Trader: settle one invoice from money the platform holds for them. */
  async payFromHeld(traderId: string, userId: string, invoiceId: string) {
    await this.requireOwnInvoice(traderId, invoiceId);
    const result = await this.prisma.$transaction(async (tx) => {
      await lockTraderLedger(tx, traderId);
      await tx.$queryRaw`SELECT id FROM commission_invoices WHERE id = ${invoiceId} FOR UPDATE`;
      const invoice = await tx.commissionInvoice.findUnique({ where: { id: invoiceId } });
      if (!invoice || !payableInvoice(invoice.status)) {
        throw new ConflictException({ statusCode: 409, code: 'INVOICE_NOT_PAYABLE', message: `This invoice is ${invoice?.status ?? 'missing'}` });
      }
      // A transfer receipt already claims this invoice (waiting for finance, or
      // being confirmed right now): netting it too would collect it twice.
      const transfer = await tx.commissionPayment.findFirst({
        where: { invoiceId, method: 'BANK_TRANSFER', status: { in: ['PENDING_REVIEW', 'CONFIRMED'] } },
        select: { id: true },
      });
      if (transfer) {
        throw new ConflictException({ statusCode: 409, code: 'PAYMENT_PENDING', message: 'A transfer for this invoice is already waiting for review' });
      }
      const held = await this.heldForTraderTx(tx, traderId);
      if (!canPayFromHeld(held, invoice.totalCommission)) {
        throw new BadRequestException({ statusCode: 400, code: 'HELD_NOT_ENOUGH', message: 'The money held for you does not cover this invoice', held });
      }
      const paidAt = new Date();
      const note = 'Netted against money held by the platform (paid in-app)';
      await tx.commissionInvoice.update({ where: { id: invoiceId }, data: { status: CommissionInvoiceStatus.PAID, paidAt, notes: note } });
      await tx.commissionRecord.updateMany({
        where: { invoiceId, status: CommissionStatus.INVOICED },
        data: { status: CommissionStatus.PAID, paidAt },
      });
      return tx.commissionPayment.create({
        data: {
          traderId,
          invoiceId,
          method: 'HELD_BALANCE',
          status: 'CONFIRMED',
          amount: invoice.totalCommission,
          submittedById: userId,
          reviewedById: userId,
          reviewedAt: paidAt,
        },
      });
    });
    await this.commission.checkCreditLimit(traderId).catch(() => undefined);
    return CommissionPaymentsService.view(result);
  }

  async listForTrader(traderId: string) {
    const rows = await this.prisma.commissionPayment.findMany({
      where: { traderId },
      include: { invoice: { select: { invoiceNumber: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({ ...CommissionPaymentsService.view(r), invoiceNumber: r.invoice?.invoiceNumber ?? null }));
  }

  /** Finance queue. */
  async adminList(status?: 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED') {
    const rows = await this.prisma.commissionPayment.findMany({
      where: status ? { status } : {},
      include: { invoice: { select: { invoiceNumber: true, status: true, totalCommission: true, trader: { select: { id: true, companyName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => ({
      ...CommissionPaymentsService.view(r),
      receiptUrl: r.receiptUrl,
      invoiceNumber: r.invoice?.invoiceNumber ?? null,
      invoiceStatus: r.invoice?.status ?? null,
      trader: r.invoice?.trader ?? null,
    }));
  }

  /** Finance confirms the money arrived → invoice PAID (ledger entry) via markInvoicePaid. */
  async confirm(paymentId: string, adminId: string) {
    const before = await this.prisma.commissionPayment.findUnique({
      where: { id: paymentId },
      include: { invoice: { select: { status: true } } },
    });
    if (!before) throw new NotFoundException('Payment not found');
    if (before.status === 'PENDING_REVIEW' && before.invoice && !payableInvoice(before.invoice.status)) {
      // The invoice was settled (or cancelled) another way meanwhile: confirming
      // would book this transfer against nothing. Finance rejects it and returns the money.
      throw new ConflictException({
        statusCode: 409,
        code: 'INVOICE_NOT_PAYABLE',
        message: `The invoice is already ${before.invoice.status}; reject this payment and refund the transfer`,
      });
    }
    const claimed = await this.prisma.commissionPayment.updateMany({
      where: { id: paymentId, status: 'PENDING_REVIEW' },
      data: { status: 'CONFIRMED', reviewedById: adminId, reviewedAt: new Date() },
    });
    const payment = await this.prisma.commissionPayment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (claimed.count !== 1) {
      if (payment.status === 'CONFIRMED') return CommissionPaymentsService.view(payment); // idempotent
      throw new ConflictException({ statusCode: 409, code: 'PAYMENT_STATE', message: `This payment is ${payment.status}` });
    }
    try {
      await this.invoices.markInvoicePaid(payment.invoiceId, new Date(), payment.receiptUrl ?? undefined);
    } catch (err) {
      // Put it back so finance can retry or reject; nothing was booked.
      await this.prisma.commissionPayment.update({
        where: { id: paymentId },
        data: { status: 'PENDING_REVIEW', reviewedById: null, reviewedAt: null },
      });
      throw err;
    }
    return CommissionPaymentsService.view({ ...payment, status: 'CONFIRMED' });
  }

  async reject(paymentId: string, adminId: string, reason: string) {
    const why = (reason ?? '').trim();
    if (!why) throw new BadRequestException('A reason is required');
    const { count } = await this.prisma.commissionPayment.updateMany({
      where: { id: paymentId, status: 'PENDING_REVIEW' },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: why.slice(0, 1000) },
    });
    const payment = await this.prisma.commissionPayment.findUnique({ where: { id: paymentId }, include: { invoice: { select: { invoiceNumber: true } } } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (count !== 1) throw new ConflictException({ statusCode: 409, code: 'PAYMENT_STATE', message: `This payment is ${payment.status}` });
    await this.commission.notifyTrader(
      payment.traderId,
      'لم يتم تأكيد سداد المستحقات',
      `لم نتمكن من تأكيد إيصال سداد الفاتورة ${payment.invoice?.invoiceNumber ?? ''}. السبب: ${why}. برجاء رفع إيصال صحيح.`,
      { invoiceId: payment.invoiceId, commissionPaymentId: payment.id },
    );
    return CommissionPaymentsService.view(payment);
  }

  // ── helpers ──

  private async requireOwnInvoice(traderId: string, invoiceId: string) {
    const invoice = await this.prisma.commissionInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.traderId !== traderId) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  /**
   * heldForYou exactly as getTraderPosition derives it (duesOutstanding − balance),
   * read inside the caller's transaction after the ledger lock.
   */
  private async heldForTraderTx(tx: Prisma.TransactionClient, traderId: string): Promise<number> {
    const trader = await tx.traderProfile.findUnique({ where: { id: traderId }, select: { commissionBalance: true } });
    const [unpaid, open] = await Promise.all([
      tx.commissionInvoice.findMany({ where: { traderId, status: { in: ['ISSUED', 'OVERDUE'] } }, select: { totalCommission: true } }),
      tx.commissionRecord.findMany({
        where: { traderId, status: CommissionStatus.ACCRUED, OR: [{ cabinOrderId: null }, { cabinOrder: { depositStatus: { not: 'CONFIRMED' } } }] },
        select: { margin: true, reversedAmount: true },
      }),
    ]);
    const dues = unpaid.reduce((a, i) => a.plus(toDecimal(i.totalCommission)), toDecimal(0)).plus(
      open.reduce((a, r) => a.plus(toDecimal(r.margin).minus(r.reversedAmount ?? 0)), toDecimal(0)),
    );
    const held = round2(dues.minus(toDecimal(trader?.commissionBalance ?? 0)));
    return Math.max(0, toNumber(held));
  }

  private async notifyFinance(title: string, message: string, metadata: Record<string, unknown>) {
    try {
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: { type: 'SYSTEM_ALERT', title, message, link: '/dashboard/commissions/payments', metadata: metadata as any },
        }),
      );
    } catch (err) {
      this.logger.warn(`Finance notice failed: ${(err as Error).message}`);
    }
  }

  static view(p: {
    id: string; invoiceId: string; method: string; status: string; amount: unknown; reference?: string | null;
    receiptUrl?: string | null; rejectionReason?: string | null; createdAt: Date; reviewedAt?: Date | null;
  }) {
    return {
      id: p.id,
      invoiceId: p.invoiceId,
      method: p.method,
      status: p.status,
      amount: toNumber(p.amount as any),
      reference: p.reference ?? null,
      hasReceipt: !!p.receiptUrl,
      rejectionReason: p.rejectionReason ?? null,
      createdAt: p.createdAt,
      reviewedAt: p.reviewedAt ?? null,
    };
  }
}
