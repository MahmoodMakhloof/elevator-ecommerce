import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma, WalletEntryReason, WalletEntryType } from "@prisma/client";
import { createHash } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { emitNotificationCreated } from "../notifications/notification-events";
import { money, notificationI18n } from "../notifications/notification-i18n";
import { eq, round2, sum, toDecimal, toNumber } from "../common/money.util";

const CREDIT_REASONS: WalletEntryReason[] = ["CASHBACK", "COMPENSATION", "REFUND", "TOPUP", "ADJUSTMENT", "REFERRAL_REWARD", "DEAL_CONFIRM_REWARD", "SERVICE_JOB_PAYOUT"];
type ManualEntryBody = { amount: number; reason: WalletEntryReason; note: string; reference?: string; idempotencyKey?: string };

const MANUAL_CREDIT_REASONS: WalletEntryReason[] = ["CASHBACK", "COMPENSATION", "REFUND", "ADJUSTMENT"];
const DEBIT_REASONS: WalletEntryReason[] = ["PENALTY_FAILED_DELIVERY", "DEPOSIT_FORFEIT", "ADJUSTMENT"];

/** A ledger entry without the owner — used when the wallet row is already known (inside a transaction). */
export interface LedgerEntryParams {
  type: WalletEntryType;
  reason: WalletEntryReason;
  amount: number;
  reference?: string;
  idempotencyKey?: string;
  description?: string;
  createdById: string;
  topupId?: string;
}

/** `replayed`: the idempotency key matched an earlier identical entry; nothing moved. */
export interface LedgerEntryResult {
  transactionId: string;
  balanceAfter: number;
  replayed: boolean;
}

