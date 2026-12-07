/**
 * Copy for the v11 quote cart in the trader portal: a request that is part of
 * a customer's batch («ضمن طلب من N قطع»), its sibling parts and the catalog
 * card. Modern Standard Arabic plus English; Latin digits. Its own file so it
 * never collides with the message catalogs under ./messages.
 */
"use client";

import { useI18n } from "./context";

/** «قطعة» after «من» (genitive): قطعة واحدة، قطعتين، 3 قطع، 11 قطعة. */
function arPiecesGen(n: number): string {
  if (n === 1) return "قطعة واحدة";
  if (n === 2) return "قطعتين";
  const m = n % 100;
  if (m >= 3 && m <= 10) return `${n} قطع`;
  return `${n} قطعة`;
}

const ar = {
  inBatch: (n: number) => `ضمن طلب من ${arPiecesGen(n)}`,
  siblingsTitle: "قطع أخرى في الطلب نفسه",
  siblingsHint: "أرسلها العميل معًا. سعّر كل قطعة لتظهر عروضك له معًا.",
  qty: (n: number) => `الكمية ${n}`,
  catalog: "من كتالوج مونترا",
  catalogTitle: "القطعة المطلوبة",
  viewInStore: "اعرضها في المتجر",
  customerNote: "ملاحظة العميل",
};

type Dict = { [K in keyof typeof ar]: (typeof ar)[K] extends (n: number) => string ? (n: number) => string : string };

const en: Dict = {
  inBatch: (n) => `Part of a ${n}-part request`,
  siblingsTitle: "Other parts in the same request",
  siblingsHint: "The customer sent them together. Price each part so your offers show to them together.",
  qty: (n) => `Qty ${n}`,
  catalog: "From the Montra catalog",
  catalogTitle: "Requested part",
  viewInStore: "View in the store",
  customerNote: "Customer's note",
};

export const v11Copy = { ar, en };

export function useV11(): Dict & { ar: boolean } {
  const { locale } = useI18n();
  return { ...(locale === "en" ? en : (ar as Dict)), ar: locale !== "en" };
}
