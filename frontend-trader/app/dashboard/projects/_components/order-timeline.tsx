"use client";

import * as React from "react";
import { Ban, CheckCircle2, CircleDot, Truck, TriangleAlert } from "lucide-react";

import { DateText } from "@/components/portal";
import { useI18n } from "@/lib/i18n";
import {
  enumLabel,
  parseDeliveryFailure,
  readableCancellationReason,
} from "@/lib/projects";
import type { DeliveryFailureReason } from "@/lib/types/projects";
import { cn } from "@/lib/utils";

export interface OrderTimelineProps {
  order: {
    status: string;
    createdAt?: string | null;
    shippedAt?: string | null;
    deliveredAt?: string | null;
    deliveryFailedAt?: string | null;
    deliveryFailureReason?: DeliveryFailureReason;
    cancellationReason?: string | null;
  };
}

interface Entry {
  key: string;
  label: string;
  at?: string | null;
  detail?: React.ReactNode;
  icon: React.ReactNode;
  tone: "success" | "info" | "danger" | "neutral";
}

const TONE_CLASSES: Record<Entry["tone"], string> = {
  success: "bg-success-soft text-success",
  info: "bg-info-soft text-info",
  danger: "bg-destructive-soft text-destructive",
  neutral: "bg-muted text-muted-foreground",
};

/** Vertical history of a project order, newest last, from its timestamps. */
export function OrderTimeline({ order }: OrderTimelineProps) {
  const { t } = useI18n();
  const p = t.projects;

  const failure = parseDeliveryFailure(order.deliveryFailureReason);
  const cancelReason = readableCancellationReason(order.cancellationReason);
  const entries: Entry[] = [];

  if (order.createdAt) {
    entries.push({ key: "created", label: p.timeline.created, at: order.createdAt, icon: <CircleDot />, tone: "neutral" });
  }
  if (order.shippedAt) {
    entries.push({ key: "shipped", label: p.timeline.shipped, at: order.shippedAt, icon: <Truck />, tone: "info" });
  }
  if (order.deliveredAt) {
    entries.push({ key: "delivered", label: p.timeline.delivered, at: order.deliveredAt, icon: <CheckCircle2 />, tone: "success" });
  }
  if (order.deliveryFailedAt || failure) {
    const reasonText = failure
      ? [failure.code ? enumLabel(p.failureReasons, failure.code) : "", failure.notes].filter(Boolean).join(" — ")
      : "";
    entries.push({
      key: "failed",
      label: p.timeline.deliveryFailed,
      at: order.deliveryFailedAt,
      icon: <TriangleAlert />,
      tone: "danger",
      detail: reasonText ? (
        <>
          <span className="text-muted-foreground">{p.failureReasonLabel}: </span>
          {reasonText}
        </>
      ) : null,
    });
  }
  if (order.status === "CANCELLED" && !order.deliveryFailedAt && !failure) {
    entries.push({
      key: "cancelled",
      label: p.timeline.cancelled,
      icon: <Ban />,
      tone: "neutral",
      detail: cancelReason ? (
        <>
          <span className="text-muted-foreground">{p.cancellationReasonLabel}: </span>
          {cancelReason}
        </>
      ) : null,
    });
  }

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{p.noTimeline}</p>;
  }

  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => (
        <li key={entry.key} className="relative flex gap-3 pb-5 last:pb-0">
          {index < entries.length - 1 ? (
            <span className="absolute start-[15.5px] top-8 bottom-0 w-px bg-border" aria-hidden="true" />
          ) : null}
          <span
            className={cn(
              "relative flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4",
              TONE_CLASSES[entry.tone],
            )}
            aria-hidden="true"
          >
            {entry.icon}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5 pt-1">
            <span className="text-sm font-medium text-foreground">{entry.label}</span>
            {entry.at ? <DateText value={entry.at} withTime className="text-xs text-muted-foreground" /> : null}
            {entry.detail ? <p className="text-sm break-words text-foreground">{entry.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
