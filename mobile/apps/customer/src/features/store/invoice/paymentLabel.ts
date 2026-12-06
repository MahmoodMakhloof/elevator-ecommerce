/**
 * How an invoice was paid, worded like the printed invoice
 * (backend/src/common/payment-method-label.ts orderPaymentLabelAr): a bank
 * transfer says whether it covered the whole order or a deposit, and a full
 * transfer waived by an admin reads as cash at delivery. A shipping invoice is
 * always cash to the courier.
 */

import type { storeApi, TFunction } from '@montra/core';

const KNOWN = new Set(['BANK_TRANSFER', 'CASH_ON_DELIVERY', 'CARD', 'MOBILE_WALLET', 'MANUAL']);

export function invoicePaymentLabel(invoice: storeApi.InvoiceDetail, t: TFunction): string | null {
  if (invoice.invoiceType === 'SHIPPING') return t('store.invoice.courierCash');
  const order = invoice.order;
  const method = order?.paymentMethod ?? null;
  if (!method) return null;
  if (method === 'BANK_TRANSFER') {
    const pct = Number(order?.depositPercent ?? 0);
    if (pct >= 1) return order?.depositStatus === 'WAIVED' ? t('store.invoice.transferWaived') : t('store.invoice.transferFull');
    if (pct > 0) return t('store.invoice.transferDeposit', { pct: Math.round(pct * 100) });
  }
  return KNOWN.has(method) ? t(`store.paymentMethod.${method}`) : null;
}
