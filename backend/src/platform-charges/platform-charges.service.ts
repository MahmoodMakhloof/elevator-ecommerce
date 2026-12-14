import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { NotificationsService } from '../notifications/notifications.service';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { toNumber } from '../common/money.util';
import { isUniqueViolation } from '../providers/providers.common';
import {
  CHARGE_WALLET_CURRENCY,
  ChargeKind,
  OPEN_STATUSES,
  chargeKeys,
  featuredUntilAfter,
  isOverdue,
  newChargeReference,
  payerMayCancel,
} from './platform-charge-policy';
import { markInvoicePaidTx } from '../market-chat/market-invoice-tx';
import { markJobPaidTx } from '../service-jobs/instant/job-payment-tx';

type Tx = Prisma.TransactionClient;
/** Which dedicated flow is driving a charge (see refuseMarket). */
export type ChargeVia = 'MARKET' | 'JOB';

export interface IssueChargeInput {
  kind: ChargeKind;
  payerUserId: string;
  subjectType: 'UsedListing' | 'ServiceContract' | 'MarketInvoice' | 'ServiceJob';
  subjectId: string;
  periodIndex?: number | null;
  description: string;
  amount: number;
  currency: string;
  idempotencyKey: string;
  dueAt?: Date | null;
  meta?: Record<string, unknown> | null;
}

/** Where a payer manages charges: the trader portal for business accounts, the storefront for everyone else. */
export function chargesLink(role: string | null | undefined): string {
  return role === 'TRADER' || role === 'CABIN_MANUFACTURER' ? '/dashboard/charges' : '/account/charges';
}

/**
 * «المورّد يدفع لمونترا»: one reusable path for everything a supplier, provider
 * or seller owes Montra that is not already a dedicated flow.
 *
 *   issue (idempotent)  →  payer pays by wallet (instant) or attaches a bank
 *   transfer receipt  →  admin confirms in the ops inbox  →  entitlement granted.
 *
 * Money rules (docs/MONEY.md): every movement has an idempotency key (the issue
 * key for the invoice, `platform-charge:<id>` for the wallet debit), happens in
 * the same transaction as the state change, and a CONFIRMED charge is never
 * edited again — it is the receivable ledger. The market/provider
 * subscriptions, market featured placements and tender fees follow the same
 * flow in their own tables (built earlier; not migrated onto this one).
 */
