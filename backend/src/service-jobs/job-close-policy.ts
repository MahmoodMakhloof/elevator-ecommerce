import { CONTRACT_LIMITS } from './contract-policy';

/**
 * «اطلب فني» close / cancel extras and maintenance-contract offers. Pure,
 * unit-tested in job-close-policy.spec.ts.
 */

/** Service category slugs whose offers may carry maintenance-contract terms. */
export const CONTRACT_CATEGORY_SLUGS = ['maintenance'] as const;

export function isContractCategory(slug: string | null | undefined): boolean {
  const s = String(slug ?? '').toLowerCase();
  return (CONTRACT_CATEGORY_SLUGS as readonly string[]).includes(s) || s.startsWith('maintenance-');
}

export interface ContractOfferInput {
  monthlyPrice?: number | null;
  visitsPerMonth?: number | null;
  months?: number | null;
}

export type ContractOfferProblem = 'NOT_MAINTENANCE' | 'INCOMPLETE' | 'TERMS';

/**
 * Contract terms on a provider offer: none at all (a plain visit offer), or all
 * three on a maintenance job, within the contract limits.
 */
export function contractOfferProblem(input: ContractOfferInput, categorySlug: string | null | undefined): ContractOfferProblem | null {
  const given = [input.monthlyPrice, input.visitsPerMonth, input.months].filter((v) => v !== undefined && v !== null);
  if (given.length === 0) return null;
  if (!isContractCategory(categorySlug)) return 'NOT_MAINTENANCE';
  if (given.length !== 3) return 'INCOMPLETE';
  const L = CONTRACT_LIMITS;
  const price = Number(input.monthlyPrice);
  if (!Number.isFinite(price) || price <= 0 || price > 100_000_000) return 'TERMS';
  if (!Number.isInteger(input.visitsPerMonth) || input.visitsPerMonth! < L.visitsPerMonthMin || input.visitsPerMonth! > L.visitsPerMonthMax) return 'TERMS';
  if (!Number.isInteger(input.months) || input.months! < L.monthsMin || input.months! > L.monthsMax) return 'TERMS';
  return null;
}

export function hasContractTerms(o: ContractOfferInput): boolean {
  return o.monthlyPrice != null && o.visitsPerMonth != null && o.months != null;
}

export interface CloseDealInput {
  /** A provider who sent an offer on this job. */
  providerId?: string | null;
  /** Hired someone outside Montra. */
  outside?: boolean | null;
  price?: number | null;
}

export type CloseDealProblem = 'BOTH' | 'PROVIDER_NOT_OFFERED' | 'PRICE';

/** The deal answer given when closing a job: HIRED (an offering provider) or HIRED_ELSEWHERE (outside). */
export function closeDealAnswer(
  input: CloseDealInput | null | undefined,
  offeringProviderIds: string[],
): { ok: true; answer: 'HIRED' | 'HIRED_ELSEWHERE' | null; providerId: string | null; price: number | null } | { ok: false; code: CloseDealProblem } {
  if (!input || (!input.providerId && !input.outside)) return { ok: true, answer: null, providerId: null, price: null };
  if (input.providerId && input.outside) return { ok: false, code: 'BOTH' };
  let price: number | null = null;
  if (input.price !== undefined && input.price !== null) {
    const n = Number(input.price);
    if (!Number.isFinite(n) || n <= 0 || n > 1e12) return { ok: false, code: 'PRICE' };
    price = n;
  }
  if (input.providerId) {
    if (!offeringProviderIds.includes(input.providerId)) return { ok: false, code: 'PROVIDER_NOT_OFFERED' };
    return { ok: true, answer: 'HIRED', providerId: input.providerId, price };
  }
  return { ok: true, answer: 'HIRED_ELSEWHERE', providerId: null, price };
}
