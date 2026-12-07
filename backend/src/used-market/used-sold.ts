/**
 * «مباع» details (year-1 data: sold? to whom? for how much?). Pure,
 * unit-tested in used-sold.spec.ts. Montra is not a party: the price is the
 * seller's own word and is never shown to other users.
 */
export interface SoldInput {
  soldPrice?: number | null;
  buyerRevealId?: string | null;
  soldOutside?: boolean | null;
}

export type SoldProblem = 'BOTH' | 'BUYER_NOT_REVEALED' | 'PRICE';

export function soldDetails(
  input: SoldInput,
  reveals: Array<{ id: string; buyerUserId: string }>,
  currencyDecimals = 2,
):
  | { ok: true; soldPrice: number | null; soldRevealId: string | null; soldBuyerUserId: string | null; soldOutside: boolean | null }
  | { ok: false; code: SoldProblem } {
  if (input.buyerRevealId && input.soldOutside) return { ok: false, code: 'BOTH' };
  let soldPrice: number | null = null;
  if (input.soldPrice !== undefined && input.soldPrice !== null) {
    const n = Number(input.soldPrice);
    if (!Number.isFinite(n) || n <= 0 || n > 1e12) return { ok: false, code: 'PRICE' };
    const f = 10 ** Math.max(0, Math.min(3, currencyDecimals));
    soldPrice = Math.round(n * f) / f;
  }
  if (input.buyerRevealId) {
    const r = reveals.find((x) => x.id === input.buyerRevealId);
    if (!r) return { ok: false, code: 'BUYER_NOT_REVEALED' };
    return { ok: true, soldPrice, soldRevealId: r.id, soldBuyerUserId: r.buyerUserId, soldOutside: false };
  }
  return { ok: true, soldPrice, soldRevealId: null, soldBuyerUserId: null, soldOutside: input.soldOutside ? true : null };
}
