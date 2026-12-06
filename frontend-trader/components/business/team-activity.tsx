"use client";

/**
 * «سجل نشاط الفريق» (owner only): what team members did for the business
 * through the owner endpoints — GET /business/team/activity, newest first,
 * 20 per page with «عرض المزيد». Same data as the business app team tab.
 */
import { useCallback, useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";

import { DateText, EmptyState, ErrorState, LoadingState, ResponsiveTable, Section, type ResponsiveColumn } from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { TeamActivityItem } from "@/lib/types/business";

const PAGE_SIZE = 20;

export function TeamActivity() {
  const { t } = useI18n();
  const a = t.business.team.activity;
  const [items, setItems] = useState<TeamActivityItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiClient.getTeamActivity(1, PAGE_SIZE).then(
      (res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotal(res.total);
        setPage(1);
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

  const loadMore = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const res = await apiClient.getTeamActivity(page + 1, PAGE_SIZE);
      setItems((prev) => [...(prev ?? []), ...res.items.filter((r) => !(prev ?? []).some((p) => p.id === r.id))]);
      setTotal(res.total);
      setPage(page + 1);
    } catch (err) {
      setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, page]);

  const kindLabel = (kind: string) => (a.kinds as Record<string, string>)[kind] ?? a.kinds.other;

  const columns: ResponsiveColumn<TeamActivityItem>[] = [
    {
      key: "member",
      header: a.colMember,
      mobile: "title",
      cell: (r) => <span className="font-medium">{r.member.name ?? (r.member.phone ? <bdi dir="ltr">{r.member.phone}</bdi> : a.unknownMember)}</span>,
    },
    {
      key: "role",
      header: t.business.team.colRole,
      mobile: "badge",
      cell: (r) => (r.member.role ? <Badge variant="neutral">{t.business.team.roles[r.member.role]}</Badge> : null),
    },
    {
      key: "action",
      header: a.colAction,
      mobile: "subtitle",
      cell: (r) => (
        <span>
          {kindLabel(r.kind)}
          {r.entityId ? (
            <span className="ms-2 text-xs text-muted-foreground">
              {a.reference}: <bdi dir="ltr">{r.entityId.slice(0, 8)}</bdi>
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "when",
      header: a.colWhen,
      cell: (r) => <DateText value={r.createdAt} withTime className="text-muted-foreground" />,
    },
  ];

  const hasMore = items !== null && items.length < total;

  return (
    <Section title={a.title} icon={<History />} description={a.description} flush>
      {error && !items ? (
        <ErrorState
          title={a.loadError}
          error={error}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !items ? (
        <LoadingState variant="page" />
      ) : (
        <div className="flex flex-col gap-4">
          <ResponsiveTable
            data={items}
            columns={columns}
            getRowKey={(r) => r.id}
            empty={<EmptyState icon={<History />} title={a.empty} description={a.emptyHint} compact />}
          />
          {moreError ? (
            <ErrorState compact error={moreError} onRetry={() => void loadMore()} />
          ) : hasMore ? (
            <div className="flex justify-center pb-4">
              <Button variant="ghost" onClick={() => void loadMore()} disabled={loadingMore} aria-busy={loadingMore}>
                {loadingMore ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                {t.common.showMore}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Section>
  );
}
