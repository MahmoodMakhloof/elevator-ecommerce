"use client";

import { CheckCircle, Clock, MessageSquare, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { useI18n } from "@/lib/i18n";
import type { SupportStatus } from "@/lib/types";

/** Labels + icons only — the colour comes from lib/status ("support-ticket" domain). */
const TICKET_STATUS_LABELS: Record<
  SupportStatus,
  { ar: string; en: string; icon: typeof Clock }
> = {
  OPEN: { ar: "مفتوحة", en: "Open", icon: MessageSquare },
  PENDING: { ar: "قيد المعالجة", en: "Pending", icon: Clock },
  RESOLVED: { ar: "تم الحل", en: "Resolved", icon: CheckCircle },
  CLOSED: { ar: "مغلقة", en: "Closed", icon: XCircle },
};

export function TicketStatusBadge({
  status,
  className,
}: {
  status: SupportStatus;
  className?: string;
}) {
  const { locale } = useI18n();
  const meta = TICKET_STATUS_LABELS[status];
  const Icon = meta?.icon;
  return (
    <StatusBadge
      status={status}
      domain="support-ticket"
      className={className}
      label={
        meta ? (
          <>
            {Icon && <Icon className="size-3.5" aria-hidden />}
            {locale === "ar" ? meta.ar : meta.en}
          </>
        ) : (
          status
        )
      }
    />
  );
}
