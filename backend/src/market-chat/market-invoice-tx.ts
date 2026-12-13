import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { t, type MessageKey } from '../i18n/i18n';

type Tx = Prisma.TransactionClient;

/**
 * A SYSTEM message in the thread, written inside the caller's transaction (so the state change and the message
 * are one commit). Both sides get +1 unread. Returns the stored row for the post-commit socket publish.
 * Stored in Arabic, like PR1's masked notice (the thread is one shared record).
 */
export async function postSystemMessageTx(tx: Tx, threadId: string, key: MessageKey, params: Record<string, string | number>, refId: string | null, now: Date) {
  const body = t('ar', key, params);
  const message = await tx.marketMessage.create({ data: { threadId, senderRole: 'SYSTEM', kind: 'SYSTEM', body, refId, createdAt: now } });
  await tx.marketThread.update({
    where: { id: threadId },
    data: { lastMessageAt: now, lastMessagePreview: body.slice(0, 160), customerUnread: { increment: 1 }, traderUnread: { increment: 1 } },
  });
  return message;
}

/**
 * Montra's confirmation of the customer's payment, inside the transaction that confirms the platform charge
 * (admin confirm of a receipt, or the wallet debit). The conditional update is the exactly-once claim: an invoice
 * that was withdrawn / superseded / expired in the meantime refuses, and the whole payment rolls back with it.
 */
export async function markInvoicePaidTx(tx: Tx, invoiceId: string, chargeId: string, now: Date): Promise<void> {
  const charge = await tx.platformCharge.findUniqueOrThrow({ where: { id: chargeId }, select: { method: true } });
  const { count } = await tx.marketInvoice.updateMany({
    where: { id: invoiceId, status: { in: ['OPEN', 'AWAITING_CONFIRMATION'] } },
    data: { status: 'PAID', paidAt: now, paymentConfirmedAt: now, paymentMethod: charge.method },
  });
  if (count !== 1) {
    throw new ConflictException({ statusCode: 409, code: 'INVOICE_NOT_PAYABLE', message: 'This invoice can no longer be paid (it was changed, withdrawn or expired)' });
  }
  const inv = await tx.marketInvoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { threadId: true, reference: true } });
  await postSystemMessageTx(tx, inv.threadId, charge.method === 'WALLET' ? 'market.invoice.systemPaidWallet' : 'market.invoice.systemPaid', { ref: inv.reference }, invoiceId, now);
}
