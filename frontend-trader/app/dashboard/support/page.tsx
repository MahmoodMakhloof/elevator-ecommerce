"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LifeBuoy, Plus, SearchX } from "lucide-react";

import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
  getStatusLabel,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { SUPPORT_STATUSES, isSupportCategory, matchesTicketSearch } from "@/lib/support";
import type { SupportStatus, SupportTicket } from "@/lib/types/support";

type Filter = "all" | SupportStatus;

export default function SupportPage() {
  const { t } = useI18n();
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiClient.getTickets().then(
      (data) => {
        if (cancelled) return;
        setTickets(data);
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

  const visible = useMemo(
    () =>
      (tickets ?? []).filter(
        (ticket) => (filter === "all" || ticket.status === filter) && matchesTicketSearch(ticket, search),
      ),
    [tickets, filter, search],
  );

  const filterOptions: FilterOption<Filter>[] = [
    { value: "all", label: t.support.filterAll, count: tickets?.length ?? 0 },
    ...SUPPORT_STATUSES.map((s) => ({
      value: s,
      label: getStatusLabel(t, "support", s),
      count: (tickets ?? []).filter((ticket) => ticket.status === s).length,
    })),
  ];

  const categoryLabel = (category?: string | null) =>
    isSupportCategory(category) ? t.support.categories[category] : category || t.support.categoryNone;

  const columns: ResponsiveColumn<SupportTicket>[] = [
    {
      key: "subject",
      header: t.support.subject,
      mobile: "title",
      cell: (ticket) => <span className="line-clamp-2 break-words">{ticket.title}</span>,
    },
    {
      key: "status",
      header: t.support.status,
      mobile: "badge",
      cell: (ticket) => <StatusBadge kind="support" status={ticket.status} />,
    },
    {
      key: "category",
      header: t.support.category,
      mobile: "subtitle",
      cell: (ticket) => <span className="text-muted-foreground">{categoryLabel(ticket.category)}</span>,
    },
    {
      key: "created",
      header: t.support.createdAt,
      cell: (ticket) => <DateText value={ticket.createdAt} className="text-muted-foreground" />,
    },
    {
      key: "updated",
      header: t.support.lastActivity,
      cell: (ticket) => <DateText value={ticket.updatedAt} relative className="text-muted-foreground" />,
    },
  ];

  const newTicketButton = (
    <Button asChild variant="electric">
      <Link href="/dashboard/support/new">
        <Plus aria-hidden="true" />
        {t.support.newTicket}
      </Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.support.title}
        description={t.support.description}
        actions={newTicketButton}
        className="mb-0 md:mb-0"
      />

      {error && !tickets ? (
        <ErrorState title={t.support.loadError} error={error} onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }} />
      ) : !tickets ? (
        <LoadingState variant="table" />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<LifeBuoy />}
          title={t.support.noTicketsTitle}
          description={t.support.noTicketsDescription}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <FilterTabs value={filter} onChange={setFilter} options={filterOptions} ariaLabel={t.support.filterLabel} />
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t.support.searchPlaceholder}
              aria-label={t.support.searchPlaceholder}
            />
          </div>
          <ResponsiveTable
            data={visible}
            columns={columns}
            getRowKey={(ticket) => ticket.id}
            rowHref={(ticket) => `/dashboard/support/${ticket.id}`}
            empty={
              <EmptyState
                icon={<SearchX />}
                title={t.support.noMatchesTitle}
                description={t.support.noMatchesDescription}
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                  >
                    {t.support.clearFilters}
                  </Button>
                }
              />
            }
          />
        </div>
      )}
    </div>
  );
}
