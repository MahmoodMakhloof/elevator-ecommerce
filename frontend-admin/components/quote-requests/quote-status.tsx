import { StatusBadge } from "@/components/admin";
import { QUOTE_STATUS_META, type QuoteRequestStatus } from "@/lib/quote-requests";

/** Quote-request statuses carry their own wording and tone (QUOTE_STATUS_META). */
export function QuoteStatus({ status }: { status: QuoteRequestStatus }) {
  const meta = QUOTE_STATUS_META[status];
  return <StatusBadge status={status} label={meta.label} tone={meta.tone} />;
}
