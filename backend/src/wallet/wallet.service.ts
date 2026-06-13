import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma, WalletEntryReason, WalletEntryType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { round2 } from "../common/money.util";

const CREDIT_REASONS: WalletEntryReason[] = ["CASHBACK", "COMPENSATION", "REFUND", "TOPUP", "ADJUSTMENT"];
const DEBIT_REASONS: WalletEntryReason[] = ["PENALTY_FAILED_DELIVERY", "DEPOSIT_FORFEIT", "ADJUSTMENT"];

/** A ledger entry without the owner — used when the wallet row is already known (inside a transaction). */
export interface LedgerEntryParams {
  type: WalletEntryType;
  reason: WalletEntryReason;
  amount: number;
  reference?: string;
  description?: string;
  createdById: string;
  topupId?: string;
}

/** A ledger entry addressed by owner — used by the public, self-contained applyEntry. */
export interface ApplyEntryParams extends LedgerEntryParams {
  userId: string;
}

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  getOrCreateWallet(userId: string) {
    return this.prisma.customerWallet.upsert({ where: { userId }, create: { userId }, update: {} });
  }

  async getBalance(userId: string): Promise<number> {
    const wallet = await this.getOrCreateWallet(userId);
    return round2(wallet.balance);
  }

  private assertReasonMatchesType(reason: WalletEntryReason, type: WalletEntryType) {
    const allowed = type === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;
    if (!allowed.includes(reason)) {
      throw new BadRequestException(`Reason ${reason} is not valid for a ${type} entry`);
    }
  }

  async applyEntry(params: ApplyEntryParams): Promise<{ transactionId: string; balanceAfter: number }> {
    if (!(params.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    this.assertReasonMatchesType(params.reason, params.type);
    const wallet = await this.getOrCreateWallet(params.userId);
    return this.prisma.$transaction((tx) => this.applyEntryTx(tx as any, wallet.id, params));
  }

  async applyEntryTx(
    tx: Prisma.TransactionClient,
    walletId: string,
    params: LedgerEntryParams,
  ): Promise<{ transactionId: string; balanceAfter: number }> {
    // Defensive: this is public and callable directly (e.g. from confirmTopup),
    // so it must enforce the same invariants as applyEntry — never trust the caller.
    if (!(params.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    this.assertReasonMatchesType(params.reason, params.type);
    const rows = (await (tx as any).$queryRaw(
      Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletId} FOR UPDATE`,
    )) as { balance: number }[];
    const balanceBefore = round2(rows[0]?.balance ?? 0);
    const delta = params.type === "CREDIT" ? params.amount : -params.amount;
    const balanceAfter = round2(balanceBefore + delta);
    const entry = await tx.walletTransaction.create({
      data: {
        walletId,
        type: params.type,
        reason: params.reason,
        amount: round2(params.amount),
        balanceBefore,
        balanceAfter,
        reference: params.reference ?? null,
        topupId: params.topupId ?? null,
        description: params.description ?? null,
        createdById: params.createdById,
      },
    });
    await tx.customerWallet.update({ where: { id: walletId }, data: { balance: balanceAfter } });
    return { transactionId: entry.id, balanceAfter };
  }

  private assertNote(note?: string) {
    if (!note || note.trim().length === 0) {
      throw new BadRequestException("A note is required for manual wallet entries");
    }
  }

  async manualCredit(userId: string, body: { amount: number; reason: WalletEntryReason; note: string; reference?: string }, financeUserId: string) {
    this.assertNote(body.note);
    return this.applyEntry({ userId, type: "CREDIT", reason: body.reason, amount: body.amount, description: body.note.trim(), reference: body.reference, createdById: financeUserId });
  }

  async manualDebit(userId: string, body: { amount: number; reason: WalletEntryReason; note: string; reference?: string }, financeUserId: string) {
    this.assertNote(body.note);
    return this.applyEntry({ userId, type: "DEBIT", reason: body.reason, amount: body.amount, description: body.note.trim(), reference: body.reference, createdById: financeUserId });
  }

  async getWalletSummary(userId: string) {
    const wallet = await this.getOrCreateWallet(userId);
    const balance = round2(wallet.balance);
    return { balance, currency: (wallet as any).currency, isInDebt: balance < -0.005 };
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
    const computed = round2(entries.reduce((sum, e) => sum + (e.type === "CREDIT" ? e.amount : -e.amount), 0));
    return { cached: round2(wallet.balance), computed, consistent: round2(wallet.balance) === computed };
  }
}
