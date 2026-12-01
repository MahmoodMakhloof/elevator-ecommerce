/** In-app dues payment rules (commission-payments.service.ts). Pure; specs alongside. */

/** Only invoices sent to the trader and not settled can be paid. */
export function payableInvoice(status: string): boolean {
  return status === 'ISSUED' || status === 'OVERDUE';
}

/** Held money covers the whole invoice (a 1-piastre tolerance for rounding). */
export function canPayFromHeld(held: unknown, invoiceTotal: unknown): boolean {
  const h = Number((held as any)?.toString?.() ?? held);
  const t = Number((invoiceTotal as any)?.toString?.() ?? invoiceTotal);
  if (!Number.isFinite(h) || !Number.isFinite(t) || t <= 0) return false;
  return h + 0.01 >= t;
}
