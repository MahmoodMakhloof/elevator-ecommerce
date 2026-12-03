"use client";

import { useEffect, useState } from "react";
import { Inbox } from "lucide-react";

import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  INBOX_BUCKETS,
  INBOX_KINDS,
  type BusinessInboxPage,
  type InboxBucket,
  type InboxItem,
  type InboxKind,
} from "@/lib/types/business";

const PAGE_SIZE = 20;

const BUCKET_TONE: Record<InboxBucket, BadgeVariant> = {
  NEW: "warning",
  ACTIVE: "info",
  DONE: "success",
  CLOSED: "neutral",
};

type BucketFilter = "all" | InboxBucket;
type KindFilter = "all" | InboxKind;

/**
 * One inbox for everything a business is handed: part orders, open-market
 * requests, cabin orders and supply tenders. Which sources appear depends on
 * the business capabilities (supplier and/or cabin manufacturer); the server
 * decides, the page just lists what it returns.
 */
export default function InboxPage() {
  const { t } = useI18n();
  const [bucket, setBucket] = useState<BucketFilter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BusinessInboxPage | null>(null);
  const [counts, setCounts] = useState<Record<InboxBucket | "all", number> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getBusinessInbox({
        page,
        limit: PAGE_SIZE,
        status: bucket === "all" ? undefined : bucket,
        kind: kind === "all" ? undefined : kind,
      })
      .then(
        (res) => {
          if (cancelled) return;
          setData(res);
          setError(null);
        },
        (err: unknown) => {
          if (!cancelled) setError(err);
        },
      );
    return () => {
      cancelled = true;
    };
  }, [bucket, kind, page, attempt]);

  useEffect(() => {
    let cancelled = false;
    apiClient.getBusinessInboxCounts().then(
      (c) => !cancelled && setCounts(c),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const bucketOptions: FilterOption<BucketFilter>[] = [
    { value: "all", label: t.business.inbox.all, count: counts?.all },
    ...INBOX_BUCKETS.map((b) => ({ value: b, label: t.business.inbox.buckets[b], count: counts?.[b] })),
  ];
  const kindOptions: FilterOption<KindFilter>[] = [
    { value: "all", label: t.business.inbox.all },
    ...INBOX_KINDS.map((k) => ({ value: k, label: t.business.inbox.kinds[k] })),
  ];

  const columns: ResponsiveColumn<InboxItem>[] = [
    {
      key: "title",
      header: t.business.inbox.columns.title,
      mobile: "title",
      cell: (i) => <span className="font-medium">{i.title}</span>,
    },
    {
      key: "bucket",
      header: t.business.inbox.columns.status,
      mobile: "badge",
      cell: (i) => <Badge variant={BUCKET_TONE[i.bucket]}>{t.business.inbox.buckets[i.bucket]}</Badge>,
    },
    {
      key: "kind",
      header: t.business.inbox.columns.type,
      mobile: "subtitle",
      cell: (i) => t.business.inbox.kinds[i.kind],
    },
    {
      key: "reference",
      header: t.business.inbox.columns.reference,
      cell: (i) => (i.reference ? <bdi dir="ltr">{i.reference}</bdi> : <span className="text-muted-foreground">{t.common.notAvailable}</span>),
    },
    {
      key: "received",
      header: t.business.inbox.columns.received,
      cell: (i) => <DateText value={i.createdAt} relative className="text-muted-foreground" />,
    },
    {
      key: "deadline",
      header: t.business.inbox.columns.deadline,
      cell: (i) => <DateText value={i.deadline} withTime className="text-muted-foreground" />,
    },
  ];

  const filtering = bucket !== "all" || kind !== "all";
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.business.inbox.title} description={t.business.inbox.description} className="mb-0 md:mb-0" />

      {error && !data ? (
        <ErrorState
          title={t.business.inbox.loadError}
          error={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !data ? (
        <LoadingState variant="page" />
      ) : (
        <div className="flex flex-col gap-4">
          <FilterTabs
            value={bucket}
            onChange={(v) => {
              setBucket(v);
              setPage(1);
            }}
            options={bucketOptions}
            ariaLabel={t.business.inbox.filterLabel}
          />
          <FilterTabs
            variant="segmented"
            value={kind}
            onChange={(v) => {
              setKind(v);
              setPage(1);
            }}
            options={kindOptions}
            ariaLabel={t.business.inbox.kindLabel}
          />
          <ResponsiveTable
            data={data.items}
            columns={columns}
            getRowKey={(i) => i.id}
            rowHref={(i) => i.link}
            empty={
              <EmptyState
                icon={<Inbox />}
                title={filtering ? t.business.inbox.emptyFiltered : t.business.inbox.emptyTitle}
                description={filtering ? undefined : t.business.inbox.emptyDescription}
              />
            }
          />
          {pages > 1 ? (
            <div className="flex items-center justify-between gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                {t.business.inbox.prev}
              </Button>
              <span className="text-sm text-muted-foreground">
                {interpolate(t.business.inbox.pageOf, { page, pages })}
              </span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                {t.business.inbox.next}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
