/**
 * What a support ticket is about (backend/src/support/ticket-ref.ts): one of
 * my orders, part requests, technician jobs, tenders or cabin orders. A page
 * opens /support/new with ?refType=&refId=&refLabel= and the form sends
 * `ref { type, id }` with the ticket. Pure, unit-tested.
 */
export const TICKET_REF_TYPES = ["ORDER", "PART_REQUEST", "JOB", "TENDER", "CABIN_ORDER"] as const;
export type TicketRefType = (typeof TICKET_REF_TYPES)[number];
export interface TicketRef {
  type: TicketRefType;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The «تواصل مع الدعم» link of a record page. `label` is shown on the form (order number, reference). */
export function supportHref(type: TicketRefType, id: string, label?: string | null): string {
  const q = new URLSearchParams({ refType: type, refId: id });
  if (label) q.set("refLabel", label.slice(0, 80));
  return `/support/new?${q.toString()}`;
}

/** The ref in a /support/new query string, or null when missing or malformed. */
export function readSupportRef(search: string): (TicketRef & { label: string | null }) | null {
  const sp = new URLSearchParams(search);
  const type = sp.get("refType");
  const id = sp.get("refId");
  if (!type || !id || !(TICKET_REF_TYPES as readonly string[]).includes(type) || !UUID.test(id)) return null;
  return { type: type as TicketRefType, id, label: sp.get("refLabel") };
}

/** The ticket category a ref suggests (the form's existing categories). */
export function refCategory(type: TicketRefType): string {
  return type === "ORDER" || type === "CABIN_ORDER" ? "Order Issue" : "Other";
}
