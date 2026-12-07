"use client";

import { DateText } from "@/components/admin";
import { money } from "@/lib/market";
import { TRADER_DEAL_AR, reportsDisagree, traderReportOnRequest } from "@/lib/seller-ops";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/**
 * The trader's own «هل تمت الصفقة؟» report for one open-market deal row,
 * shown next to the customer's answer. Read from the request's admin detail
 * (offers[].reveals[]), cached per request and loaded a few at a time.
 */
export interface ListTraderReport {
  outcome: "SOLD" | "NOT_SOLD";
  amount: number | null;
  currency: string | null;
  reportedAt: string;
}

type CellProps = {
  requestId: string;
  /** The trader the customer named; null → the request's deal trader (if any). */
  traderId?: string | null;
  customerOutcome?: string | null;
  currency?: string | null;
  /**
   * `traderReport` from the deals list endpoint (one batched query). When the
   * named trader has answered, it renders without any extra request; otherwise
   * the cell falls back to the request detail (unanswered / not-named cases).
   */
  listReport?: ListTraderReport | null;
};

export function TraderReportCell(props: CellProps) {
  const { listReport, traderId, customerOutcome, currency } = props;
  if (listReport) {
    // The list's report is always the named trader's (the one the customer bought from).
    const named = traderId ?? "named";
    const report = { outcome: listReport.outcome, amount: listReport.amount, reportedAt: listReport.reportedAt, asked: true };
    const cur = listReport.currency ?? currency ?? null;
    const disagree = reportsDisagree(customerOutcome, named, named, report);
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={cn("font-medium", report.outcome === "SOLD" ? "text-success" : "text-muted-foreground")}>
          {TRADER_DEAL_AR[report.outcome] ?? report.outcome}
          {report.amount != null && cur ? ` · ${money(report.amount, cur)}` : ""}
        </span>
        <DateText value={report.reportedAt} relative className="text-xs text-muted-foreground" />
        {disagree && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning-text">يخالف إجابة العميل</span>}
      </span>
    );
  }
  return <FetchedTraderReportCell {...props} />;
}

function FetchedTraderReportCell({ requestId, traderId, customerOutcome, currency }: CellProps) {
  const q = useAsync(() => traderReportOnRequest(requestId, traderId), [requestId, traderId]);
  if (q.error) return <span className="text-muted-foreground">تعذّر التحميل</span>;
  if (!q.data) return <span className="inline-block h-4 w-20 animate-pulse rounded bg-muted motion-reduce:animate-none" aria-label="جارٍ التحميل" />;
  const { report, traderId: tid, others } = q.data;
  if (!tid) {
    if (!others.length) return <span className="text-muted-foreground">—</span>;
    return (
      <span className="flex flex-col items-start gap-1">
        {others.map((x) => (
          <span key={x.traderId} className="text-xs">
            {x.name}: <span className={x.report.outcome === "SOLD" ? "font-medium text-success" : "text-muted-foreground"}>{TRADER_DEAL_AR[x.report.outcome!] ?? x.report.outcome}</span>
            {reportsDisagree(customerOutcome, null, x.traderId, x.report) && (
              <span className="ms-1 rounded-full bg-warning-soft px-2 py-0.5 text-warning-text">يخالف إجابة العميل</span>
            )}
          </span>
        ))}
      </span>
    );
  }
  if (!report) return <span className="text-muted-foreground">لم يتواصل العميل معه</span>;
  if (!report.outcome) return <span className="text-muted-foreground">{report.asked ? "لم يُجب بعد" : "لم يُسأل بعد"}</span>;
  const disagree = reportsDisagree(customerOutcome, traderId ?? tid, tid, report);
  return (
    <span className="flex flex-col items-start gap-1">
      <span className={cn("font-medium", report.outcome === "SOLD" ? "text-success" : "text-muted-foreground")}>
        {TRADER_DEAL_AR[report.outcome] ?? report.outcome}
        {report.amount != null && (q.data.currency || currency) ? ` · ${money(report.amount, (q.data.currency || currency)!)}` : ""}
      </span>
      {report.reportedAt && <DateText value={report.reportedAt} relative className="text-xs text-muted-foreground" />}
      {disagree && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning-text">يخالف إجابة العميل</span>}
    </span>
  );
}
