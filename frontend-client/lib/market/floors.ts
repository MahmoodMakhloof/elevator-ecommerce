/**
 * Open-market journey as «floors» (docs/DESIGN_SYSTEM.md, FloorIndicator):
 * الطلب · العروض · التواصل · الصفقة · التقييم.
 *
 * `current` is the index of the floor that is waiting for something now
 * (amber). Floors before it are done (blue); after it, upcoming (grey).
 * `current === 5` means every floor is done.
 */
import type { MarketDeal, PartOffer, PartRequestStatus } from "./types";

export const MARKET_FLOORS = [
  { key: "request", ar: "الطلب", en: "Request" },
  { key: "offers", ar: "العروض", en: "Offers" },
  { key: "contact", ar: "التواصل", en: "Contact" },
  { key: "deal", ar: "الصفقة", en: "Deal" },
  { key: "rating", ar: "التقييم", en: "Rating" },
] as const;

export type MarketFloorKey = (typeof MARKET_FLOORS)[number]["key"];

export const FLOOR = { request: 0, offers: 1, contact: 2, deal: 3, rating: 4, done: 5 } as const;

export interface FloorInput {
  status: PartRequestStatus;
  offers: Array<Pick<PartOffer, "contacted" | "myReview">>;
  deal?: Pick<MarketDeal, "outcome"> | null;
}

/** Where a request stands, from the fields the customer API already returns. */
export function marketFloor(req: FloorInput): number {
  const contacted = req.offers.filter((o) => o.contacted);
  const rated = req.offers.some((o) => !!o.myReview);
  const outcome = req.deal?.outcome ?? null;

  if (rated) return FLOOR.done;
  if (outcome === "BOUGHT") return FLOOR.rating;
  // Bought elsewhere / gave up: the journey ends at the deal floor.
  if (outcome === "BOUGHT_ELSEWHERE" || outcome === "GAVE_UP") return FLOOR.done;
  if (contacted.length > 0) return FLOOR.deal;
  // No offers yet, or offers to compare: the offers floor is waiting.
  return FLOOR.offers;
}

/** Arabic-Indic digits for counts/floors in Arabic UI (prices stay Western). */
export function localDigits(n: number | string, ar: boolean): string {
  const s = String(n);
  return ar ? s.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d))) : s;
}
