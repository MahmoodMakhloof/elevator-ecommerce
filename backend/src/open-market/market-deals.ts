/**
 * Deal confirmation («اشتريت؟ من مين؟ بكام تقريبًا؟»). Montra is not a party to
 * the deal, so after a contact reveal the buyer is asked what happened: the
 * answers feed GMV / conversion KPIs, the trader's «صفقة مؤكدة» history and
 * the rating badge. Pure functions (no Nest/Prisma), unit-tested in
 * market-deals.spec.ts. See docs/OPEN_MARKET.md «Deal confirmation».
 */

export const DEAL_OUTCOMES = ['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'] as const;
export type DealOutcome = (typeof DEAL_OUTCOMES)[number];

/** First question this long after the first contact reveal. */
export const DEAL_ASK_DELAY_MS = 24 * 3_600_000;
/** The trader is asked «هل تمت الصفقة؟» (and may answer) this long after a customer revealed their contact. */
export const TRADER_DEAL_ASK_MS = 48 * 3_600_000;

/** The reveal fields that hold the trader's own «هل تمت الصفقة؟» answer (OpenMarketService.reportTraderDeal). */
export const TRADER_DEAL_REPORT_SELECT = { traderOutcome: true, traderAmount: true, traderReportedAt: true } as const;

export interface TraderDealReport {
  outcome: 'SOLD' | 'NOT_SOLD';
  amount: number | null;
  currency: string | null;
  reportedAt: Date;
}

/**
 * The trader's earlier answer as the trader's request list / detail show it
 * («تم الإبلاغ» instead of asking again), from the offer's earliest reveal
 * (the row reportTraderDeal writes). Null when not answered yet.
 */
export function traderDealReport(
  reveal: { traderOutcome?: string | null; traderAmount?: unknown; traderReportedAt?: Date | null } | null | undefined,
  currency: string | null | undefined,
): TraderDealReport | null {
  const outcome = reveal?.traderOutcome;
  if (!reveal?.traderReportedAt || (outcome !== 'SOLD' && outcome !== 'NOT_SOLD')) return null;
  const raw = reveal.traderAmount;
  const amount = raw === null || raw === undefined ? null : Number(String(raw));
  return {
    outcome: outcome as TraderDealReport['outcome'],
    amount: outcome === 'SOLD' && amount !== null && Number.isFinite(amount) ? amount : null,
    currency: currency ?? null,
    reportedAt: reveal.traderReportedAt,
  };
}
/** At most this many prompts per request / per used reveal (after the reveal, then at close/expiry or «مباع»). */
export const DEAL_MAX_ASKS = 2;

/**
 * Answers allowed when the customer never revealed a trader's contact on the
 * request (the request ended without a reveal): they cannot have bought on Montra.
 */
export const NO_REVEAL_OUTCOMES: readonly DealOutcome[] = ['BOUGHT_ELSEWHERE', 'GAVE_UP', 'NOT_YET'];

/** A request that ended without offers is asked this long after it ended (the «repost?» notice goes first). */
export const NO_OFFERS_ASK_DELAY_MS = 24 * 3_600_000;
/** Requests that ended longer ago than this without a reveal are never asked (no backlog blast). */
export const NO_REVEAL_ASK_WINDOW_MS = 7 * 86_400_000;

/** An answer that ends the questions (NOT_YET keeps the card open). */
export function isFinalOutcome(o: DealOutcome | string | null | undefined): boolean {
  return o === 'BOUGHT' || o === 'BOUGHT_ELSEWHERE' || o === 'GAVE_UP';
}

export interface DealPromptInput {
  /** First contact reveal on the request (null: nobody revealed → asked once, when it ends). */
  firstRevealAt: Date | null;
  /** The request received at least one offer (no reveal + no offers: asked a day after it ended). Default true. */
  hasOffers?: boolean;
  /** OPEN | CLOSED | EXPIRED | CANCELLED (an open request past expiresAt counts as ended). */
  status: string;
  expiresAt: Date;
  closedAt: Date | null;
  dealAskCount: number;
  dealAskedAt: Date | null;
  /** The current answer, if any. */
  outcome: DealOutcome | null;
}

/** When the request stopped taking offers (null while open). */
export function endedAt(i: Pick<DealPromptInput, 'status' | 'expiresAt' | 'closedAt'>, now: Date): Date | null {
  if (i.status === 'OPEN') return i.expiresAt <= now ? i.expiresAt : null;
  return i.closedAt ?? i.expiresAt;
}

