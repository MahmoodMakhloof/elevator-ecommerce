/**
 * Fault-code page → open-market part request (growth item 3, docs/FAULT_CODES.md).
 *
 * «اطلب القطعة» on /fault-codes/<brand>/<model>/<code> opens /market prefilled
 * with the part (a related catalog part or category when the code has one), the
 * control/inverter brand, and a note naming the model, version and code, so the
 * trader knows exactly which board it is for. The customer can still edit all of
 * it: the code page links to parts, it does not lock a catalog item.
 */

export interface FaultPrefill {
  title: string;
  brand: string;
  categoryId: string;
  description: string;
}

const ID = /^[A-Za-z0-9-]{1,64}$/;
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export interface FaultRequestInput {
  brand: string;
  model: string;
  version?: string | null;
  /** The board as people say it («كارت كاس KAS»); defaults to brand + model + version. */
  board?: string | null;
  code: string;
  /** The part to ask for (a related item or category name); defaults to the board itself. */
  part?: string | null;
  categoryId?: string | null;
  locale?: "ar" | "en";
}

/** The note sent with the request: model, version and the code on the display. */
export function faultRequestNote(i: FaultRequestInput): string {
  const board = i.board?.trim() || [i.brand, i.model, i.version].filter((x) => x && String(x).trim()).join(" ");
  return i.locale === "en"
    ? `For ${board}. Fault code shown: ${i.code}.`
    : `للكنترول/الانفرتر: ${board}. كود العطل الظاهر: ${i.code}.`;
}

/** `/market?from=fault&…` */
export function faultRequestHref(i: FaultRequestInput): string {
  const board = i.board?.trim() || [i.brand, i.model].filter(Boolean).join(" ");
  const title = clip(i.part || (i.locale === "en" ? `Part for ${board}` : `قطعة لـ ${board}`), 200);
  const q = new URLSearchParams({ from: "fault", title });
  if (i.brand) q.set("brand", clip(i.brand, 100));
  if (i.categoryId && ID.test(i.categoryId)) q.set("categoryId", i.categoryId);
  q.set("note", clip(faultRequestNote(i), 500));
  return `/market?${q.toString()}`;
}

/** The fault prefill in a /market query string (null unless from=fault with a title). */
export function readFaultPrefill(search: string | URLSearchParams): FaultPrefill | null {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  if (q.get("from") !== "fault") return null;
  const title = clip(q.get("title"), 200);
  if (!title) return null;
  const categoryId = clip(q.get("categoryId"), 64);
  return {
    title,
    brand: clip(q.get("brand"), 100),
    categoryId: ID.test(categoryId) ? categoryId : "",
    description: clip(q.get("note"), 500),
  };
}
