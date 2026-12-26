import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { CalculatorPageContent } from "@/content/calculator/types";
import { headlineFloors, isReviewed, priceHeadline, type Headline } from "./headline";
import { emptyPriceList, priceListOf, type LiftPriceList } from "./price";
import { priceRows } from "./price-table";

type PublishedList = { enabled: false } | ({ enabled: true; updatedAt: string | null } & LiftPriceList);

/**
 * The owner's lift price list (backend/src/calculator): the calculator, the price tables and the titles all read it.
 * Without one, or when the server does not answer, a list with no price in it: the pages then ask for a quotation.
 */
export async function fetchPriceList(): Promise<{ list: LiftPriceList; updatedAt: string | null }> {
  try {
    const res = await fetchFromApi<PublishedList>("/client/calculator/price-list", undefined, { revalidate: 300 });
    if (res?.enabled) return { list: priceListOf(res), updatedAt: res.updatedAt };
  } catch {
    // Said by the pages themselves.
  }
  return { list: emptyPriceList(), updatedAt: null };
}

/** The page's title and description, with the figures of its own table while the list is freshly reviewed (headline.ts). */
export async function fetchHeadline(content: CalculatorPageContent): Promise<Headline> {
  const floors = headlineFloors(content);
  const { list, updatedAt } = floors ? await fetchPriceList() : { list: null, updatedAt: null };
  return priceHeadline(content, floors && list && isReviewed(updatedAt) ? priceRows(list, floors) : []);
}
