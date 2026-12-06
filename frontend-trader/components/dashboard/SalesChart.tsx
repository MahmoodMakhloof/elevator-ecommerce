"use client";

import { TrendingUp } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EmptyState } from "@/components/portal";
import type { Granularity, SalesPoint } from "@/lib/dashboard-metrics";
import { interpolate, useI18n, type Locale } from "@/lib/i18n";
import { formatCurrency, formatNumber } from "@/lib/utils";

interface ChartRow {
  label: string;
  fullLabel: string;
  amount: number;
  orders: number;
}

const DATE_LOCALE: Record<Locale, string> = { ar: "ar-EG-u-nu-latn", en: "en-GB" };

function bucketLabels(date: Date, granularity: Granularity, locale: Locale) {
  const tag = DATE_LOCALE[locale];
  if (granularity === "month") {
    return {
      label: new Intl.DateTimeFormat(tag, { month: "short" }).format(date),
      fullLabel: new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(date),
    };
  }
  return {
    label: new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(date),
    fullLabel: new Intl.DateTimeFormat(tag, { dateStyle: "medium" }).format(date),
  };
}

/** Tooltip on popover tokens so it reads correctly in dark mode. */
function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartRow }>;
}) {
  const { t, locale } = useI18n();
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      <p className="text-xs text-muted-foreground">{row.fullLabel}</p>
      <p className="numeric font-semibold">
        <bdi>{formatCurrency(row.amount, locale)}</bdi>
      </p>
      <p className="text-xs text-muted-foreground">
        {interpolate(t.dashboard.chartOrdersCount, { count: formatNumber(row.orders, locale) })}
      </p>
    </div>
  );
}

export function SalesChart({ points, granularity }: { points: SalesPoint[]; granularity: Granularity }) {
  const { t, locale, dir } = useI18n();
  const hasSales = points.some((p) => p.amount > 0);

  if (!hasSales) {
    return (
      <EmptyState
        compact
        className="border-0"
        icon={<TrendingUp />}
        title={t.dashboard.salesChartEmptyTitle}
        description={t.dashboard.salesChartEmptyDescription}
      />
    );
  }

  const data: ChartRow[] = points.map((p) => ({
    ...bucketLabels(p.date, granularity, locale),
    amount: Math.round(p.amount),
    orders: p.orders,
  }));

  return (
    <div
      className="h-64 w-full sm:h-72 [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border"
      role="img"
      aria-label={t.dashboard.salesChartDescription}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            reversed={dir === "rtl"}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            fontSize={12}
          />
          <YAxis
            orientation={dir === "rtl" ? "right" : "left"}
            tickLine={false}
            axisLine={false}
            width={56}
            fontSize={12}
            tickFormatter={(value: number) =>
              formatNumber(value, locale, { notation: "compact", maximumFractionDigits: 1 })
            }
          />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={<ChartTooltip />}
          />
          <Area
            type="monotone"
            dataKey="amount"
            name={t.dashboard.chartSalesSeries}
            stroke="var(--color-chart-1)"
            strokeWidth={2}
            fill="var(--color-chart-1)"
            fillOpacity={0.12}
            activeDot={{ r: 4, strokeWidth: 0, fill: "var(--color-chart-1)" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
