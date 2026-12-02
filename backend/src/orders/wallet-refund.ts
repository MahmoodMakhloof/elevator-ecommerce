/**
 * Refunds of held money (docs/STORE.md "Refunds of held money").
 *
 * One path per order kind gives money the platform holds back to the
 * customer's wallet, whoever cancels (admin, customer, factory, the legacy
 * factory-first flow, the deposit-hold expiry cron, the sub-order roll-up):
 *
 *  - exactly once: the ledger key is per order (`<kind>-wallet-refund:<id>`,
 *    `order-deposit-refund:<id>`) and the actor is always SYSTEM, so a retry
 *    by anyone replays the same entry instead of crediting again or tripping
 *    the ledger's "same key, different operation" guard;
 *  - in the cancelling transaction when the caller has the wallet ledger, so a
 *    failed credit rolls the cancel back and nothing is stranded;
 *  - otherwise durable: `walletRefundPending = true` is written with the
 *    cancel, and a locked cron retries until the credit lands.
 *
 * The decisions are pure (`*RefundDue`); the *Tx executors take the order row
 * lock themselves (re-taking it inside a transaction that holds it is a no-op).
 * Specs in wallet-refund.spec.ts.
 */
import { orderWalletKeys } from './order-wallet';

export const WALLET_REFUND_ACTOR = 'SYSTEM';

const n = (v: unknown): number => {
  const x = Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(x) ? x : 0;
};
const r2 = (x: number) => Math.round(x * 100) / 100;

/** The ledger entry point the executors need (WalletService.applyEntryTx). */
export interface WalletLedger {
  applyEntryTx(
    tx: any,
    walletId: string,
    params: {
      type: 'CREDIT' | 'DEBIT';
      reason: any;
      amount: number;
      reference?: string;
      idempotencyKey?: string;
      description?: string;
      createdById: string;
    },
  ): Promise<{ transactionId: string; balanceAfter: number; replayed: boolean }>;
}

export interface RefundOutcome {
  /** Credited now (0 when nothing was due, it was already done, or it is left pending). */
  amount: number;
  /** Left for the retry cron (no ledger in this caller). */
  pending: boolean;
  userId?: string;
  transactionId?: string;
  balanceAfter?: number;
  description?: string;
  replayed?: boolean;
}

export interface CabinRefundFields {
  status: string;
  depositStatus: string;
  walletPaidAmount?: unknown;
  walletRefundedAt?: Date | null;
}

/**
 * Wallet part of a cabin deposit owed back now:
 *  - cancelled with the deposit unconfirmed (PENDING / RECEIPT_SUBMITTED): the
 *    transfer part was never verified, the wallet part goes straight back;
 *  - cancelled and REFUNDED by finance (refund-deposit): the wallet part goes
 *    back to the wallet, the rest by bank transfer;
 *  - WAIVED (the admin waived the deposit): nothing is held for this order, so
 *    a wallet part already taken goes back;
 * never for CONFIRMED (waits for the admin's refund/forfeit decision),
 * FORFEITED (the factory keeps it) or SETTLED.
 */
export function cabinWalletRefundDue(o: CabinRefundFields): number {
  const amount = r2(n(o.walletPaidAmount));
  if (!(amount > 0) || o.walletRefundedAt) return 0;
  if (o.depositStatus === 'WAIVED') return amount;
  if (o.status !== 'CANCELLED') return 0;
  return ['PENDING', 'RECEIPT_SUBMITTED', 'REFUNDED'].includes(o.depositStatus) ? amount : 0;
}

export interface OrderRefundFields {
  status: string;
  depositStatus: string | null;
  depositAmount?: unknown;
  walletPaidAmount?: unknown;
  walletRefundedAt?: Date | null;
}

export type OrderRefundKind = 'DEPOSIT' | 'WALLET_PART';

/**
 * Money a cancelled store order owes back to the wallet:
 *  - CONFIRMED hold: the whole hold (its wallet part included) → DEPOSIT,
 *    and the hold becomes REFUNDED;
 *  - PENDING / RECEIPT_SUBMITTED / WAIVED with a wallet part: that part →
 *    WALLET_PART (the transfer part was never verified; a waived order never
 *    collected the rest).
 */
export function orderRefundDue(o: OrderRefundFields): { kind: OrderRefundKind; amount: number } | null {
  if (o.status !== 'CANCELLED' || o.walletRefundedAt) return null;
  if (o.depositStatus === 'CONFIRMED') {
    const amount = r2(n(o.depositAmount));
    return amount > 0 ? { kind: 'DEPOSIT', amount } : { kind: 'DEPOSIT', amount: 0 };
  }
  const wallet = r2(n(o.walletPaidAmount));
  if (wallet > 0 && ['PENDING', 'RECEIPT_SUBMITTED', 'WAIVED'].includes(String(o.depositStatus))) {
    return { kind: 'WALLET_PART', amount: wallet };
  }
  return null;
}

async function credit(
  tx: any,
  ledger: WalletLedger,
  p: { userId: string; amount: number; key: string; reference: string; description: string },
) {
  const wallet = await tx.customerWallet.upsert({ where: { userId: p.userId }, create: { userId: p.userId }, update: {} });
  return ledger.applyEntryTx(tx, wallet.id, {
    type: 'CREDIT',
    reason: 'REFUND',
    amount: p.amount,
    reference: p.reference,
    idempotencyKey: p.key,
    description: p.description,
    createdById: WALLET_REFUND_ACTOR,
  });
}

