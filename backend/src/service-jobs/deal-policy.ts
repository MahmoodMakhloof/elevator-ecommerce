/**
 * Deal confirmation for service jobs («اتفقت مع مين؟ بكام؟»). About 24 h after
 * the customer first revealed a provider's contact (on a job, or from a profile),
 * we ask who they hired and for how much. The answer feeds the providers' trust
 * badges («صفقة مؤكدة») and the admin KPIs. Montra stays out of the deal.
 *
 * Same answer set as the open market's purchase confirmation, in services words:
 *   open market BOUGHT            → HIRED            (hired a provider I contacted here)
 *   open market BOUGHT_ELSEWHERE  → HIRED_ELSEWHERE  (hired someone outside Montra)
 *   NOT_YET                       → NOT_YET          (asked again later)
 *   NO_DEAL                       → NO_DEAL          (gave up / not needed)
 * Pure rules (no Nest/Prisma).
 */

import { DAY_MS } from './contract-policy';

export const SERVICE_DEAL_ANSWERS = ['HIRED', 'HIRED_ELSEWHERE', 'NOT_YET', 'NO_DEAL'] as const;
export type ServiceDealAnswer = (typeof SERVICE_DEAL_ANSWERS)[number];

/** First question this long after the first reveal. */
export const DEAL_ASK_DELAY_MS = DAY_MS;
/** NOT_YET → asked again after this. */
export const DEAL_REASK_MS = 3 * DAY_MS;
/** Never ask more than this many times per job / profile contact. */
export const DEAL_MAX_ASKS = 3;
/** Reveals older than this are not asked about (the customer forgot). */
export const DEAL_ASK_MAX_AGE_MS = 30 * DAY_MS;

export type DealProblem = 'ANSWER' | 'PROVIDER_REQUIRED' | 'PROVIDER_NOT_CONTACTED' | 'PRICE';

/**
 * Validates an answer. HIRED names one of the providers the customer revealed
 * (on that job or that profile); a price is optional but must be sane.
 */
export function dealAnswerProblem(
  input: { answer: string; providerId?: string | null; price?: number | null },
  revealedProviderIds: string[],
): DealProblem | null {
  if (!(SERVICE_DEAL_ANSWERS as readonly string[]).includes(input.answer)) return 'ANSWER';
  if (input.answer === 'HIRED') {
    if (!input.providerId) {
      if (revealedProviderIds.length !== 1) return 'PROVIDER_REQUIRED';
    } else if (!revealedProviderIds.includes(input.providerId)) return 'PROVIDER_NOT_CONTACTED';
  }
  if (input.price != null && (!Number.isFinite(input.price) || input.price < 0 || input.price > 100_000_000)) return 'PRICE';
  return null;
}

/** The provider an answer credits (HIRED with a single contacted provider may omit it). */
export function hiredProvider(input: { answer: string; providerId?: string | null }, revealedProviderIds: string[]): string | null {
  if (input.answer !== 'HIRED') return null;
  return input.providerId ?? (revealedProviderIds.length === 1 ? revealedProviderIds[0] : null);
}

/** The price is kept only when someone was hired. */
export function keptPrice(answer: string, price: number | null | undefined): number | null {
  return (answer === 'HIRED' || answer === 'HIRED_ELSEWHERE') && price != null && Number.isFinite(price) ? price : null;
}

/** When to ask next after an answer (null = done). */
export function nextAskAt(answer: ServiceDealAnswer, asks: number, now: Date): Date | null {
  if (answer !== 'NOT_YET' || asks >= DEAL_MAX_ASKS) return null;
  return new Date(now.getTime() + DEAL_REASK_MS);
}

/** Whether a pending deal row should be asked now. */
export function dealAskDue(d: { answer: string | null; nextAskAt: Date | null; asks: number }, now: Date): boolean {
  if (d.asks >= DEAL_MAX_ASKS) return false;
  if (d.answer && d.answer !== 'NOT_YET') return false;
  return !!d.nextAskAt && d.nextAskAt.getTime() <= now.getTime();
}

/** Admin KPIs over deal rows of a period. */
export function dealKpis(rows: Array<{ answer: string | null; asks: number; price: number | null; currency: string | null }>) {
  const asked = rows.filter((r) => r.asks > 0).length;
  const answered = rows.filter((r) => r.answer).length;
  const by: Record<ServiceDealAnswer, number> = { HIRED: 0, HIRED_ELSEWHERE: 0, NOT_YET: 0, NO_DEAL: 0 };
  const prices = new Map<string, number[]>();
  for (const r of rows) {
    if (r.answer && r.answer in by) by[r.answer as ServiceDealAnswer]++;
    if (r.answer === 'HIRED' && r.price != null && r.currency) {
      const list = prices.get(r.currency) ?? [];
      list.push(r.price);
      prices.set(r.currency, list);
    }
  }
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  return {
    asked,
    answered,
    answerRate: asked ? Math.round((answered / asked) * 100) : null,
    byAnswer: by,
    /** Hired through Montra ÷ final answers (HIRED + HIRED_ELSEWHERE + NO_DEAL). */
    hiredHereRate: by.HIRED + by.HIRED_ELSEWHERE + by.NO_DEAL ? Math.round((by.HIRED / (by.HIRED + by.HIRED_ELSEWHERE + by.NO_DEAL)) * 100) : null,
    medianPrice: [...prices.entries()].map(([currency, xs]) => ({ currency, median: median(xs), count: xs.length, total: xs.reduce((a, b) => a + b, 0) })),
  };
}
