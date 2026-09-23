"use client";

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { useI18n, type Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Tone } from "./tone";

/**
 * Every status family the portal renders, keyed to its backend enum
 * (backend/prisma/schema.prisma):
 *
 *   subOrder     SubOrderStatus          supplier's order
 *   cabinOrder   OrderStatus (CabinOrder)
 *   projectOrder OrderStatus (ProjectOrder)
 *   project      ProjectStatus
 *   return       ReturnStatus
 *   returnType   ReturnType
 *   listing      ListingStatus
 *   itemRequest  ItemRequestStatus
 *   support      SupportStatus
 *   commission   CommissionStatus
 *   invoice      CommissionInvoiceStatus
 *   payment      PaymentStatus
 *   deposit      DepositStatus
 *   cabinOffer   CabinOfferStatus
 *   paymentMethod PaymentMethod
 */
export type StatusKind = Exclude<keyof Messages["status"], "unknown">;

/** Tone per enum value. Anything unmapped renders neutral. */
export const STATUS_TONES: { [K in StatusKind]: Record<keyof Messages["status"][K], Tone> } = {
  subOrder: {
    PENDING: "warning",
    CONFIRMED: "info",
    ASSIGNED: "warning",
    ACCEPTED: "info",
    SHIPPED: "info",
    DELIVERED: "success",
    DELIVERY_FAILED: "danger",
    RE_SCHEDULED: "warning",
    CASH_RECEIVED: "success",
    REJECTED: "danger",
    CANCELLED: "neutral",
  },
  cabinOrder: {
    PENDING: "warning",
    CONFIRMED: "info",
    PROCESSING: "primary",
    SHIPPED: "info",
    DELIVERED: "success",
    CANCELLED: "neutral",
    DELIVERY_FAILED: "danger",
  },
  projectOrder: {
    PENDING: "warning",
    CONFIRMED: "info",
    PROCESSING: "primary",
    SHIPPED: "info",
    DELIVERED: "success",
    CANCELLED: "neutral",
    DELIVERY_FAILED: "danger",
  },
  project: {
    DRAFT: "neutral",
    PENDING_QUOTES: "warning",
    QUOTED: "info",
    ORDERED: "success",
    CANCELLED: "neutral",
  },
  return: {
    REQUESTED: "warning",
    UNDER_REVIEW: "info",
    APPROVED: "primary",
    REJECTED: "danger",
    PROCESSING: "info",
    COMPLETED: "success",
    CANCELLED: "neutral",
  },
  returnType: {
    EXCHANGE: "info",
    REFUND_ONLY: "neutral",
  },
  listing: {
    ACTIVE: "success",
    INACTIVE: "neutral",
    PENDING_REVIEW: "warning",
  },
  itemRequest: {
    PENDING: "warning",
    APPROVED: "success",
    MERGED: "info",
    REJECTED: "danger",
    CANCELLED: "neutral",
  },
  support: {
    OPEN: "info",
    PENDING: "warning",
    RESOLVED: "success",
    CLOSED: "neutral",
  },
  commission: {
    ACCRUED: "warning",
    INVOICED: "info",
    PAID: "success",
    WAIVED: "neutral",
    REVERSED: "neutral",
  },
  invoice: {
    DRAFT: "neutral",
    ISSUED: "warning",
    PAID: "success",
    OVERDUE: "danger",
    CANCELLED: "neutral",
  },
  payment: {
    PENDING: "warning",
    PENDING_CONFIRMATION: "warning",
    PAID: "success",
    FAILED: "danger",
    REFUNDED: "neutral",
  },
  deposit: {
    NOT_REQUIRED: "neutral",
    PENDING: "warning",
    RECEIPT_SUBMITTED: "info",
    CONFIRMED: "success",
    SETTLED: "success",
    REFUNDED: "neutral",
    FORFEITED: "info",
    WAIVED: "neutral",
  },
  cabinOffer: {
    PENDING: "warning",
    ACCEPTED: "success",
    REJECTED: "neutral",
    TIMEOUT: "danger",
    SKIPPED: "neutral",
  },
  paymentMethod: {
    CARD: "neutral",
    MOBILE_WALLET: "neutral",
    CASH_ON_DELIVERY: "neutral",
    BANK_TRANSFER: "neutral",
    MANUAL: "neutral",
  },
};

/** Localized label for a status; falls back to the raw value (never blank). */
export function getStatusLabel(
  t: Pick<Messages, "status">,
  kind: StatusKind,
  status: string | null | undefined,
): string {
  if (!status) return t.status.unknown;
  const labels = t.status[kind] as Record<string, string>;
  return labels[status] ?? status;
}

export function getStatusTone(kind: StatusKind, status: string | null | undefined): Tone {
  if (!status) return "neutral";
  return (STATUS_TONES[kind] as Record<string, Tone>)[status] ?? "neutral";
}

export interface StatusBadgeProps {
  kind: StatusKind;
  /** Raw backend enum value, e.g. "DELIVERY_FAILED". */
  status: string | null | undefined;
  /** Leading dot, handy in dense tables. */
  dot?: boolean;
  className?: string;
}

/** Localized, colour-coded status pill. */
export function StatusBadge({ kind, status, dot = false, className }: StatusBadgeProps) {
  const { t } = useI18n();
  const tone = getStatusTone(kind, status);
  return (
    <Badge variant={tone} className={cn(className)} data-status={status ?? undefined}>
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {getStatusLabel(t, kind, status)}
    </Badge>
  );
}
