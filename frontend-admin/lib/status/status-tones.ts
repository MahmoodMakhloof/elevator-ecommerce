/**
 * One status→tone map for the whole admin (replaces per-page colour maps).
 *   success → done / paid / approved / live
 *   warning → NEEDS ADMIN ACTION (pending, receipt submitted, under review)
 *   info    → in progress / informational
 *   danger  → failed / rejected / overdue / blocked
 *   neutral → cancelled / closed / archived / not applicable
 */
export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export const STATUS_TONES: Record<string, Tone> = {
  // success
  ACCEPTED: "success", ACTIVE: "success", APPROVED: "success", CASH_RECEIVED: "success",
  COMPLETED: "success", CONFIRMED: "success", DELIVERED: "success", DONE: "success",
  MERGED: "success", PAID: "success", PUBLISHED: "success", REVIEWED: "success", RESOLVED: "success",
  SENT: "success", SETTLED: "success", ORDERED: "success", NORMAL: "success",
  // warning — admin must act
  PENDING: "warning", PENDING_CONFIRMATION: "warning", PENDING_PAYMENT: "warning",
  PENDING_QUOTES: "warning", PENDING_REVIEW: "warning", RECEIPT_SUBMITTED: "warning",
  REQUESTED: "warning", UNDER_REVIEW: "warning", SUBMITTED: "warning", OPEN: "warning",
  UNPAID: "warning", WARNING: "warning", RE_SCHEDULED: "warning", ACCRUED: "warning",
  AWAITING_REVIEW: "warning", REFUND_DUE: "warning", NEW: "warning",
  // info — in progress
  PROCESSING: "info", PREPARING: "info", SHIPPED: "info", ASSIGNED: "info", IN_PROGRESS: "info",
  SCHEDULED: "info", INSPECTED: "info", QUOTED: "info", ISSUED: "info", INVOICED: "info",
  QUEUED: "info", RECEIVED: "info", PAUSED: "info", CONTACTED: "info",
  INVITED: "info",
  // danger
  FAILED: "danger", DELIVERY_FAILED: "danger", REJECTED: "danger", OVERDUE: "danger",
  BLOCKED: "danger", FORFEITED: "danger", MISSED: "danger", DECLINED: "danger",
  TIMEOUT: "danger", EXPIRED: "danger",
  // neutral
  CANCELLED: "neutral", CLOSED: "neutral", VOID: "neutral", WAIVED: "neutral",
  REVERSED: "neutral", REFUNDED: "neutral", SUPERSEDED: "neutral", SKIPPED: "neutral",
  NOT_REQUIRED: "neutral", NOT_DUE: "neutral", DRAFT: "neutral", INACTIVE: "neutral",
  RETAINED: "neutral", NO_FUNDS_RECEIVED: "neutral",
  REMOVED: "neutral",
  // Open market: withdrawn offers, dismissed reports.
  WITHDRAWN: "neutral", DISMISSED: "neutral",
  // Tenders, service contracts/visits, used market.
  AWARDED: "success", JOINED: "success", SOLD: "success",
  PROPOSED: "info", RESERVED: "info",
  LOGGED: "warning",
  DISPUTED: "danger",
  EXPIRED_NO_BIDS: "neutral",
  // Concierge: find-a-supplier tasks and Montra fulfilment.
  TRADER_ADDED: "success", PENDING_PICKUP: "warning", PICKED_UP: "info", NONE: "neutral",
};

export function getStatusTone(status: string | null | undefined): Tone {
  if (!status) return "neutral";
  return STATUS_TONES[status.toUpperCase()] ?? "neutral";
}

export const TONE_SOFT_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-accent text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-destructive-soft text-destructive",
  info: "bg-info-soft text-info",
};

export const TONE_TEXT_CLASSES: Record<Tone, string> = {
  neutral: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning-text",
  danger: "text-destructive",
  info: "text-info",
};
