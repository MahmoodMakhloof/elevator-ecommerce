"use client";

import * as React from "react";
import { FolderKanban, SearchX } from "lucide-react";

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
  StatusBadge,
  getStatusLabel,
  type ResponsiveColumn,
} from "@/components/portal";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  PROJECT_ORDER_FILTERS,
  countProjectsByOrderStatus,
  filterProjects,
  paginate,
  projectCity,
  type ProjectOrderFilter,
} from "@/lib/projects";
import type { TraderProject } from "@/lib/types/projects";
import { formatNumber } from "@/lib/utils";

import { Pager } from "./_components/pager";

const FETCH_LIMIT = 100;
/** Safety cap: 20 × 100 projects. */
const MAX_FETCH_PAGES = 20;
const PAGE_SIZE = 20;

/**
 * The backend filters by PROJECT status only and has no search, so all of the
 * supplier's projects are loaded (100 per request) and the order-status tabs,
 * counts, search and pagination run over the full set — never over page 1.
 */
async function fetchAllProjects(): Promise<TraderProject[]> {
  const first = await apiClient.getMyProjects({ page: 1, limit: FETCH_LIMIT });
  const all = [...first.data];
  const totalPages = Math.min(first.totalPages ?? 1, MAX_FETCH_PAGES);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        apiClient.getMyProjects({ page: i + 2, limit: FETCH_LIMIT }),
      ),
    );
    for (const page of rest) all.push(...page.data);
  }
  return all;
}

export default function TraderProjectsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ProjectsList />
    </RoleGate>
  );
}

function ProjectsList() {
  const { t, locale } = useI18n();
  const p = t.projects;

  const [projects, setProjects] = React.useState<TraderProject[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const [status, setStatus] = React.useState<ProjectOrderFilter>("all");
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(1);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProjects(await fetchAllProjects());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const counts = React.useMemo(() => countProjectsByOrderStatus(projects ?? []), [projects]);
  const filtered = React.useMemo(
    () => filterProjects(projects ?? [], { status, query }),
    [projects, status, query],
  );
  const pageData = paginate(filtered, page, PAGE_SIZE);
  const showCity = React.useMemo(() => (projects ?? []).some((pr) => projectCity(pr)), [projects]);

  const options = [
    { value: "all" as ProjectOrderFilter, label: p.all, count: counts.all },
    ...PROJECT_ORDER_FILTERS.map((s) => ({
      value: s as ProjectOrderFilter,
      label: getStatusLabel(t, "projectOrder", s),
      count: counts[s],
    })),
  ];

  const columns: ResponsiveColumn<TraderProject>[] = [
    {
      key: "project",
      header: p.columns.project,
      cell: (pr) => pr.name,
      mobile: "title",
    },
    {
      key: "orderNumber",
      header: p.columns.orderNumber,
      cell: (pr) =>
        pr.order ? (
          <bdi dir="ltr" className="numeric">
            {pr.order.orderNumber}
          </bdi>
        ) : (
          t.common.notAvailable
        ),
      mobile: "subtitle",
    },
    ...(showCity
      ? [
          {
            key: "city",
            header: p.columns.city,
            cell: (pr: TraderProject) => projectCity(pr) || t.common.notAvailable,
          } satisfies ResponsiveColumn<TraderProject>,
        ]
      : []),
    {
      key: "lines",
      header: p.columns.lines,
      cell: (pr) => interpolate(p.linesCount, { count: formatNumber(pr.order?.itemsCount ?? 0, locale) }),
    },
    {
      key: "total",
      header: p.columns.total,
      cell: (pr) => (pr.order ? <Money amount={pr.order.total} /> : t.common.notAvailable),
      className: "text-end",
    },
    {
      key: "status",
      header: p.columns.orderStatus,
      cell: (pr) => <StatusBadge kind="projectOrder" status={pr.order?.status} />,
      mobile: "badge",
    },
    {
      key: "date",
      header: p.columns.date,
      cell: (pr) => <DateText value={pr.createdAt} />,
    },
  ];

  const changeStatus = (next: ProjectOrderFilter) => {
    setStatus(next);
    setPage(1);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    setPage(1);
  };

  let body: React.ReactNode;
  if (loading && !projects) {
    body = <LoadingState variant="table" />;
  } else if (error) {
    body = <ErrorState error={error} description={p.loadError} onRetry={load} />;
  } else if ((projects ?? []).length === 0) {
    body = <EmptyState icon={<FolderKanban />} title={p.emptyTitle} description={p.emptyDescription} />;
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <ResponsiveTable
          data={pageData.rows}
          columns={columns}
          getRowKey={(pr) => pr.id}
          rowHref={(pr) => `/dashboard/projects/${pr.id}`}
          empty={
            <EmptyState
              icon={<SearchX />}
              title={p.noMatchesTitle}
              description={p.noMatchesDescription}
              compact
            />
          }
        />
        <Pager page={pageData.page} totalPages={pageData.totalPages} onChange={setPage} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader title={p.title} description={p.description} />

      {projects && projects.length > 0 && !error ? (
        <div className="mb-4 flex flex-col gap-3">
          <FilterTabs value={status} onChange={changeStatus} options={options} ariaLabel={p.filterLabel} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={query}
              onChange={changeQuery}
              debounceMs={200}
              placeholder={p.searchPlaceholder}
            />
            <span className="text-sm text-muted-foreground">
              {interpolate(p.resultsCount, { count: formatNumber(filtered.length, locale) })}
            </span>
          </div>
        </div>
      ) : null}

      {body}
    </div>
  );
}
