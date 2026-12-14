import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { readProviderSettings } from '../../providers/providers.common';
import { assertTransition } from './instant-job.state';
import { paymentMismatch, settleAfterAt } from './instant-policy';

type Tx = Prisma.TransactionClient;

/**
 * The payment row and the «hired» deal of a paid instant job, inside the caller's transaction. One place, used by
 * the customer's cash confirmation, the auto-confirm, an admin's dispute decision and (THROUGH_MONTRA) the
 * confirmation of the customer's payment to Montra.
 */
export async function recordJobPaymentTx(
  tx: Tx,
  job: { id: string; userId: string; countryCode: string },
  providerId: string,
  input: {
    confirmed: Prisma.Decimal;
    reported: Prisma.Decimal;
    currency: string;
    decimals: number;
    method: string | null;
    by: 'CUSTOMER' | 'AUTO' | 'ADMIN';
    mode?: string;
    platformChargeId?: string | null;
  },
  now: Date,
): Promise<void> {
  const mismatch = paymentMismatch(input.reported, input.confirmed, input.decimals);
  const existing = await tx.serviceJobPayment.findUnique({ where: { jobId: job.id }, select: { id: true } });
  if (existing) {
    await tx.serviceJobPayment.update({
      where: { jobId: job.id },
      data: { amountConfirmed: input.confirmed, confirmedBy: input.by, confirmedAt: now, mismatch, ...(input.platformChargeId ? { platformChargeId: input.platformChargeId } : {}) },
    });
  } else {
    await tx.serviceJobPayment.create({
      data: {
        jobId: job.id,
        mode: input.mode ?? 'DIRECT_CASH',
        method: input.method,
        amountReported: input.reported,
        amountConfirmed: input.confirmed,
        currency: input.currency,
        confirmedBy: input.by,
        confirmedAt: now,
        mismatch,
        platformChargeId: input.platformChargeId ?? null,
      },
    });
  }
  // «اتفقت مع مين؟ بكام؟» answered by the payment itself: HIRED at the confirmed amount (feeds trust badges and KPIs).
  await tx.serviceDeal.upsert({
    where: { jobId: job.id },
    create: { userId: job.userId, jobId: job.id, providerId, answer: 'HIRED', price: input.confirmed, currency: input.currency, countryCode: job.countryCode, answeredAt: now },
    update: { providerId, answer: 'HIRED', price: input.confirmed, currency: input.currency, answeredAt: now },
  });
}

const refuse = (code: string, message: string) => new ConflictException({ statusCode: 409, code, message });

/**
 * Montra's confirmation of the customer's payment for an instant job, inside the transaction that confirms the
 * JOB_PAYMENT platform charge (the wallet debit, or an admin confirming a bank receipt). The conditional update
 * REPORTED → PAID is the exactly-once claim: a job that was cancelled, disputed or revised in the meantime refuses,
 * and the whole payment rolls back with it. paidConfirmedBy is ADMIN for a confirmed receipt and CUSTOMER for the
 * wallet (the customer paid himself; Montra's own ledger confirmed it).
 */
export async function markJobPaidTx(tx: Tx, jobId: string, charge: { id: string; amount: Prisma.Decimal | number; method: string | null }, now: Date): Promise<void> {
  const a = await tx.serviceJobAssignment.findUnique({
    where: { jobId },
    select: { state: true, providerId: true, paymentMode: true, currency: true, currencyDecimals: true, job: { select: { id: true, userId: true, countryCode: true, report: { select: { total: true, currency: true } } } } },
  });
  if (!a || !a.job || !a.providerId) throw refuse('JOB_PAYMENT_NOT_PAYABLE', 'This job can no longer be paid');
  if (a.paymentMode !== 'THROUGH_MONTRA') throw refuse('JOB_PAYMENT_NOT_PAYABLE', 'This job is paid directly to the technician');
  const report = a.job.report;
  if (!report) throw refuse('REPORT_REQUIRED', 'No visit report yet');
  const d = a.currencyDecimals;
  const paid = new Prisma.Decimal(charge.amount.toString()).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP);
  if (!paid.equals(report.total.toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP))) {
    throw refuse('JOB_PAYMENT_AMOUNT_CHANGED', 'The technician changed the report after this payment was started');
  }
  const to = assertTransition(a.state, 'CONFIRM_PAYMENT');
  const s = await readProviderSettings(tx as unknown as PrismaService);
  const by = charge.method === 'WALLET' ? 'CUSTOMER' : 'ADMIN';
  const claim = await tx.serviceJobAssignment.updateMany({
    where: { jobId, state: 'REPORTED' },
    data: { state: to, paidAt: now, settleAfter: settleAfterAt(now, s.instant.disputeWindowHours), paidConfirmedBy: by, version: { increment: 1 } },
  });
  if (claim.count !== 1) throw refuse('JOB_PAYMENT_NOT_PAYABLE', 'This job can no longer be paid');
  await recordJobPaymentTx(
    tx,
    a.job,
    a.providerId,
    { confirmed: paid, reported: report.total, currency: report.currency, decimals: d, method: charge.method, by, mode: 'THROUGH_MONTRA', platformChargeId: charge.id },
    now,
  );
}
