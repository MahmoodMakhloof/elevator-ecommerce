"use client";

import { useState } from "react";
import Link from "next/link";
import { DateText, ErrorState, LoadingState, Section } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";

interface TraderMonthReport {
  month: string;
  received: number;
  seen: number;
  replied: number;
  declined: number;
  chosen: number;
  responseMinutes: number | null;
  replyRate: number | null;
  rank: { rank: number; of: number } | null;
  rankCategory: { id: string; name: string; nameAr: string | null } | null;
  shopRequests: number;
  missedCount: number;
  missed: Array<{ requestId: string; reference: string; title: string; dispatchedAt: string; status: string }>;
  monthlyReportOptOut: boolean;
}

const STATUS_AR: Record<string, string> = { CLOSED: "أُغلق", CANCELLED: "أُلغي", EXPIRED: "انتهى" };

/**
 * Growth item 6: the trader's monthly performance report exactly as the trader
 * sees it (GET /admin/market/traders/:id/report). Definitions in
 * backend/src/open-market/trader-report.ts.
 */
export function TraderReportSection({ traderId }: { traderId: string }) {
  const [period, setPeriod] = useState<"current" | "previous">("current");
  const { data, error, loading, reload } = useAsync(
    () => apiClient.getTraderReport(traderId, period) as Promise<TraderMonthReport>,
    [traderId, period],
  );

  const cells: Array<[string, string]> = data
    ? [
        ["طلبات وصلته", String(data.received)],
        ["شاهدها", String(data.seen)],
        ["ردّ عليها", String(data.replied)],
        ["اختاره العملاء", String(data.chosen)],
        ["متوسط سرعة الرد", data.responseMinutes == null ? "—" : `${data.responseMinutes} دقيقة`],
        ["نسبة الرد", data.replyRate == null ? "—" : `${data.replyRate}%`],
        ["الترتيب في قسمه", data.rank ? `${data.rank.rank} من ${data.rank.of}` : "—"],
        ["طلبات من ملصق محله", String(data.shopRequests)],
      ]
    : [];

  return (
    <Section
      title="تقرير أداء التاجر"
      description={data ? `شهر ${data.month} بتوقيت بلد التاجر${data.monthlyReportOptOut ? " · أوقف الملخص الشهري" : ""}` : undefined}
      actions={
        <div role="tablist" aria-label="الفترة" className="inline-flex rounded-lg border border-border p-0.5 text-sm">
          {(["current", "previous"] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className={`min-h-9 rounded-md px-3 ${period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {p === "current" ? "هذا الشهر" : "الشهر الماضي"}
            </button>
          ))}
        </div>
      }
    >
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingState variant="detail" />
      ) : data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {cells.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          {data.rankCategory && (
            <p className="text-xs text-muted-foreground">الترتيب بين التجار النشطين في قسم «{data.rankCategory.nameAr || data.rankCategory.name}» ببلده، بعدد الطلبات التي ردّ عليها ثم نسبة الرد.</p>
          )}
          <div>
            <p className="mb-2 text-sm font-semibold">طلبات فاتته ({data.missedCount})</p>
            {data.missed.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.missed.map((r) => (
                  <li key={r.requestId} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`/dashboard/part-requests/${encodeURIComponent(r.requestId)}`} className="min-w-0 truncate hover:text-primary">
                      <span dir="ltr">{r.reference}</span> · {r.title}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {STATUS_AR[r.status] ?? r.status} · <DateText value={r.dispatchedAt} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </Section>
  );
}