/**
 * Whether the scheduler should ask now (push + in-app notice):
 *  - 1st ask: 24 h after the first reveal, or as soon as the request ends (whichever comes first);
 *  - 2nd ask: when the request ends after the 1st ask and the answer is still missing or NOT_YET;
 *  - never after a final answer, never more than DEAL_MAX_ASKS times. CANCELLED requests are not asked.
 */
export function dealPromptDue(i: DealPromptInput, now: Date): boolean {
  if (isFinalOutcome(i.outcome) || i.status === 'CANCELLED') return false;
  if (i.dealAskCount >= DEAL_MAX_ASKS) return false;
  const ended = endedAt(i, now);
  if (!i.firstRevealAt) {
    // Every ended request is asked once («اشتريت؟ من مين؟ بكام؟»), even without a reveal.
    if (i.dealAskCount > 0 || i.outcome || !ended) return false;
    const since = now.getTime() - ended.getTime();
    const wait = i.hasOffers === false ? NO_OFFERS_ASK_DELAY_MS : 0;
    return since >= wait && since <= NO_REVEAL_ASK_WINDOW_MS + wait;
  }
  if (i.dealAskCount === 0) {
    return now.getTime() - i.firstRevealAt.getTime() >= DEAL_ASK_DELAY_MS || (!!ended && ended >= i.firstRevealAt);
  }
  return !!ended && !!i.dealAskedAt && ended > i.dealAskedAt;
}

/** Whether the request page shows the «اشتريت؟» card (any time after a reveal until a final answer). */
export function showDealCard(
  i: Pick<DealPromptInput, 'firstRevealAt' | 'outcome' | 'status' | 'dealAskCount'> & Partial<Pick<DealPromptInput, 'expiresAt' | 'closedAt'>>,
  now: Date,
): boolean {
  if (isFinalOutcome(i.outcome) || i.status === 'CANCELLED') return false;
  if (!i.firstRevealAt) {
    // No reveal: the card (limited to NO_REVEAL_OUTCOMES) once the request has ended.
    if (i.status === 'CLOSED' || i.status === 'EXPIRED') return true;
    return i.status === 'OPEN' && !!i.expiresAt && i.expiresAt <= now;
  }
  // Right after the reveal the customer is still talking to the trader: wait for the first ask (or an hour).
  return i.dealAskCount > 0 || i.status !== 'OPEN' || now.getTime() - i.firstRevealAt.getTime() >= 3_600_000;
}

export interface DealAnswerInput {
  outcome: string;
  /** BOUGHT: the trader the customer bought from (open market). */
  traderId?: string | null;
  amount?: number | string | null;
  /** BOUGHT_ELSEWHERE: free text, who they bought from (a shop, a person); optional. */
  sellerName?: string | null;
}

export type DealAnswerError = 'UNKNOWN_OUTCOME' | 'TRADER_REQUIRED' | 'TRADER_NOT_REVEALED' | 'BAD_AMOUNT' | 'NO_REVEAL_OUTCOME';

export const SELLER_NAME_MAX = 150;

/**
 * Checks an open-market answer. BOUGHT needs one of the traders whose contact
 * the customer revealed; the amount is optional (BOUGHT / BOUGHT_ELSEWHERE),
 * rounded to the currency's minor units, and must be > 0 when given.
 */
