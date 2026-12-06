/**
 * Support ticket helpers shared by the support pages.
 * Pure module (no React, no axios) so it is unit-testable with tsx.
 */

import type { SupportStatus, SupportTicket, SupportTicketMessage } from "./types/support";

/**
 * Category codes stored in SupportTicket.category (free text on the backend).
 * Stored as language-agnostic codes; labels live in t.support.categories.
 */
export const SUPPORT_CATEGORIES = [
  "orders",
  "payments",
  "listings",
  "cabin",
  "technical",
  "other",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export function isSupportCategory(value: unknown): value is SupportCategory {
  return typeof value === "string" && (SUPPORT_CATEGORIES as readonly string[]).includes(value);
}

export const SUPPORT_STATUSES: SupportStatus[] = ["OPEN", "PENDING", "RESOLVED", "CLOSED"];

/** Backend CreateTicketMessageDto: 1–5000 characters after trimming. */
export const MESSAGE_MAX_LENGTH = 5000;
export const SUBJECT_MAX_LENGTH = 150;

/** Photos on a new ticket (same cap as the business app). */
export const MAX_TICKET_PHOTOS = 4;
/** Mirrors backend/src/upload (UploadService): 5 MB, raster images only. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** SupportTicket.attachments: a JSON array string (or, on old rows, a single URL). Same as the app. */
export function parseAttachments(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    // not JSON: fall through
  }
  return /^https?:|^\//.test(raw) ? [raw] : [];
}

/** What the API stores: a JSON array string, or nothing when there are no photos. */
export function serializeAttachments(urls: readonly string[]): string | undefined {
  const clean = urls.filter((u) => typeof u === "string" && u.length > 0);
  return clean.length ? JSON.stringify(clean) : undefined;
}

/** Replies are refused once a ticket is CLOSED. */
export function canReply(status: string | null | undefined): boolean {
  return status !== "CLOSED";
}

export function matchesTicketSearch(
  ticket: Pick<SupportTicket, "title" | "message">,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    (ticket.title ?? "").toLowerCase().includes(q) ||
    (ticket.message ?? "").toLowerCase().includes(q)
  );
}

/** A message sent from this page that the server has not confirmed yet. */
export interface ThreadMessage extends SupportTicketMessage {
  pending?: boolean;
  failed?: boolean;
}

/**
 * Merge a fresh server thread with local optimistic messages: server rows win
 * (deduped by id), unconfirmed local rows stay at the end in send order.
 */
export function mergeThread(server: SupportTicketMessage[], local: ThreadMessage[]): ThreadMessage[] {
  const ids = new Set(server.map((m) => m.id));
  const sorted = [...server].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const stillLocal = local.filter((m) => (m.pending || m.failed) && !ids.has(m.id));
  return [...sorted, ...stillLocal];
}
