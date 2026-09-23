"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, MessageSquareReply, PackageCheck, PackageX } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatCard,
  StatusBadge,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { localizedName } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  RETURN_BUCKET_ORDER,
  countReturnBuckets,
  matchesReturnSearch,
  returnBucket,
  returnValue,
  returnedUnits,
  type ReturnBucket,
} from "@/lib/returns";
import type { TraderReturn } from "@/lib/types/returns";
import { formatNumber } from "@/lib/utils";

type Filter = "all" | ReturnBucket;

export default function ReturnsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ReturnsList />
    </RoleGate>
  );
}

function ReturnsList() {
  const { t, locale } = useI18n();
  const [returns, setReturns] = useState<TraderReturn[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Always the full list: stat cards and tab counts must not depend on the filter.
    apiClient.getTraderReturns().then(
      (data) => {
        if (cancelled) return;
        setReturns(data);
        setError(null);
      },
      (err: unknown) => {
        if (!cancelled) setError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const counts = useMemo(() => countReturnBuckets(returns ?? []), [returns]);

  const visible = useMemo(
    () =>
      (returns ?? []).filter(
        (r) => (filter === "all" || returnBucket(r.status) === filter) && matchesReturnSearch(r, search),
      ),
    [returns, filter, search],
  );

  const bucketLabel: Record<ReturnBucket, string> = {
    needsReply: t.returns.stats.needsReply,
    awaitingReceipt: t.returns.stats.awaitingReceipt,
    awaitingPlatform: t.returns.stats.awaitingPlatform,
    closed: t.returns.stats.closed,
  };

  const filterOptions: FilterOption<Filter>[] = [
    { value: "all", label: t.returns.filterAll, count: returns?.length ?? 0 },
    ...RETURN_BUCKET_ORDER.map((b) => ({ value: b, label: bucketLabel[b], count: counts[b] })),
  ];

  const columns: ResponsiveColumn<TraderReturn>[] = [
    {
      key: "order",
      header: t.returns.orderNumber,
      mobile: "title",
      cell: (r) => <bdi dir="ltr">{r.order?.orderNumber ?? r.returnNumber}</bdi>,
    },
    {
      key: "status",
      header: t.returns.status,
      mobile: "badge",
      cell: (r) => <StatusBadge kind="return" status={r.status} />,
    },
    {
      key: "type",
      header: t.returns.type,
      cell: (r) => <StatusBadge kind="returnType" status={r.returnType} />,
    },
    {
      key: "items",
      header: t.returns.items,
      mobile: "subtitle",
      cell: (r) => <ItemsSummary r={r} />,
    },
    {
      key: "value",
      header: t.returns.valueAtYourPrices,
      className: "text-end",
      cell: (r) => {
        const v = returnValue(r);
        return v === null ? <span className="text-muted-foreground">{t.common.notAvailable}</span> : <Money amount={v} />;
      },
    },
    {
      key: "date",
      header: t.returns.requestedAt,
      cell: (r) => <DateText value={r.requestedAt} className="text-muted-foreground" />,
    },
  ];

  const hasAny = (returns?.length ?? 0) > 0;
  const filtering = filter !== "all" || search.trim() !== "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.returns.title} description={t.returns.description} className="mb-0 md:mb-0" />

      {error && !returns ? (
        <ErrorState
          title={t.returns.loadError}
          error={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !returns ? (
        <LoadingState variant="page" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label={t.returns.stats.needsReply}
              value={formatNumber(counts.needsReply, locale)}
              hint={t.returns.stats.needsReplyHint}
              icon={<MessageSquareReply />}
              tone="warning"
              emphasis={counts.needsReply > 0}
            />
            <StatCard
              label={t.returns.stats.awaitingReceipt}
              value={formatNumber(counts.awaitingReceipt, locale)}
              hint={t.returns.stats.awaitingReceiptHint}
              icon={<PackageCheck />}
              tone="primary"
            />
            <StatCard
              label={t.returns.stats.awaitingPlatform}
              value={formatNumber(counts.awaitingPlatform, locale)}
              hint={t.returns.stats.awaitingPlatformHint}
              icon={<Clock />}
              tone="info"
            />
            <StatCard
              label={t.returns.stats.closed}
              value={formatNumber(counts.closed, locale)}
              hint={t.returns.stats.closedHint}
              icon={<CheckCircle2 />}
              tone="neutral"
            />
          </div>

          {hasAny ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <FilterTabs
                  value={filter}
                  onChange={setFilter}
                  options={filterOptions}
                  ariaLabel={t.returns.filterLabel}
                />
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={t.returns.searchPlaceholder}
                  aria-label={t.returns.searchPlaceholder}
                />
              </div>

              <ResponsiveTable
                data={visible}
                columns={columns}
                getRowKey={(r) => r.id}
                rowHref={(r) => `/dashboard/returns/${r.id}`}
                empty={
                  <EmptyState
                    icon={<PackageX />}
                    title={t.returns.noMatchesTitle}
                    description={t.returns.noMatchesDescription}
                    action={
                      filtering ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFilter("all");
                            setSearch("");
                          }}
                        >
                          {t.returns.clearFilters}
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />
            </div>
          ) : (
            <EmptyState
              icon={<PackageX />}
              title={t.returns.noReturnsTitle}
              description={t.returns.noReturnsDescription}
            />
          )}
        </>
      )}
    </div>
  );
}

function ItemsSummary({ r }: { r: TraderReturn }) {
  const { t, locale } = useI18n();
  const lines = r.returnItems ?? [];
  const first = lines[0]?.orderItem?.item;
  const firstName = first ? localizedName(first, locale) : t.returns.unnamedItem;
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{firstName}</span>
      <span className="text-xs text-muted-foreground">
        {interpolate(t.returns.itemsSummary, { count: formatNumber(returnedUnits(r), locale) })}
        {lines.length > 1
          ? ` · ${interpolate(t.returns.moreItems, { count: formatNumber(lines.length - 1, locale) })}`
          : null}
      </span>
    </span>
  );
}
