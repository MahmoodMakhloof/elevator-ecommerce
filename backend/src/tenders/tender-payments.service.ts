import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { walletKeys } from './tender-policy';
import { tenderError } from './tenders.util';

type Tx = Prisma.TransactionClient;

/** Wallet movements to announce (audit row + "wallet credited/debited" notice) once the transaction committed. */
export interface WalletAuditItem {
  userId: string;
  actorId: string;
  type: 'CREDIT' | 'DEBIT';
  reason: 'REFUND' | 'ADJUSTMENT';
  amount: number;
  transactionId: string;
  balanceAfter: number;
  description: string;
}

export type RefundResult = { status: 'REFUNDED'; audit: WalletAuditItem | null } | { status: 'REFUND_DUE' | 'SKIPPED'; audit: null };

const num = (v: unknown) => Number((v as { toString(): string })?.toString?.() ?? v);

/**
 * Tender fees through the existing wallet (debit/credit ledger entries with
 * idempotency keys, see tender-policy walletKeys) or a bank-transfer receipt
 * that finance approves (same receipt rules as wallet top-ups: the uploaded
 * receipt is claimed for one payment only).
 *
 * The wallet is single-currency (EGP today): a fee in another currency is paid
 * by transfer, and its refund becomes REFUND_DUE for finance to pay back by hand.
 *
 * Fee debits use reason ADJUSTMENT (WalletEntryReason has no fee reason and
 * adding one means a MODIFY on a shared enum column); every entry carries
 * reference "tender:<id>" and a description, so it is identifiable.
 */
@Injectable()
export class TenderPaymentsService {
  private readonly logger = new Logger(TenderPaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly assets: UploadedAssetService,
  ) {}

