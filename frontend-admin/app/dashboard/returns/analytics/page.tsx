"use client";

import { useEffect, type ReactNode } from "react";
import { toast } from "react-hot-toast";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  MessageSquare,
  Percent,
  RotateCcw,
  Store,
} from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Section,
  StatCard,
  StatusBadge,
} from "@/components/admin";

type Row = { key: string; label: ReactNode; count: number };

/** Label + count with a proportional bar (token colours only). */
function BarList({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="numeric shrink-0 font-semibold">
              {formatNumber(r.count)}
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(r.count / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ReturnsAnalyticsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Analytics = any;
  const { data: analytics, error, loading, reload } = useAsync<Analytics>(
    () => apiClient.getReturnsAnalytics({ days: 30 }),
    [],
  );

  useEffect(() => {
    if (error) toast.error("تعذّر تحميل الإحصائيات");
  }, [error]);

  const header = (
    <PageHeader
      title="تحليلات المرتجعات"
      description="تحليل شامل لطلبات المرتجعات خلال آخر ٣٠ يومًا."
      backHref="/dashboard/returns"
      backLabel="المرتجعات"
    />
  );

  if (loading && !analytics) {
    return (
      <div>
        {header}
        <LoadingState variant="cards" count={4} />
      </div>
    );
  }

  if (!analytics) {
    return (
      <div>
        {header}
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }

  const { overview, byStatus, byTrader, commonReasons } = analytics;
  const statusRows: Row[] = Object.entries(
    (byStatus ?? {}) as Record<string, number>,
  ).map(([status, count]) => ({
    key: status,
    label: <StatusBadge status={status} />,
    count: Number(count) || 0,
  }));

  return (
    <div>
      {header}
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="إجمالي المرتجعات"
            value={formatNumber(overview?.totalReturns)}
            icon={<RotateCcw />}
          />
          <StatCard
            label="قيد المراجعة"
            value={formatNumber(overview?.underReview)}
            icon={<Clock />}
            tone="warning"
            emphasis
          />
          <StatCard
            label="موافق عليها"
            value={formatNumber(overview?.approved)}
            icon={<CheckCircle2 />}
            tone="success"
            emphasis
          />
          <StatCard
            label="معدل الموافقة"
            value={`${formatNumber(overview?.approvalRate)}٪`}
            icon={<Percent />}
            tone="info"
          />
        </div>

        <Section title="توزيع المرتجعات حسب الحالة" icon={<BarChart3 />}>
          {statusRows.length > 0 ? (
            <BarList rows={statusRows} />
          ) : (
            <EmptyState
              compact
              icon={<BarChart3 />}
              title="لا توجد مرتجعات في هذه الفترة"
            />
          )}
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          {byTrader && byTrader.length > 0 ? (
            <Section title="المرتجعات حسب المورد" icon={<Store />}>
              <BarList
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                rows={byTrader.slice(0, 10).map((t: any) => ({
                  key: String(t.traderId),
                  label: t.traderName,
                  count: Number(t.count) || 0,
                }))}
              />
            </Section>
          ) : null}

          {commonReasons && commonReasons.length > 0 ? (
            <Section
              title="أسباب المرتجعات الأكثر شيوعًا"
              icon={<MessageSquare />}
            >
              <BarList
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                rows={commonReasons.map((r: any, index: number) => ({
                  key: String(index),
                  label: r.reason,
                  count: Number(r.count) || 0,
                }))}
              />
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