/** Cabin: give the deposit's wallet part back (or mark it pending without a ledger). */
export async function refundCabinWalletPartTx(tx: any, ledger: WalletLedger | null | undefined, orderId: string): Promise<RefundOutcome> {
  await tx.$queryRaw`SELECT id FROM cabin_orders WHERE id = ${orderId} FOR UPDATE`;
  const o = await tx.cabinOrder.findUnique({
    where: { id: orderId },
    select: { id: true, userId: true, orderNumber: true, status: true, depositStatus: true, walletPaidAmount: true, walletRefundedAt: true, walletRefundPending: true },
  });
  if (!o) return { amount: 0, pending: false };
  const amount = cabinWalletRefundDue(o);
  if (!(amount > 0)) {
    if (o.walletRefundPending) await tx.cabinOrder.update({ where: { id: orderId }, data: { walletRefundPending: false } });
    return { amount: 0, pending: false };
  }
  if (!ledger) {
    if (!o.walletRefundPending) await tx.cabinOrder.update({ where: { id: orderId }, data: { walletRefundPending: true } });
    return { amount: 0, pending: true };
  }
  const description = `استرداد ما دُفع من المحفظة لعربون طلب الكابينة ${o.orderNumber}`;
  const entry = await credit(tx, ledger, {
    userId: o.userId,
    amount,
    key: orderWalletKeys.refund('cabin', orderId),
    reference: `cabin:${o.orderNumber}`,
    description,
  });
  await tx.cabinOrder.update({ where: { id: orderId }, data: { walletRefundPending: false, walletRefundedAt: new Date() } });
  return {
    amount: entry.replayed ? 0 : amount,
    pending: false,
    userId: o.userId,
    transactionId: entry.transactionId,
    balanceAfter: entry.balanceAfter,
    description,
    replayed: entry.replayed,
  };
}

/**
 * Store order: give held money back (or mark it pending without a ledger).
 * A CONFIRMED hold also becomes REFUNDED (and a 100% hold's PAID → REFUNDED).
 */
export async function refundOrderHeldMoneyTx(tx: any, ledger: WalletLedger | null | undefined, orderId: string): Promise<RefundOutcome & { kind?: OrderRefundKind }> {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
  const o = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true, userId: true, orderNumber: true, status: true, depositStatus: true, depositAmount: true,
      depositPercent: true, walletPaidAmount: true, walletRefundedAt: true, walletRefundPending: true,
    },
  });
  if (!o) return { amount: 0, pending: false };
  const due = orderRefundDue(o);
  if (!due) {
    if (o.walletRefundPending) await tx.order.update({ where: { id: orderId }, data: { walletRefundPending: false } });
    return { amount: 0, pending: false };
  }
  if (!ledger) {
    if (!o.walletRefundPending) await tx.order.update({ where: { id: orderId }, data: { walletRefundPending: true } });
    return { amount: 0, pending: true, kind: due.kind };
  }
  const hold: Record<string, unknown> =
    due.kind === 'DEPOSIT'
      ? { depositStatus: 'REFUNDED', ...(n(o.depositPercent) >= 1 ? { paymentStatus: 'REFUNDED' } : {}) }
      : {};
  let entry: { transactionId: string; balanceAfter: number; replayed: boolean } | null = null;
  const description =
    due.kind === 'DEPOSIT'
      ? `استرداد مبلغ الطلب الملغي ${o.orderNumber}`
      : `استرداد ما دُفع من المحفظة للطلب الملغي ${o.orderNumber}`;
  if (due.amount > 0) {
    entry = await credit(tx, ledger, {
      userId: o.userId,
      amount: due.amount,
      key: due.kind === 'DEPOSIT' ? `order-deposit-refund:${orderId}` : orderWalletKeys.refund('order', orderId),
      reference: `order:${o.orderNumber}`,
      description,
    });
  }
  await tx.order.update({
    where: { id: orderId },
    data: { ...hold, walletRefundPending: false, walletRefundedAt: new Date() },
  });
  return {
    kind: due.kind,
    amount: entry && !entry.replayed ? due.amount : 0,
    pending: false,
    userId: o.userId,
    transactionId: entry?.transactionId,
    balanceAfter: entry?.balanceAfter,
    description,
    replayed: entry?.replayed,
  };
}

/** After the commit: the wallet audit trail + customer notice for a credit made by an executor. Never throws. */
export async function auditRefund(
  wallet: { recordWalletAudit(p: any): Promise<unknown> } | null | undefined,
  outcome: RefundOutcome | null | undefined,
  actorId: string,
): Promise<void> {
  if (!wallet || !outcome || !(outcome.amount > 0) || !outcome.transactionId || !outcome.userId) return;
  try {
    await wallet.recordWalletAudit({
      userId: outcome.userId,
      actorId,
      type: 'CREDIT',
      reason: 'REFUND',
      amount: outcome.amount,
      transactionId: outcome.transactionId,
      balanceAfter: outcome.balanceAfter ?? 0,
      description: outcome.description,
    });
  } catch {
    /* audit is best effort; the credit is committed */
  }
}

/**
 * Cabin refund-deposit answer: the wallet part went back to the wallet
 * (walletRefunded); finance transfers ONLY transferRefundDue by bank.
 */
export function cabinRefundSplit(
  o: { depositAmount?: unknown; walletPaidAmount?: unknown; walletRefundedAt?: Date | string | null },
  creditedNow = 0,
): { walletRefunded: number; transferRefundDue: number; walletRefundPending: boolean } {
  const wallet = r2(n(o.walletPaidAmount));
  const done = !!o.walletRefundedAt || creditedNow > 0;
  return {
    walletRefunded: done ? wallet : 0,
    transferRefundDue: Math.max(0, r2(n(o.depositAmount) - wallet)),
    walletRefundPending: wallet > 0 && !done,
  };
}
