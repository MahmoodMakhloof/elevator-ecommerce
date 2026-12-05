/**
 * «الصندوق» logic shared by the portal inbox page, kept in step with the business app
 * (mobile/apps/business/src/features/business/{inboxItems,inboxView}.ts):
 *  - which chips show and their counts (GET /business/home `filters`, docs/API_V2.md §5);
 *  - what each row asks of the user, from the item's real status (same tags as the app);
 *  - page-based paging helpers (append page n, merge a polled page 1 without jumping).
 * Pure: unit-tested in __tests__/inbox.test.ts.
 */
import type { BusinessHome, InboxBucket, InboxItem, InboxKind } from "./types/business";

/** 'PART_REQUEST' is the «ينتظر سعرك» chip: unpriced quote requests only (status NEW). */
export type InboxFilter = "all" | InboxKind;

/** The /business/home chip behind each kind; null there = the business has no such capability. */
export const HOME_FILTER: Record<InboxKind, keyof BusinessHome["filters"]> = {
  PART_REQUEST: "awaitingPrice",
  PART_ORDER: "storeOrders",
  CABIN_ORDER: "cabinOrders",
  TENDER: "tenders",
};

/** Chips to show: the role's kinds, minus those /business/home reports as null. */
export function visibleKinds(candidates: readonly InboxKind[], home: BusinessHome | null): InboxKind[] {
  if (!home) return [...candidates];
  return candidates.filter((k) => {
    const n = home.filters[HOME_FILTER[k]];
    return n !== null && n !== undefined;
  });
}

/**
 * Chip counts. With /business/home: its `filters` (open work = NEW + ACTIVE; «ينتظر سعرك» = NEW).
 * Older servers: per-kind NEW / ACTIVE totals, combined the same way.
 */
export function chipCounts(
  kinds: readonly InboxKind[],
  home: BusinessHome | null,
  fallback?: Partial<Record<InboxKind, { NEW: number; ACTIVE: number }>>,
): { all: number; byKind: Partial<Record<InboxKind, number>> } {
  const byKind: Partial<Record<InboxKind, number>> = {};
  if (home) {
    for (const k of kinds) {
      const n = home.filters[HOME_FILTER[k]];
      if (n !== null && n !== undefined) byKind[k] = n;
    }
    return { all: home.filters.all, byKind };
  }
  let all = 0;
  for (const k of kinds) {
    const c = fallback?.[k];
    if (!c) continue;
    byKind[k] = k === "PART_REQUEST" ? c.NEW : c.NEW + c.ACTIVE;
    all += c.NEW + c.ACTIVE;
  }
  return { all, byKind };
}

/** «قيد التنفيذ» is listed under every chip except «ينتظر سعرك» (priced requests show under «الكل»). */
export function listsActive(filter: InboxFilter): boolean {
  return filter !== "PART_REQUEST";
}

export type InboxAction = "price" | "accept" | "ship" | "confirmDelivery" | "updateStatus";
export type InboxTone = "new" | "active" | "done" | "closed";

const SHIP = ["ASSIGNED", "ACCEPTED", "RE_SCHEDULED"];

/** What the row asks of the user, from the source's real status (as the app's serverAction). */
export function inboxAction(item: Pick<InboxItem, "kind" | "bucket" | "status">): InboxAction | null {
  switch (item.kind) {
    case "PART_REQUEST":
      return item.bucket === "NEW" ? "price" : null;
    case "PART_ORDER":
      if (SHIP.includes(item.status)) return "ship";
      return item.status === "SHIPPED" ? "confirmDelivery" : null;
    case "CABIN_ORDER":
      if (item.bucket === "NEW") return "accept";
      if (item.bucket !== "ACTIVE") return null;
      if (item.status === "PROCESSING") return "ship";
      if (item.status === "SHIPPED") return "confirmDelivery";
      return "updateStatus";
    case "TENDER":
      return item.status === "OPEN" ? "price" : null;
    default:
      return null;
  }
}

const BUCKET_TONE: Record<InboxBucket, InboxTone> = { NEW: "new", ACTIVE: "active", DONE: "done", CLOSED: "closed" };

/**
 * The row's tag: the action when there is one, else the bucket; «أرسلت عرضك» when my offer
 * on a quote request is active. Tone: an action on a NEW item = «new» (ink), else the bucket's.
 */
export function inboxTag(
  item: Pick<InboxItem, "kind" | "bucket" | "status">,
  myOfferActive = false,
): { key: InboxAction | "offerSent" | InboxBucket; tone: InboxTone } {
  if (item.kind === "PART_REQUEST" && myOfferActive) return { key: "offerSent", tone: "active" };
  const action = inboxAction(item);
  if (action) return { key: action, tone: item.bucket === "NEW" ? "new" : BUCKET_TONE[item.bucket] };
  return { key: item.bucket, tone: BUCKET_TONE[item.bucket] };
}

/** Append the next page (ids already shown are skipped). */
export function appendPage<T extends { id: string }>(prev: readonly T[], next: readonly T[]): T[] {
  const seen = new Set(prev.map((i) => i.id));
  return [...prev, ...next.filter((i) => !seen.has(i.id))];
}

/** A polled page 1 replaces the head of the list; later pages stay (no jump, no refetch of everything). */
export function mergeFirstPage<T extends { id: string }>(prev: readonly T[] | null, fresh: readonly T[], pageSize: number): T[] {
  if (!prev) return [...fresh];
  const ids = new Set(fresh.map((i) => i.id));
  const tail = prev.slice(pageSize).filter((i) => !ids.has(i.id));
  return [...fresh, ...tail];
}
