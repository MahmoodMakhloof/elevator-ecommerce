/**
 * «إجابات بانتظارك»: one list of every question Montra is waiting for the
 * customer to answer — deal confirmations (open market, service jobs and
 * profile contacts, used listings) and ratings (trader, provider, tender
 * winner). Both apps and the web show it as one inbox. Pure: unit-tested in
 * pending-answers.spec.ts; the service gathers the rows.
 */

export const PENDING_ANSWER_TYPES = [
  'MARKET_DEAL',
  'JOB_DEAL',
  'PROFILE_DEAL',
  'USED_DEAL',
  'RATE_TRADER',
  'RATE_PROVIDER',
  'RATE_TENDER',
] as const;
export type PendingAnswerType = (typeof PENDING_ANSWER_TYPES)[number];

export interface PendingAnswer {
  type: PendingAnswerType;
  /**
   * The id the answer endpoint takes: MARKET_DEAL request id (POST /market/requests/:id/deal),
   * JOB_DEAL job id (POST /service-jobs/:id/deal), PROFILE_DEAL and RATE_PROVIDER reveal id
   * (POST /providers/reveals/:id/deal | /review), USED_DEAL used reveal id (POST /used/reveals/:id/deal),
   * RATE_TRADER offer id (POST /market/offers/:id/review), RATE_TENDER tender id (POST /tenders/:id/review).
   */
  id: string;
  title: string;
  /** Web path of the page that answers it (the apps route by type + id). */
  link: string;
  /** When the question was asked (or became due); newest first. */
  dueAt: string;
  /** Extra ids the apps need (requestId of an offer, listingId of a used reveal…). */
  context?: Record<string, string>;
}

export const PENDING_ANSWERS_LIMIT = 50;

/** Newest first, one row per (type, id), capped. */
export function mergePendingAnswers(groups: PendingAnswer[][], limit = PENDING_ANSWERS_LIMIT): PendingAnswer[] {
  const seen = new Set<string>();
  const out: PendingAnswer[] = [];
  for (const row of groups.flat()) {
    const key = `${row.type}:${row.id}`;
    if (seen.has(key) || !row.id) continue;
    seen.add(key);
    out.push(row);
  }
  out.sort((a, b) => (a.dueAt < b.dueAt ? 1 : a.dueAt > b.dueAt ? -1 : 0));
  return out.slice(0, limit);
}

/** Counts per type (badges). */
export function countByType(rows: PendingAnswer[]): Record<PendingAnswerType, number> {
  const counts = Object.fromEntries(PENDING_ANSWER_TYPES.map((t) => [t, 0])) as Record<PendingAnswerType, number>;
  for (const r of rows) counts[r.type]++;
  return counts;
}