function isUniqueViolation(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** A ledger entry addressed by owner — used by the public, self-contained applyEntry. */
export interface ApplyEntryParams extends LedgerEntryParams {
  userId: string;
}

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Audit trail + customer notification for a wallet mutation. Fire-and-forget
   * after the balance transaction commits — money movements must never fail on
   * logging, but they must also never be invisible.
   */
  async recordWalletAudit(params: {
    userId: string;
    actorId: string;
    type: WalletEntryType;
    reason: WalletEntryReason;
    amount: number;
    transactionId: string;
    balanceAfter: number;
    description?: string;
  }) {
    const isCredit = params.type === "CREDIT";
    // The wallet's own currency (multi-country): never assume EGP in the text.
    let currency = "EGP";
    try {
      const w = await this.prisma.customerWallet.findUnique({ where: { userId: params.userId }, select: { currency: true } });
      if (w?.currency) currency = w.currency;
    } catch {
      // keep the default label; the audit row and the notice still go out
    }
    const unit = currency === "EGP" ? "ج.م" : currency;
    try {
      await this.prisma.activityLog.create({
        data: {
          userId: params.actorId,
          type: "PAYMENT_PROCESSED",
          entityType: "WalletTransaction",
          entityId: params.transactionId,
          action: isCredit ? "WALLET_CREDIT" : "WALLET_DEBIT",
          description: `${isCredit ? "Credited" : "Debited"} ${params.amount} ${currency} (${params.reason}) ${isCredit ? "to" : "from"} wallet of user ${params.userId}`,
          metadata: {
            walletOwnerId: params.userId,
            reason: params.reason,
            amount: params.amount,
            balanceAfter: params.balanceAfter,
            note: params.description ?? null,
          },
        },
      });
      // Announced to side channels (app push → wallet screen); never throws.
      emitNotificationCreated(await this.prisma.notification.create({
        data: {
          userId: params.userId,
          type: "PAYMENT_RECEIVED",
          title: isCredit ? "تم إضافة رصيد إلى محفظتك" : "تم خصم رصيد من محفظتك",
          message: `${isCredit ? "تم إضافة" : "تم خصم"} ${params.amount} ${unit} ${isCredit ? "إلى" : "من"} محفظتك. الرصيد الحالي: ${params.balanceAfter} ${unit}`,
          metadata: {
            transactionId: params.transactionId,
            reason: params.reason,
            ...notificationI18n(
              isCredit ? "wallet.credit.title" : "wallet.debit.title",
              isCredit ? "wallet.credit.body" : "wallet.debit.body",
              { amount: money(params.amount, currency), balance: money(params.balanceAfter, currency) },
            ),
          } as any,
        },
      }));
    } catch (error) {
      this.logger.error(
        `Failed to record wallet audit for transaction ${params.transactionId}: ${(error as Error).message}`,
      );
    }
  }

  getOrCreateWallet(userId: string) {
    return this.prisma.customerWallet.upsert({ where: { userId }, create: { userId }, update: {} });
  }

  async getBalance(userId: string): Promise<number> {
    const wallet = await this.getOrCreateWallet(userId);
    return toNumber(round2(wallet.balance));
  }

  private assertReasonMatchesType(reason: WalletEntryReason, type: WalletEntryType) {
    const allowed = type === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;
    if (!allowed.includes(reason)) {
      throw new BadRequestException(`Reason ${reason} is not valid for a ${type} entry`);
    }
  }

  async applyEntry(params: ApplyEntryParams): Promise<LedgerEntryResult> {
    if (!(params.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    this.assertReasonMatchesType(params.reason, params.type);
    const wallet = await this.getOrCreateWallet(params.userId);
    try {
      return await this.prisma.$transaction((tx) => this.applyEntryTx(tx as any, wallet.id, params));
    } catch (err) {
      // Two identical requests raced: both missed the key, the wallet lock
      // serialized them, and the second insert hit the unique key. The first
      // one's entry is the answer — if it is the same operation.
      if (params.idempotencyKey && isUniqueViolation(err)) {
        const existing = await this.prisma.walletTransaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
        });
        if (existing) return this.replay(existing, wallet.id, params);
      }
      throw err;
    }
  }

  /**
   * An idempotency key names one operation. Reusing it for the same wallet and
   * the same entry returns the original result; reusing it for anything else
   * (another wallet, amount, type, reason, reference, note or actor) is a
   * client bug that must not silently look like success.
   */
  private replay(
    existing: {
      id: string;
      walletId: string;
      type: WalletEntryType;
      reason: WalletEntryReason;
      amount: Prisma.Decimal | number;
      balanceAfter: Prisma.Decimal | number;
      reference: string | null;
      description: string | null;
      topupId: string | null;
      createdById: string;
    },
    walletId: string,
    params: LedgerEntryParams,
  ): LedgerEntryResult {
    const same =
      existing.walletId === walletId &&
      existing.type === params.type &&
      existing.reason === params.reason &&
      eq(round2(existing.amount), round2(params.amount)) &&
      (existing.reference ?? null) === (params.reference ?? null) &&
      (existing.description ?? null) === (params.description ?? null) &&
      (existing.topupId ?? null) === (params.topupId ?? null) &&
      existing.createdById === params.createdById;
    if (!same) {
      throw new ConflictException("This idempotency key was already used for a different wallet operation");
    }
    return { transactionId: existing.id, balanceAfter: toNumber(existing.balanceAfter), replayed: true };
  }

  async applyEntryTx(
    tx: Prisma.TransactionClient,
    walletId: string,
    params: LedgerEntryParams,
  ): Promise<LedgerEntryResult> {
    // Defensive: this is public and callable directly (e.g. from confirmTopup),
    // so it must enforce the same invariants as applyEntry — never trust the caller.
    if (!(params.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    this.assertReasonMatchesType(params.reason, params.type);

    // Idempotency: if the caller supplied a key, a previous successful call with
    // the same key must return the existing ledger entry instead of creating a
    // duplicate credit/debit.
    if (params.idempotencyKey) {
      const existing = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existing) return this.replay(existing, walletId, params);
    }

    const rows = (await (tx as any).$queryRaw(
      Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletId} FOR UPDATE`,
    )) as { balance: number }[];
    const balanceBefore = round2(rows[0]?.balance ?? 0);
    const signedAmount = toDecimal(params.amount).mul(params.type === "CREDIT" ? 1 : -1);
    const balanceAfter = round2(balanceBefore.plus(signedAmount));
    const entry = await tx.walletTransaction.create({
      data: {
        walletId,
        type: params.type,
        reason: params.reason,
        amount: toNumber(round2(params.amount)),
        balanceBefore: toNumber(balanceBefore),
        balanceAfter: toNumber(balanceAfter),
        reference: params.reference ?? null,
        idempotencyKey: params.idempotencyKey ?? null,
        topupId: params.topupId ?? null,
        description: params.description ?? null,
        createdById: params.createdById,
      },
    });
    await tx.customerWallet.update({ where: { id: walletId }, data: { balance: toNumber(balanceAfter) } });
    return { transactionId: entry.id, balanceAfter: toNumber(balanceAfter), replayed: false };
  }

  private assertNote(note?: string) {
    if (!note || note.trim().length === 0) {
      throw new BadRequestException("A note is required for manual wallet entries");
    }
  }

  /**
   * Ceiling for a single manual credit/debit. Manual entries are the one code
   * path that creates wallet money without an external receipt, so single-shot
   * damage is bounded. Overridable via the `wallet_manual_entry_max` system
   * setting; larger legitimate adjustments must be split (each one audited).
   */
  private static readonly DEFAULT_MANUAL_ENTRY_MAX = 50_000;

  private async assertWithinManualCeiling(amount: number) {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: "wallet_manual_entry_max" },
    });
    const configured = setting ? parseFloat(setting.value) : NaN;
    const max = Number.isFinite(configured) && configured > 0
      ? configured
      : WalletService.DEFAULT_MANUAL_ENTRY_MAX;
    if (amount > max) {
      throw new BadRequestException(
        `Manual wallet entries are capped at ${max} EGP per operation (requested ${amount})`,
      );
    }
  }

  async manualCredit(userId: string, body: ManualEntryBody, financeUserId: string) {
    this.assertNote(body.note);
    if (!MANUAL_CREDIT_REASONS.includes(body.reason)) {
      throw new BadRequestException(`Reason ${body.reason} is not valid for a manual credit`);
    }
    return this.manualEntry("CREDIT", userId, body, financeUserId);
  }

  async manualDebit(userId: string, body: ManualEntryBody, financeUserId: string) {
    this.assertNote(body.note);
    return this.manualEntry("DEBIT", userId, body, financeUserId);
  }

  /**
   * Security audit 2026-12-07: staff never move money on their own wallet or a
   * related account (same phone, or one business team), and an entry above the
   * approval threshold becomes a PENDING request a second staff user approves.
   */
  private async manualEntry(type: WalletEntryType, userId: string, body: ManualEntryBody, actorId: string) {
    await this.assertWithinManualCeiling(body.amount);
    await this.assertIndependent(actorId, userId);
    const threshold = await this.approvalThreshold();
    if (threshold > 0 && body.amount > threshold) {
      const request = await this.prisma.walletAdjustmentRequest.create({
        data: {
          targetUserId: userId,
          type,
          reason: body.reason,
          amount: body.amount,
          note: body.note.trim().slice(0, 1000),
          reference: body.reference ?? null,
          requestedById: actorId,
        },
      });
      this.logger.log(`Manual wallet ${type} of ${body.amount} for ${userId} by ${actorId} is pending a second approval (${request.id})`);
      return { pending: true as const, requestId: request.id, status: "PENDING" as const, threshold };
    }
    const idempotencyKey = body.idempotencyKey ?? this.buildIdempotencyKey(userId, actorId, type, body);
    const result = await this.applyEntry({ userId, type, reason: body.reason, amount: body.amount, description: body.note.trim(), reference: body.reference, idempotencyKey, createdById: actorId });
    // A replay moved no money, so it must not notify the customer again.
    if (!result.replayed) {
      await this.recordWalletAudit({ userId, actorId, type, reason: body.reason, amount: body.amount, transactionId: result.transactionId, balanceAfter: result.balanceAfter, description: body.note.trim() });
    }
    return result;
  }

  /** Amounts strictly above this need a second approver (0 disables). Setting > env > 1000 EGP. */
  async approvalThreshold(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: "wallet_manual_approval_threshold" } });
    const fromSetting = setting ? parseFloat(setting.value) : NaN;
    if (Number.isFinite(fromSetting) && fromSetting >= 0) return fromSetting;
    const fromEnv = parseFloat(process.env.WALLET_MANUAL_APPROVAL_THRESHOLD ?? "");
    if (Number.isFinite(fromEnv) && fromEnv >= 0) return fromEnv;
    return WalletService.DEFAULT_APPROVAL_THRESHOLD;
  }

  static readonly DEFAULT_APPROVAL_THRESHOLD = 1000;

  /**
   * 403 when the staff user is the wallet owner or related to them: they share
   * a phone number (sign-in or contact), or one is on the other's business
   * team (owner or member).
   */
  async assertIndependent(actorId: string, targetUserId: string): Promise<void> {
    if (actorId === targetUserId) {
      throw new ForbiddenException("You cannot post a manual entry on your own wallet");
    }
    const [actor, target] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actorId }, select: { phone: true, loginPhone: true, traderProfile: { select: { id: true } } } }),
      this.prisma.user.findUnique({ where: { id: targetUserId }, select: { phone: true, loginPhone: true, traderProfile: { select: { id: true } } } }),
    ]);
    if (!target) return; // no such account: nothing to be related to (the ledger write fails on its own)
    // Compared on the last 9 digits: "+20 100…", "0100…" and "20100…" are one number.
    const digits = (p: string | null | undefined) => String(p ?? "").replace(/\D/g, "").slice(-9);
    const phones = (u: { phone: string | null; loginPhone: string | null } | null) =>
      new Set([digits(u?.phone), digits(u?.loginPhone)].filter((d) => d.length >= 9));
    const a = phones(actor);
    if ([...phones(target)].some((p) => a.has(p))) {
      throw new ForbiddenException("This account shares a phone number with yours: another staff member must post this entry");
    }
    const businesses = [actor?.traderProfile?.id, target.traderProfile?.id].filter((x): x is string => !!x);
    if (businesses.length) {
      const linked = await this.prisma.businessMember.count({
        where: {
          OR: [
            ...(actor?.traderProfile?.id ? [{ businessId: actor.traderProfile.id, userId: targetUserId }] : []),
            ...(target.traderProfile?.id ? [{ businessId: target.traderProfile.id, userId: actorId }] : []),
          ],
        },
      });
      if (linked > 0) {
        throw new ForbiddenException("This account is on your business team: another staff member must post this entry");
      }
    }
  }

  listAdjustmentRequests(status = "PENDING") {
    return this.prisma.walletAdjustmentRequest.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 200 });
  }

  /**
   * The second approver posts the parked entry: an admin or superadmin who is
   * neither the requester nor the wallet owner nor related to it. The claim
   * (PENDING → APPROVED) and the ledger entry happen in ONE transaction, keyed
   * `adj:<id>`, so a double click or a race posts the money once.
   */
  async approveAdjustment(id: string, approver: { id: string; role?: string; isSuperAdmin?: boolean }) {
    if (approver.role !== "ADMIN" && !approver.isSuperAdmin) {
      throw new ForbiddenException("Only an admin or a superadmin can approve a manual wallet entry");
    }
    const request = await this.prisma.walletAdjustmentRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Request not found");
    if (request.status !== "PENDING") throw new ConflictException(`This request is already ${request.status}`);
    if (request.requestedById === approver.id) {
      throw new ForbiddenException("A second staff member must approve this entry, not the one who requested it");
    }
    await this.assertIndependent(approver.id, request.targetUserId);
    const amount = toNumber(request.amount);
    const type = request.type as WalletEntryType;
    const reason = request.reason as WalletEntryReason;
    const wallet = await this.getOrCreateWallet(request.targetUserId);
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const claimed = await (tx as any).walletAdjustmentRequest.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED", decidedById: approver.id, decidedAt: now },
      });
      if (claimed.count !== 1) throw new ConflictException("This request was already decided");
      const entry = await this.applyEntryTx(tx as any, wallet.id, {
        type,
        reason,
        amount,
        description: request.note,
        reference: request.reference ?? undefined,
        idempotencyKey: `adj:${id}`,
        createdById: request.requestedById,
      });
      await (tx as any).walletAdjustmentRequest.update({ where: { id }, data: { transactionId: entry.transactionId } });
      return entry;
    });
    if (!result.replayed) {
      await this.recordWalletAudit({ userId: request.targetUserId, actorId: approver.id, type, reason, amount, transactionId: result.transactionId, balanceAfter: result.balanceAfter, description: `${request.note} (requested by ${request.requestedById}, approved by ${approver.id})` });
    }
    return { ...result, requestId: id, status: "APPROVED" as const };
  }

  async rejectAdjustment(id: string, approver: { id: string; role?: string; isSuperAdmin?: boolean }, note?: string) {
    if (approver.role !== "ADMIN" && !approver.isSuperAdmin) {
      throw new ForbiddenException("Only an admin or a superadmin can reject a manual wallet entry");
    }
    const { count } = await this.prisma.walletAdjustmentRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", decidedById: approver.id, decidedAt: new Date(), decisionNote: note?.slice(0, 1000) ?? null },
    });
    if (count !== 1) throw new ConflictException("This request is not pending");
    return { requestId: id, status: "REJECTED" as const };
  }

  private buildIdempotencyKey(
    userId: string,
    financeUserId: string,
    type: WalletEntryType,
    body: { amount: number; reason: WalletEntryReason; note: string; reference?: string }
  ): string {
    // Deterministic key for manual entries. Two calls with the same user, admin,
    // type, amount, reason, note and reference are treated as the same operation,
    // preventing accidental double-posting. Admins who intentionally need to post
    // identical entries can vary the note/reference or supply their own UUID key.
    const raw = [userId, financeUserId, type, body.amount, body.reason, body.note.trim(), body.reference ?? ""].join("|");
    return createHash("sha256").update(raw).digest("hex");
  }

  async getWalletSummary(userId: string) {
    const wallet = await this.getOrCreateWallet(userId);
    const balance = round2(wallet.balance);
    return {
      balance: toNumber(balance),
      currency: (wallet as any).currency,
      isInDebt: balance.lt(-0.005),
    };
  }

  async getTransactions(userId: string, page = 1, pageSize = 20) {
    const wallet = await this.getOrCreateWallet(userId);
    const skip = (Math.max(1, page) - 1) * pageSize;
    const [data, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({ where: { walletId: wallet.id }, orderBy: { createdAt: "desc" }, skip, take: pageSize }),
      this.prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    ]);
    return { data, total, page, pageSize };
  }

  async reconcile(userId: string) {
    const wallet = await this.getOrCreateWallet(userId);
    const entries = await this.prisma.walletTransaction.findMany({ where: { walletId: wallet.id } });
    const computed = round2(
      sum(entries.map((e) => (e.type === "CREDIT" ? e.amount : toDecimal(e.amount).negated()))),
    );
    const cached = round2(wallet.balance);
    return {
      cached: toNumber(cached),
      computed: toNumber(computed),
      consistent: eq(cached, computed),
    };
  }
}
