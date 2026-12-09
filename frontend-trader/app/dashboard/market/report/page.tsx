"use client";

/**
 * Growth item 6 — my performance report: this month / last month in my
 * country's time (GET /trader/market/stats?period=…). The numbers and their
 * definitions come from the backend (open-market/trader-report.ts); this page
 * only shows them, plus the requests I missed and the monthly-summary switch.
 */

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { RoleGate } from "@/components/RoleGate";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Section } from "@/components/portal";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useBusinessRole } from "@/lib/business-role";
import { useI18n } from "@/lib/i18n";
import { useTraderReportCopy } from "@/lib/i18n/trader-report";
import type { TraderMonthReport } from "@/lib/market";
import { cn, formatNumber } from "@/lib/utils";

type Period = "current" | "previous";

export default function MarketReportPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketReport />
    </RoleGate>
  );
}

function initialPeriod(): Period {
  if (typeof window === "undefined") return "current";
  return new URLSearchParams(window.location.search).get("period") === "previous" ? "previous" : "current";
}

function MarketReport() {
  const { t, locale } = useI18n();
  const c = useTraderReportCopy();
  const isOwner = useBusinessRole() === "OWNER";
  const [period, setPeriod] = React.useState<Period>(initialPeriod);
  const [report, setReport] = React.useState<TraderMonthReport | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    apiClient
      .getMarketReport(period)
      .then((r) => live && setReport(r))
      .catch((e) => live && setError(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [period]);

  const n = (v: number) => formatNumber(v, locale);
  const monthLabel = (r: TraderMonthReport) => {
    const [y, m] = r.month.split("-").map(Number);
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-EG-u-nu-latn", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, 15)),
    );
  };
  const statusLabel = (s: string) => (s === "CLOSED" ? c.closed : s === "CANCELLED" ? c.cancelled : c.expired);

  const toggleSummary = async (enabled: boolean) => {
    if (!report) return;
    setSaving(true);
    try {
      const r = await apiClient.setMonthlyReport(enabled);
      setReport({ ...report, monthlyReportOptOut: r.monthlyReportOptOut });
      toast.success(c.saved);
    } catch (e) {
      toast.error(getErrorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={c.title} description={c.subtitle} backHref="/dashboard/market" backLabel={t.market.title} />
      <FilterTabs<Period>
        variant="segmented"
        value={period}
        onChange={setPeriod}
        ariaLabel={c.title}
        options={[
          { value: "current", label: c.current },
          { value: "previous", label: c.previous },
        ]}
      />

      {error ? (
        <ErrorState error={error} />
      ) : loading || !report ? (
        loading ? <LoadingState variant="detail" /> : <EmptyState title={c.missedNone} />
      ) : (
        <>
          <div className="rounded-2xl bg-card p-5 shadow-1">
            <p className="text-sm text-muted-foreground">{monthLabel(report)}</p>
            <p className="mt-1 text-lg font-bold leading-relaxed">
              {c.headline({ received: report.received, seen: report.seen, replied: report.replied, chosen: report.chosen })}
            </p>
            {report.replyRate != null && <p className="mt-1 text-sm text-muted-foreground">{c.replyRate(report.replyRate)}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={c.received} value={n(report.received)} />
            <Stat label={c.seen} value={n(report.seen)} />
            <Stat label={c.replied} value={n(report.replied)} />
            <Stat label={c.chosen} value={n(report.chosen)} />
            <Stat label={c.speed} value={report.responseMinutes == null ? "—" : c.minutes(report.responseMinutes)} />
            <Stat
              label={c.rank}
              value={report.rank ? c.rankOf(report.rank.rank, report.rank.of) : "—"}
              hint={
                report.rank && report.rankCategory
                  ? c.rankIn(locale === "en" ? report.rankCategory.name : report.rankCategory.nameAr || report.rankCategory.name)
                  : c.rankNone
              }
            />
            {report.shopRequests > 0 && <Stat label={c.shop} value={n(report.shopRequests)} />}
          </div>

          <Section title={c.missedTitle} description={c.missedHint}>
            {report.missed.length === 0 ? (
              <p className="text-sm text-muted-foreground">{c.missedNone}</p>
            ) : (
              <ul className="divide-y divide-border">
                {report.missed.map((r) => (
                  <li key={r.requestId}>
                    <Link
                      href={`/dashboard/market/${encodeURIComponent(r.requestId)}`}
                      className="flex min-h-11 items-center justify-between gap-3 py-3 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          <span dir="ltr">{r.reference}</span> · <DateText value={r.dispatchedAt} withTime />
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{statusLabel(r.status)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {report.missedCount > report.missed.length && (
              <p className="pt-2 text-xs text-muted-foreground">{c.missedMore(report.missedCount - report.missed.length)}</p>
            )}
          </Section>

          {isOwner && (
            <div className="flex items-start justify-between gap-4 rounded-2xl bg-card p-5 shadow-1">
              <div>
                <p className="font-semibold">{c.summaryToggle}</p>
                <p className="text-sm text-muted-foreground">{c.summaryHint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!report.monthlyReportOptOut}
                aria-label={c.summaryToggle}
                disabled={saving}
                onClick={() => void toggleSummary(report.monthlyReportOptOut)}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50",
                  !report.monthlyReportOptOut ? "bg-primary" : "bg-border-strong",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-block size-5 rounded-full bg-card shadow-sm transition-transform",
                    !report.monthlyReportOptOut ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0",
                  )}
                />
              </button>
            </div>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">{c.definitions}</p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