  static newReferenceCode(purpose: 'CREATION' | 'ENTRY') {
    return `${purpose === 'CREATION' ? 'TNC' : 'TNE'}-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  bankDetails() {
    return getPlatformBankDetails(this.prisma);
  }

  /** Locks the row; call first thing in a transaction to serialize everything about one tender. */
  async lockTender(tx: Tx, tenderId: string) {
    await (tx as any).$queryRaw(Prisma.sql`SELECT id FROM tenders WHERE id = ${tenderId} FOR UPDATE`);
    const tender = await tx.tender.findUnique({ where: { id: tenderId } });
    if (!tender) throw new NotFoundException('Tender not found');
    return tender;
  }

  /**
   * Debits the wallet inside the caller's transaction, refusing an overdraft.
   * The idempotency key is the payment id: one payment, one debit, ever.
   */
  async debitWalletTx(
    tx: Tx,
    p: { userId: string; currency: string; amount: number; paymentId: string; tenderId: string; description: string },
  ): Promise<WalletAuditItem> {
    const wallet = await tx.customerWallet.upsert({ where: { userId: p.userId }, create: { userId: p.userId }, update: {} });
    if (String((wallet as any).currency ?? 'EGP') !== p.currency) {
      throw tenderError(HttpStatus.CONFLICT, 'WALLET_CURRENCY', `Your wallet is in ${(wallet as any).currency}; pay this ${p.currency} fee by bank transfer.`);
    }
    const rows = (await (tx as any).$queryRaw(
      Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${wallet.id} FOR UPDATE`,
    )) as { balance: unknown }[];
    const balance = num(rows[0]?.balance ?? 0);
    if (balance + 1e-9 < p.amount) {
      throw tenderError(HttpStatus.PAYMENT_REQUIRED, 'INSUFFICIENT_BALANCE', 'Your wallet balance is not enough for this fee.', { balance, amount: p.amount });
    }
    const entry = await this.wallet.applyEntryTx(tx, wallet.id, {
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount: p.amount,
      reference: `tender:${p.tenderId}`,
      idempotencyKey: walletKeys.fee(p.paymentId),
      description: p.description,
      createdById: p.userId,
    });
    return {
      userId: p.userId,
      actorId: p.userId,
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount: p.amount,
      transactionId: entry.transactionId,
      balanceAfter: entry.balanceAfter,
      description: p.description,
    };
  }

  /**
   * Refunds one CONFIRMED payment to the payer's wallet, inside the caller's
   * transaction. Idempotent three ways: the payment row is locked and must
   * still be CONFIRMED, it moves to REFUNDED in the same transaction, and the
   * ledger entry's idempotency key is unique per payment.
   */
  async refundTx(tx: Tx, paymentId: string, actorId: string, why: string): Promise<RefundResult> {
    await (tx as any).$queryRaw(Prisma.sql`SELECT id FROM tender_payments WHERE id = ${paymentId} FOR UPDATE`);
    const p = await tx.tenderPayment.findUnique({ where: { id: paymentId } });
    if (!p || p.status !== 'CONFIRMED') return { status: 'SKIPPED', audit: null };
    const amount = num(p.amount);
    if (p.method === 'FREE' || !(amount > 0)) {
      await tx.tenderPayment.update({ where: { id: p.id }, data: { status: 'REFUNDED', refundedAt: new Date() } });
      return { status: 'SKIPPED', audit: null };
    }
    const wallet = await tx.customerWallet.upsert({ where: { userId: p.payerId }, create: { userId: p.payerId }, update: {} });
    if (String((wallet as any).currency ?? 'EGP') !== p.currency) {
      await tx.tenderPayment.update({ where: { id: p.id }, data: { status: 'REFUND_DUE' } });
      return { status: 'REFUND_DUE', audit: null };
    }
    const description = `Tender ${p.purpose === 'CREATION' ? 'creation' : 'entry'} fee refund (${p.referenceCode}): ${why}`;
    const entry = await this.wallet.applyEntryTx(tx, wallet.id, {
      type: 'CREDIT',
      reason: 'REFUND',
      amount,
      reference: `tender:${p.tenderId}`,
      idempotencyKey: walletKeys.refund(p.id),
      description,
      createdById: actorId,
    });
    await tx.tenderPayment.update({
      where: { id: p.id },
      data: { status: 'REFUNDED', refundTxId: entry.transactionId, refundedAt: new Date() },
    });
    return {
      status: 'REFUNDED',
      audit: entry.replayed
        ? null
        : { userId: p.payerId, actorId, type: 'CREDIT', reason: 'REFUND', amount, transactionId: entry.transactionId, balanceAfter: entry.balanceAfter, description },
    };
  }

  /** After commit: ledger audit + the wallet's own "credited/debited" notice. Never throws. */
  async announce(items: Array<WalletAuditItem | null | undefined>) {
    for (const a of items) {
      if (!a) continue;
      await this.wallet.recordWalletAudit(a).catch((err) => this.logger.warn(`wallet audit failed: ${(err as Error).message}`));
    }
  }

  /** The customer (or bidder) attaches a transfer receipt to their PENDING payment. */
  async submitReceipt(userId: string, paymentId: string, proofImageUrl: string) {
    const p = await this.prisma.tenderPayment.findUnique({ where: { id: paymentId } });
    if (!p || p.payerId !== userId) throw new NotFoundException('Payment not found');
    if (p.method !== 'BANK_TRANSFER' || (p.status !== 'PENDING' && p.status !== 'RECEIPT_SUBMITTED')) {
      throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', `Cannot attach a receipt to a ${p.status} payment`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, proofImageUrl);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.assets.claimExclusive(tx, asset.id, `TenderPayment:${paymentId}`);
        const { count } = await tx.tenderPayment.updateMany({
          where: { id: paymentId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
          data: { proofImageUrl: url, proofAssetId: asset.id, status: 'RECEIPT_SUBMITTED' },
        });
        if (count !== 1) throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', 'The payment changed meanwhile — reload and try again');
        return tx.tenderPayment.findUniqueOrThrow({ where: { id: paymentId } });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw tenderError(HttpStatus.CONFLICT, 'RECEIPT_USED', 'This receipt is already attached to another payment');
      }
      throw err;
    }
  }

  static view(p: {
    id: string; purpose: string; method: string; amount: unknown; currency: string; status: string; referenceCode: string;
    proofImageUrl?: string | null; rejectionReason?: string | null; createdAt: Date; refundedAt?: Date | null;
  }) {
    return {
      id: p.id,
      purpose: p.purpose,
      method: p.method,
      amount: num(p.amount),
      currency: p.currency,
      status: p.status,
      referenceCode: p.referenceCode,
      hasReceipt: !!p.proofImageUrl,
      rejectionReason: p.rejectionReason ?? null,
      createdAt: p.createdAt,
      refundedAt: p.refundedAt ?? null,
    };
  }
}