export function cleanDealAnswer(
  input: DealAnswerInput,
  revealedTraderIds: string[],
  currencyDecimals = 2,
  opts: { requireTrader?: boolean; noReveal?: boolean } = { requireTrader: true },
):
  | { ok: true; outcome: DealOutcome; traderId: string | null; amount: number | null; sellerName: string | null }
  | { ok: false; code: DealAnswerError } {
  const outcome = String(input.outcome ?? '').toUpperCase() as DealOutcome;
  if (!(DEAL_OUTCOMES as readonly string[]).includes(outcome)) return { ok: false, code: 'UNKNOWN_OUTCOME' };
  // Nobody's contact was revealed: they cannot have bought from a Montra trader.
  if (opts.noReveal && !NO_REVEAL_OUTCOMES.includes(outcome)) return { ok: false, code: 'NO_REVEAL_OUTCOME' };
  let traderId: string | null = null;
  if (outcome === 'BOUGHT' && opts.requireTrader !== false) {
    traderId = input.traderId ? String(input.traderId) : revealedTraderIds.length === 1 ? revealedTraderIds[0] : null;
    if (!traderId) return { ok: false, code: 'TRADER_REQUIRED' };
    if (!revealedTraderIds.includes(traderId)) return { ok: false, code: 'TRADER_NOT_REVEALED' };
  }
  let amount: number | null = null;
  const raw = input.amount;
  if (raw !== undefined && raw !== null && String(raw).trim() !== '' && (outcome === 'BOUGHT' || outcome === 'BOUGHT_ELSEWHERE')) {
    const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[,\s]/g, ''));
    if (!Number.isFinite(n) || n <= 0 || n > 1e12) return { ok: false, code: 'BAD_AMOUNT' };
    const f = 10 ** Math.max(0, Math.min(3, currencyDecimals));
    amount = Math.round(n * f) / f;
    if (amount <= 0) return { ok: false, code: 'BAD_AMOUNT' };
  }
  let sellerName: string | null = null;
  if (outcome === 'BOUGHT_ELSEWHERE' && typeof input.sellerName === 'string') {
    const v = input.sellerName.replace(/\s+/g, ' ').trim().slice(0, SELLER_NAME_MAX);
    sellerName = v || null;
  }
  return { ok: true, outcome, traderId, amount, sellerName };
}

// ── used market ─────────────────────────────────────────────────────────────

export interface UsedDealPromptInput {
  revealedAt: Date;
  dealAskCount: number;
  dealAskedAt: Date | null;
  /** The seller marked the listing «مباع». */
  soldAt: Date | null;
  outcome: DealOutcome | null;
}

/** 1st ask 24 h after the reveal (or as soon as the seller marks it sold); 2nd ask when it is marked sold later. */
export function usedDealPromptDue(i: UsedDealPromptInput, now: Date): boolean {
  if (isFinalOutcome(i.outcome) || i.dealAskCount >= DEAL_MAX_ASKS) return false;
  const soldAfterReveal = !!i.soldAt && i.soldAt >= i.revealedAt;
  if (i.dealAskCount === 0) return now.getTime() - i.revealedAt.getTime() >= DEAL_ASK_DELAY_MS || soldAfterReveal;
  return soldAfterReveal && !!i.dealAskedAt && i.soldAt! > i.dealAskedAt;
}

// ── KPIs ────────────────────────────────────────────────────────────────────

export interface DealRow {
  outcome: DealOutcome;
  amount: number | null;
  currency: string | null;
}

/**
 * GMV (self-reported amounts of BOUGHT deals, per currency), counts per
 * outcome and conversion: bought on Montra ÷ answers, and ÷ requests (or
 * listings) with a reveal when `withReveal` is given.
 */
export function dealKpis(rows: DealRow[], withReveal?: number) {
  const byOutcome: Record<DealOutcome, number> = { BOUGHT: 0, NOT_YET: 0, BOUGHT_ELSEWHERE: 0, GAVE_UP: 0 };
  const gmv = new Map<string, { amount: number; deals: number; withAmount: number }>();
  for (const r of rows) {
    byOutcome[r.outcome] = (byOutcome[r.outcome] ?? 0) + 1;
    if (r.outcome !== 'BOUGHT') continue;
    const cur = r.currency ?? '—';
    const g = gmv.get(cur) ?? { amount: 0, deals: 0, withAmount: 0 };
    g.deals++;
    if (r.amount != null && Number.isFinite(r.amount)) {
      g.amount += r.amount;
      g.withAmount++;
    }
    gmv.set(cur, g);
  }
  const answered = rows.length;
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  return {
    answered,
    byOutcome,
    /** Bought from a Montra trader/seller ÷ all answers, %. */
    conversionPct: pct(byOutcome.BOUGHT, answered),
    /** Bought from a Montra trader/seller ÷ requests with a reveal, %. */
    conversionOfRevealedPct: withReveal === undefined ? null : pct(byOutcome.BOUGHT, withReveal),
    /** Answer rate: answers ÷ requests with a reveal, %. */
    answerRatePct: withReveal === undefined ? null : pct(answered, withReveal),
    gmv: [...gmv.entries()]
      .map(([currency, g]) => ({ currency, amount: Math.round(g.amount * 1000) / 1000, deals: g.deals, withAmount: g.withAmount }))
      .sort((a, b) => b.deals - a.deals),
  };
}
