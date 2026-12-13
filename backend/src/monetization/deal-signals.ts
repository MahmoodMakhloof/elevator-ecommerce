/**
 * Deal-confirmation signal quality (audit B-4): a confirmed deal is the
 * customer's own answer «اشتريت؟ من مين؟ بكام؟» and customers rarely answer.
 * This keeps three things apart and never adds them silently:
 *
 *  - SELF-REPORTED: the customer says they bought (market_deals BOUGHT, not a
 *    Montra concierge deal). The lower bound.
 *  - CORROBORATED: the same deal also has the trader's own «تمت» (SOLD).
 *  - INFERRED: the trader says SOLD but the customer never answered BOUGHT.
 *    A second signal, not a confirmation.
 *
 * Pure counting here; the three queries live in monetization.service.ts.
 */
export interface DealSignalCounts {
  /** Customer BOUGHT answers (open market), concierge deals excluded. */
  selfReported: number;
  selfReportedWithAmount: number;
  /** Self-reported AND the trader reported SOLD on the same offer. */
  corroborated: number;
  /** Self-reported but the trader said NOT_SOLD. */
  disputed: number;
  /** Trader said SOLD, no customer BOUGHT for that trader. */
  inferredTraderOnly: number;
  /** Montra-fulfilled (concierge) deals: neither self-reported nor inferred. */
  montraFulfilled: number;
  /** Contact reveals in the window. */
  reveals: number;
  /** Reveals with no customer answer and no trader report. */
  revealsNoSignal: number;
}

export interface DealSignalSummary extends DealSignalCounts {
  /** Customer-only answers (no trader report either way). */
  selfOnly: number;
  /** Lower bound of real deals: what customers confirmed. */
  lowerBound: number;
  /** Upper bound if every inferred deal were real. Never presented as confirmed. */
  upperBound: number;
  /** selfReported / reveals, null when there are no reveals. */
  answerRatePct: number | null;
  /** corroborated / selfReported. */
  corroboratedPct: number | null;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function summarizeDealSignals(c: DealSignalCounts): DealSignalSummary {
  const selfOnly = Math.max(0, c.selfReported - c.corroborated - c.disputed);
  return {
    ...c,
    selfOnly,
    lowerBound: c.selfReported,
    upperBound: c.selfReported + c.inferredTraderOnly,
    answerRatePct: pct(c.selfReported, c.reveals),
    corroboratedPct: pct(c.corroborated, c.selfReported),
  };
}
