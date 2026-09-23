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
