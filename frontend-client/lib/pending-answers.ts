/**
 * «بانتظار إجابتك»: where each pending question opens on the storefront.
 * The API gives a web path per item; only same-site paths are followed (never
 * an absolute URL). Pure, unit-tested.
 */
import type { PendingAnswer } from "@/lib/api/client";

const FALLBACK: Record<string, (a: PendingAnswer) => string> = {
  MARKET_DEAL: (a) => `/market/requests/${encodeURIComponent(a.id)}#deal`,
  JOB_DEAL: (a) => `/technicians/jobs/${encodeURIComponent(a.id)}?deal=1`,
  USED_DEAL: () => "/used/contacts",
  RATE_TENDER: (a) => `/tenders/${encodeURIComponent(a.id)}`,
};

export function pendingAnswerHref(a: Pick<PendingAnswer, "type" | "id" | "link" | "title" | "dueAt">): string {
  const link = typeof a.link === "string" ? a.link.trim() : "";
  if (link.startsWith("/") && !link.startsWith("//")) return link;
  return FALLBACK[a.type]?.(a as PendingAnswer) ?? "/notifications";
}
