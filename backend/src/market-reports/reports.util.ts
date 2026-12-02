/** Pure rules of market reports (no Nest/Prisma imports: unit-testable). */

export type ReportTargetType = 'OFFER' | 'TRADER' | 'REQUEST' | 'CUSTOMER';

/** Customers report offers and traders; traders report requests and customers. */
export function reporterSide(target: ReportTargetType): 'CUSTOMER' | 'TRADER' {
  return target === 'OFFER' || target === 'TRADER' ? 'CUSTOMER' : 'TRADER';
}

/** What "hide content" hides for a report, or null when there is nothing to hide. */
export function hideTargetFor(r: {
  targetType: ReportTargetType;
  offerId: string | null;
  requestId: string | null;
}): { kind: 'offer' | 'request'; id: string } | null {
  if ((r.targetType === 'OFFER' || r.targetType === 'TRADER') && r.offerId) return { kind: 'offer', id: r.offerId };
  if ((r.targetType === 'REQUEST' || r.targetType === 'CUSTOMER') && r.requestId) return { kind: 'request', id: r.requestId };
  return null;
}

/** Reports one account may file per rolling day (stops report-bombing): admin setting moderation.reportsPerDay (default 20). */
export const REPORTS_PER_DAY_KEY = 'moderation.reportsPerDay';

/** Moderation reason recorded when content is hidden from a report. */
export function moderationReason(reason: string, note?: string | null): string {
  return (note?.trim() || `report: ${reason}`).slice(0, 500);
}