@Injectable()
export class PlatformChargesService {
  private readonly logger = new Logger(PlatformChargesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly assets: UploadedAssetService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── issue ─────────────────────────────────────────────────────────────────

  /** Creates the invoice, or returns the one already issued under the same key. */
  async issue(input: IssueChargeInput, db: PrismaService | Tx = this.prisma): Promise<{ charge: ChargeRow; created: boolean }> {
    if (!(input.amount > 0)) throw new BadRequestException('A charge must be a positive amount');
    const existing = await db.platformCharge.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) return { charge: existing, created: false };
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const charge = await db.platformCharge.create({
          data: {
            kind: input.kind,
            payerUserId: input.payerUserId,
            subjectType: input.subjectType,
            subjectId: input.subjectId,
            periodIndex: input.periodIndex ?? null,
            description: input.description.slice(0, 300),
            amount: input.amount,
            currency: input.currency,
            idempotencyKey: input.idempotencyKey,
            referenceCode: newChargeReference(input.kind),
            dueAt: input.dueAt ?? null,
            meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
          },
        });
        return { charge, created: true };
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        // Either the same key won a race (return it) or the reference code collided (retry).
        const raced = await db.platformCharge.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (raced) return { charge: raced, created: false };
      }
    }
    throw new ConflictException('Please try again');
  }

  /**
   * A MARKET_INVOICE charge is the money of a managed-market chat invoice: it moves only through
   * MarketInvoiceService (`via: 'MARKET'`), which also posts the chat messages and notifies both sides.
   * The generic payer/admin endpoints refuse it, so no path can confirm it without the chat hearing about it.
   */
  private static refuseMarket(kind: string, via?: ChargeVia) {
    if (kind === 'MARKET_INVOICE' && via !== 'MARKET') {
      throw new ConflictException({ statusCode: 409, code: 'USE_MARKET_PAYMENTS', message: 'This payment belongs to a market chat invoice: use the market payments screen' });
    }
    // A JOB_PAYMENT is the customer's payment for an instant technician job paid through Montra: it moves only
    // through InstantJobsService (`via: 'JOB'`), which checks the job state and tells the customer and the technician.
    if (kind === 'JOB_PAYMENT' && via !== 'JOB') {
      throw new ConflictException({ statusCode: 409, code: 'USE_JOB_PAYMENTS', message: 'This payment belongs to an instant technician job: use the job page (or the instant jobs payments queue)' });
    }
  }

  // ── payer ─────────────────────────────────────────────────────────────────

  async mine(userId: string, q: { status?: string; page?: number; pageSize?: number } = {}, now = new Date()) {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 30));
    const where: Prisma.PlatformChargeWhereInput = { payerUserId: userId, kind: { notIn: ['MARKET_INVOICE', 'JOB_PAYMENT'] }, status: q.status ? (q.status as string) : { not: 'VOID' } };
    const [rows, total, open, bank, balance] = await Promise.all([
      this.prisma.platformCharge.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.platformCharge.count({ where }),
      this.prisma.platformCharge.groupBy({
        by: ['currency'],
        where: { payerUserId: userId, kind: { notIn: ['MARKET_INVOICE', 'JOB_PAYMENT'] }, status: { in: [...OPEN_STATUSES] } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      getPlatformBankDetails(this.prisma).catch(() => null),
      this.wallet.getBalance(userId).catch(() => 0),
    ]);
    return {
      items: rows.map((r) => PlatformChargesService.view(r, now)),
      total,
      page,
      pageSize,
      open: open.map((o) => ({ currency: o.currency, count: o._count._all, total: toNumber(o._sum.amount) })),
      methods: { wallet: true, walletCurrency: CHARGE_WALLET_CURRENCY, bankTransfer: true },
      walletBalance: balance,
      bankDetails: bank,
    };
  }

  async getMine(userId: string, id: string, now = new Date()) {
    const c = await this.owned(userId, id);
    PlatformChargesService.refuseMarket(c.kind);
    return PlatformChargesService.view(c, now);
  }

  private async owned(userId: string, id: string) {
    const c = await this.prisma.platformCharge.findFirst({ where: { id, payerUserId: userId } });
    if (!c) throw new NotFoundException('Charge not found');
    return c;
  }

  /** The payer attaches a bank-transfer receipt (POST /upload/receipt first). One receipt backs one charge. */
  async submitReceipt(userId: string, id: string, proofImageUrl: string, now = new Date(), via?: ChargeVia) {
    const c = await this.owned(userId, id);
    PlatformChargesService.refuseMarket(c.kind, via);
    if (c.status !== 'PENDING' && c.status !== 'RECEIPT_SUBMITTED') {
      throw new ConflictException(`Cannot attach a receipt to a ${c.status} charge`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, proofImageUrl);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assets.claimExclusive(tx, asset.id, `PlatformCharge:${id}`);
        const { count } = await tx.platformCharge.updateMany({
          where: { id, payerUserId: userId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
          data: { proofImageUrl: url, proofAssetId: asset.id, status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER', rejectionReason: null },
        });
        if (count !== 1) throw new ConflictException('The charge changed meanwhile — reload and try again');
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('This receipt is already attached to another payment');
      throw err;
    }
    if (via === 'MARKET') return PlatformChargesService.view(await this.prisma.platformCharge.findUniqueOrThrow({ where: { id } }), now);
    await this.notifications
      .create({
        type: 'PAYMENT_RECEIVED',
        title: via === 'JOB' ? 'إيصال دفع فني فوري بانتظار التأكيد' : 'إيصال فاتورة مونترا بانتظار المراجعة',
        message: `${c.referenceCode} — ${toNumber(c.amount)} ${c.currency}`,
        // A JOB_PAYMENT is confirmed on the instant-jobs payments queue, not on the generic charges page.
        link: via === 'JOB' ? '/dashboard/providers/instant?view=payments' : '/dashboard/platform-charges',
        metadata: { platformChargeId: id, ...(via === 'JOB' ? { kind: 'JOB_PAYMENT' } : {}) },
      })
      .catch(() => undefined);
    return PlatformChargesService.view(await this.prisma.platformCharge.findUniqueOrThrow({ where: { id } }), now);
  }

  /**
   * Pays an open charge from the payer's wallet: the debit (key
   * `platform-charge:<id>`), the CONFIRMED status and the entitlement are one
   * transaction, so a retry or a double click can never charge twice.
   */
  async payWithWallet(userId: string, id: string, now = new Date(), via?: ChargeVia) {
    const pre = await this.owned(userId, id);
    PlatformChargesService.refuseMarket(pre.kind, via);
    if (pre.currency !== CHARGE_WALLET_CURRENCY) {
      throw new BadRequestException({ statusCode: 400, code: 'WALLET_CURRENCY', message: `Pay this ${pre.currency} invoice by bank transfer` });
    }
    const walletRow = await this.wallet.getOrCreateWallet(userId);
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM platform_charges WHERE id = ${id} FOR UPDATE`);
      const c = await tx.platformCharge.findUniqueOrThrow({ where: { id } });
      if (c.status === 'CONFIRMED' && c.method === 'WALLET') {
        // A chat invoice paid twice (double click, race) must not announce / notify twice: the second caller is told it is already paid.
        if (via) throw new ConflictException({ statusCode: 409, code: via === 'JOB' ? 'JOB_PAYMENT_STATE' : 'INVOICE_STATE', message: 'This invoice is already paid' });
        return { charge: c, entry: null, replayed: true as const };
      }
      if (c.status !== 'PENDING') throw new ConflictException(`Only an unpaid invoice can be paid by wallet (status: ${c.status})`);
      const rows = (await tx.$queryRaw(Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletRow.id} FOR UPDATE`)) as Array<{ balance: unknown }>;
      const amount = toNumber(c.amount);
      if (Number(rows[0]?.balance ?? 0) + 1e-9 < amount) {
        throw new BadRequestException({ statusCode: 400, code: 'WALLET_INSUFFICIENT', message: 'Your wallet balance is not enough for this invoice' });
      }
      const entry = await this.wallet.applyEntryTx(tx, walletRow.id, {
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount,
        reference: `platform-charge:${c.id}`,
        idempotencyKey: chargeKeys.wallet(c.id),
        description: `Montra invoice ${c.referenceCode}`,
        createdById: userId,
      });
      const confirmed = await this.confirmTx(tx, c.id, { method: 'WALLET', walletTxId: entry.transactionId, reviewedById: null }, now);
      return { charge: confirmed, entry, replayed: false as const };
    });
    if (!out.replayed && out.entry) {
      await this.wallet
        .recordWalletAudit({
          userId,
          actorId: userId,
          type: 'DEBIT',
          reason: 'ADJUSTMENT',
          amount: toNumber(out.charge.amount),
          transactionId: out.entry.transactionId,
          balanceAfter: out.entry.balanceAfter,
          description: `Montra invoice ${out.charge.referenceCode}`,
        })
        .catch((err) => this.logger.warn(`wallet audit failed: ${(err as Error).message}`));
      await this.audit(userId, 'platform_charge', 'paid_wallet', out.charge, { walletTxId: out.entry.transactionId });
    }
    return PlatformChargesService.view(out.charge, now);
  }

  async cancel(userId: string, id: string, now = new Date()) {
    const c = await this.owned(userId, id);
    PlatformChargesService.refuseMarket(c.kind);
    if (!payerMayCancel(c.kind, c.status)) throw new ConflictException('This invoice cannot be cancelled');
    const { count } = await this.prisma.platformCharge.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CANCELLED' } });
    if (count !== 1) throw new ConflictException('This invoice can no longer be cancelled');
    return PlatformChargesService.view(await this.prisma.platformCharge.findUniqueOrThrow({ where: { id } }), now);
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: { status?: string; kind?: string; page?: number; pageSize?: number }, now = new Date()) {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 30));
    const where: Prisma.PlatformChargeWhereInput = {
      status: q.status ?? 'RECEIPT_SUBMITTED',
      kind: q.kind ? q.kind : { not: 'MARKET_INVOICE' },
    };
    const [rows, total] = await Promise.all([
      this.prisma.platformCharge.findMany({ where, orderBy: { createdAt: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.platformCharge.count({ where }),
    ]);
    const payers = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.payerUserId))] } },
      select: { id: true, name: true, loginPhone: true, email: true, role: true, proCompanyName: true },
    });
    const byId = new Map(payers.map((p) => [p.id, p]));
    return {
      items: rows.map((r) => ({ ...PlatformChargesService.view(r, now), proofImageUrl: r.proofImageUrl, payer: byId.get(r.payerUserId) ?? null, subjectType: r.subjectType, subjectId: r.subjectId })),
      total,
      page,
      pageSize,
    };
  }

  /** Receivable summary: what is owed, what was collected (CONFIRMED), per kind and currency. */
  async summary(now = new Date()) {
    const rows = await this.prisma.platformCharge.groupBy({
      by: ['kind', 'status', 'currency'],
      _sum: { amount: true },
      _count: { _all: true },
    });
    const overdue = await this.prisma.platformCharge.count({ where: { status: { in: [...OPEN_STATUSES] }, dueAt: { lt: now } } });
    return {
      rows: rows.map((r) => ({ kind: r.kind, status: r.status, currency: r.currency, count: r._count._all, total: toNumber(r._sum.amount) })),
      overdue,
    };
  }

  async confirm(id: string, adminId: string, now = new Date(), via?: ChargeVia) {
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM platform_charges WHERE id = ${id} FOR UPDATE`);
      const c = await tx.platformCharge.findUnique({ where: { id } });
      if (!c) throw new NotFoundException('Charge not found');
      PlatformChargesService.refuseMarket(c.kind, via);
      if (c.status !== 'RECEIPT_SUBMITTED' || !c.proofImageUrl) {
        throw new ConflictException(`The charge must have a submitted receipt (status: ${c.status})`);
      }
      return this.confirmTx(tx, id, { method: 'BANK_TRANSFER', walletTxId: null, reviewedById: adminId }, now);
    });
    await this.audit(adminId, 'platform_charge', 'confirmed', out, {});
    if (!via) await this.tell(out, 'تم تأكيد دفع فاتورة مونترا', `تم تأكيد دفعك للفاتورة ${out.referenceCode}.`);
    return PlatformChargesService.view(out, now);
  }

  async reject(id: string, adminId: string, reason: string, now = new Date(), via?: ChargeVia) {
    if (!reason || reason.trim().length < 3) throw new BadRequestException('A reason is required');
    const c = await this.prisma.platformCharge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Charge not found');
    PlatformChargesService.refuseMarket(c.kind, via);
    // The obligation stays: the invoice goes back to PENDING so the payer can attach a new receipt.
    const { count } = await this.prisma.platformCharge.updateMany({
      where: { id, status: 'RECEIPT_SUBMITTED' },
      data: { status: 'PENDING', proofImageUrl: null, proofAssetId: null, method: null, reviewedById: adminId, reviewedAt: now, rejectionReason: reason.trim() },
    });
    if (count !== 1) throw new ConflictException('This receipt can no longer be rejected');
    const row = await this.prisma.platformCharge.findUniqueOrThrow({ where: { id } });
    await this.audit(adminId, 'platform_charge', 'receipt_rejected', row, { reason: reason.trim() });
    if (!via) await this.tell(row, 'تم رفض إيصال فاتورة مونترا', `${row.referenceCode}: ${reason.trim()}`);
    return PlatformChargesService.view(row, now);
  }

  /** Waives an open invoice (admin decision: a mistake, a cancelled contract, a goodwill waiver). */
  async voidCharge(id: string, adminId: string, reason: string, now = new Date(), via?: ChargeVia) {
    if (!reason || reason.trim().length < 3) throw new BadRequestException('A reason is required');
    const pre = await this.prisma.platformCharge.findUnique({ where: { id }, select: { kind: true } });
    if (pre) PlatformChargesService.refuseMarket(pre.kind, via);
    const { count } = await this.prisma.platformCharge.updateMany({
      where: { id, status: { in: [...OPEN_STATUSES] } },
      data: { status: 'VOID', reviewedById: adminId, reviewedAt: now, rejectionReason: reason.trim() },
    });
    if (count !== 1) throw new ConflictException('Only an unpaid invoice can be voided');
    const row = await this.prisma.platformCharge.findUniqueOrThrow({ where: { id } });
    await this.audit(adminId, 'platform_charge', 'voided', row, { reason: reason.trim() });
    return PlatformChargesService.view(row, now);
  }

  // ── shared core ───────────────────────────────────────────────────────────

  /**
   * CONFIRMED + entitlement, inside the caller's transaction (the charge row is
   * already locked there). Replaying a confirmed charge returns it untouched.
   */
  async confirmTx(
    tx: Tx,
    id: string,
    by: { method: 'WALLET' | 'BANK_TRANSFER'; walletTxId: string | null; reviewedById: string | null },
    now: Date,
  ): Promise<ChargeRow> {
    const c = await tx.platformCharge.findUniqueOrThrow({ where: { id } });
    if (c.status === 'CONFIRMED') return c;
    const { count } = await tx.platformCharge.updateMany({
      where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      data: { status: 'CONFIRMED', method: by.method, walletTxId: by.walletTxId, reviewedById: by.reviewedById, reviewedAt: now, confirmedAt: now, rejectionReason: null },
    });
    if (count !== 1) throw new ConflictException('The charge changed meanwhile — reload and try again');
    await this.applyEntitlementTx(tx, { ...c, method: by.method }, now);
    return tx.platformCharge.findUniqueOrThrow({ where: { id } });
  }

  /** What the payer gets for the money. A contract commission buys nothing: paying it settles the bill. */
  async applyEntitlementTx(tx: Tx, c: ChargeRow, now: Date): Promise<void> {
    if (c.kind === 'MARKET_INVOICE') {
      // The chat invoice is marked PAID (and the thread told) in this same transaction; a refusal rolls the whole payment back.
      await markInvoicePaidTx(tx, c.subjectId, c.id, now);
      return;
    }
    if (c.kind === 'JOB_PAYMENT') {
      // The instant job goes REPORTED → PAID in this same transaction; a job that was cancelled / changed refuses and rolls the payment back.
      await markJobPaidTx(tx, c.subjectId, { id: c.id, amount: c.amount, method: c.method }, now);
      return;
    }
    if (c.kind !== 'USED_FEATURED') return;
    const days = Number((c.meta as { days?: unknown } | null)?.days ?? 0);
    await tx.$queryRaw(Prisma.sql`SELECT id FROM used_listings WHERE id = ${c.subjectId} FOR UPDATE`);
    const listing = await tx.usedListing.findUnique({ where: { id: c.subjectId }, select: { id: true, featuredUntil: true } });
    if (!listing) {
      // The money was paid for a listing that no longer exists: keep the charge CONFIRMED, flag it for an admin.
      await tx.platformCharge.update({ where: { id: c.id }, data: { meta: { ...((c.meta as object) ?? {}), entitlement: 'LISTING_GONE' } } });
      return;
    }
    await tx.usedListing.update({ where: { id: listing.id }, data: { featuredUntil: featuredUntilAfter(listing.featuredUntil, now, days) } });
  }

  private async tell(c: ChargeRow, title: string, message: string) {
    const user = await this.prisma.user.findUnique({ where: { id: c.payerUserId }, select: { role: true } }).catch(() => null);
    await this.notifications
      .create({ userId: c.payerUserId, type: 'SYSTEM_ALERT', title, message, link: chargesLink(user?.role), metadata: { platformChargeId: c.id } })
      .catch((err) => this.logger.warn(`charge notice failed: ${(err as Error).message}`));
  }

  /** Audit trail (activity log). Best effort: it never fails the money movement that already committed. */
  private async audit(actorId: string, entityType: string, action: string, c: ChargeRow, extra: Record<string, unknown>) {
    await this.prisma.activityLog
      .create({
        data: {
          userId: actorId,
          type: 'PAYMENT_PROCESSED',
          entityType,
          entityId: c.id,
          action,
          description: `${c.kind} ${c.referenceCode} ${action}`,
          metadata: { kind: c.kind, amount: toNumber(c.amount), currency: c.currency, payerUserId: c.payerUserId, ...extra } as Prisma.InputJsonValue,
        },
      })
      .catch((err) => this.logger.warn(`audit log failed: ${(err as Error).message}`));
  }

  static view(c: ChargeRow, now = new Date()) {
    return {
      id: c.id,
      kind: c.kind,
      description: c.description,
      amount: toNumber(c.amount),
      currency: c.currency,
      status: c.status,
      method: c.method,
      referenceCode: c.referenceCode,
      hasReceipt: !!c.proofImageUrl,
      rejectionReason: c.rejectionReason,
      dueAt: c.dueAt,
      overdue: isOverdue(c, now),
      periodIndex: c.periodIndex,
      subjectType: c.subjectType,
      subjectId: c.subjectId,
      confirmedAt: c.confirmedAt,
      createdAt: c.createdAt,
      canCancel: payerMayCancel(c.kind, c.status),
    };
  }
}

export type ChargeRow = Prisma.PlatformChargeGetPayload<object>;
