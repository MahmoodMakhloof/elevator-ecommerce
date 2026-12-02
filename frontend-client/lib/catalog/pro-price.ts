import type { Item } from "@/lib/types";

/**
 * Verified pro price («سعر الفنيين» / «سعر الشركات», backend
 * pricing-engine/pro-discount.ts): pure helpers shared by the product cards,
 * the item page, the cart and checkout. The server is authoritative: these
 * only read what it returned (finalPrice = pro price, regularPrice = what
 * everyone else pays).
 */

export type ProDiscountType = "TECHNICIAN" | "COMPANY";

export interface ProInfo {
  regularPrice: number;
  type: ProDiscountType;
}

type Priced = Pick<Item, "finalPrice" | "regularPrice" | "proDiscountType">;

/** The pro info of a priced item, only when its price really is lower. */
export function proOf(x: Priced | null | undefined): ProInfo | null {
  if (!x?.proDiscountType || typeof x.regularPrice !== "number") return null;
  const price = Number(x.finalPrice) || 0;
  if (!(price > 0) || !(x.regularPrice > price)) return null;
  return { regularPrice: x.regularPrice, type: x.proDiscountType };
}

/** The item as a non-pro sees it: a pro price left over after sign-out is undone. */
export function withoutPro<T extends Priced>(item: T): T {
  const pro = proOf(item);
  if (!pro) return item;
  return { ...item, finalPrice: pro.regularPrice, regularPrice: undefined, proDiscountType: undefined };
}

/** Cart line → its pro info (unit regular price), from the last server check. */
export function cartLinePro(line: { price: number; item: Priced }): ProInfo | null {
  return proOf({ ...line.item, finalPrice: line.price });
}

/** Σ (regular − pro price) × quantity — the «وفّرت X» line in the totals. */
export function cartProSavings(lines: Array<{ price: number; quantity: number; item: Priced }>): number {
  return lines.reduce((sum, l) => {
    const pro = cartLinePro(l);
    return pro ? sum + (pro.regularPrice - l.price) * l.quantity : sum;
  }, 0);
}

/** The pro type the savings were made with (one account, one type). */
export function cartProType(lines: Array<{ price: number; item: Priced }>): ProDiscountType | null {
  for (const l of lines) {
    const pro = cartLinePro(l);
    if (pro) return pro.type;
  }
  return null;
}

/**
 * The price scope of the signed-in account: `${userId}:${proType}` for a
 * verified pro (proType is set only once verified), null for everyone else.
 * Every client-side pro price cache is keyed by it, so one account's prices
 * are never shown to another (or to a guest after sign-out).
 */
export function priceScopeOf(user: { id?: string; proType?: string | null } | null | undefined): string | null {
  if (!user?.id) return null;
  return user.proType === "TECHNICIAN" || user.proType === "COMPANY" ? `${user.id}:${user.proType}` : null;
}
