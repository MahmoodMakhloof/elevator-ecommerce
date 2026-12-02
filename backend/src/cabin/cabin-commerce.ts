/**
 * Cabin commerce rules (docs/STORE.md "Cabin"). Pure; specs in cabin-commerce.spec.ts.
 */

export const CABIN_DISPUTE_DAYS_KEY = 'cabin_delivery_dispute_days';
export const CABIN_DESIGN_REMINDER_KEY = 'cabin_design_reminder_hours';
/** Seeded by migration 20261202110000_complete_commerce. */
export const CABIN_TENDER_SERVICE_SLUG = 'cabin-manufacturing';

/** Escrow auto-release: delivered, deposit held, customer confirmed ≥ window ago, no dispute. */
export function releaseDue(
  o: { status: string; depositStatus: string; customerConfirmedAt: Date | null; disputeOpenedAt: Date | null },
  windowDays: number,
  now: Date,
): boolean {
  if (o.status !== 'DELIVERED' || o.depositStatus !== 'CONFIRMED') return false;
  if (!o.customerConfirmedAt || o.disputeOpenedAt) return false;
  const days = Number.isFinite(windowDays) && windowDays >= 0 ? windowDays : 3;
  return now.getTime() - o.customerConfirmedAt.getTime() >= days * 86_400_000;
}

/** One reminder: a DRAFT design without an order, untouched for `hours`, never reminded. */
export function designReminderDue(
  d: { status: string; updatedAt: Date; reminderSentAt: Date | null; hasOrder: boolean },
  hours: number,
  now: Date,
): boolean {
  if (!(hours > 0)) return false;
  if (d.status !== 'DRAFT' || d.reminderSentAt || d.hasOrder) return false;
  return now.getTime() - d.updatedAt.getTime() >= hours * 3_600_000;
}

export interface ConversionInput {
  status: string;
  reminderSentAt: Date | null;
  cabinOrder: { status: string; depositStatus: string; total: unknown } | null;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

/** Designs → orders funnel. "funded" = deposit held or beyond; "delivered" = DELIVERED. */
export function conversionStats(designs: ConversionInput[]) {
  const total = designs.length;
  const ordered = designs.filter((d) => d.cabinOrder).length;
  const live = designs.filter((d) => d.cabinOrder && d.cabinOrder.status !== 'CANCELLED');
  const funded = live.filter((d) => ['CONFIRMED', 'SETTLED', 'WAIVED', 'NOT_REQUIRED'].includes(d.cabinOrder!.depositStatus)).length;
  const delivered = live.filter((d) => d.cabinOrder!.status === 'DELIVERED').length;
  const reminded = designs.filter((d) => d.reminderSentAt).length;
  const remindedThenOrdered = designs.filter((d) => d.reminderSentAt && d.cabinOrder).length;
  const orderValue = live.reduce((a, d) => a + (Number((d.cabinOrder!.total as any)?.toString?.() ?? d.cabinOrder!.total) || 0), 0);
  return {
    designs: total,
    ordered,
    funded,
    delivered,
    cancelled: ordered - live.length,
    abandoned: designs.filter((d) => !d.cabinOrder && d.status === 'DRAFT').length,
    reminded,
    remindedThenOrdered,
    conversionPct: pct(ordered, total),
    fundedPct: pct(funded, total),
    reminderConversionPct: pct(remindedThenOrdered, reminded),
    orderValue: Math.round(orderValue * 100) / 100,
  };
}
