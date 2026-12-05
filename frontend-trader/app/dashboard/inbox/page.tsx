"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ClipboardList, Inbox, Package, ShoppingBag, SquareStack } from "lucide-react";

import {
  DataTable,
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import { flag, formatMoney, placeLabel, type InboxItem as MarketItem } from "@/lib/market";
import { useAuthStore } from "@/lib/store/auth.store";
import { INBOX_KINDS, type InboxBucket, type InboxItem, type InboxKind } from "@/lib/types/business";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;
const POLL_MS = 30_000;
type Kind = "all" | InboxKind;
type Section = "NEW" | "ACTIVE";

const KIND_ICON: Record<InboxKind, typeof Inbox> = {
  PART_REQUEST: Package,
  PART_ORDER: ShoppingBag,
  CABIN_ORDER: SquareStack,
  TENDER: ClipboardList,
};

const FULL_LIST: Record<InboxKind, string> = {
  PART_REQUEST: "/dashboard/market",
  PART_ORDER: "/dashboard/orders",
  CABIN_ORDER: "/dashboard/cabin-orders",
  TENDER: "/dashboard/tenders",
};

/** Kinds this account receives (the server decides too; this only hides empty filters). */
function kindsFor(role: string | undefined): InboxKind[] {
  if (role === "TRADER") return ["PART_REQUEST", "PART_ORDER", "TENDER"];
  if (role === "CABIN_MANUFACTURER") return ["CABIN_ORDER"];
  return [...INBOX_KINDS];
}

/** One paged section of the unified inbox (status NEW or ACTIVE). */
function useSection(status: InboxBucket, kind: Kind, attempt: number, enabled: boolean) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setPage(1);
  }, [kind]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () =>
      apiClient
        .getBusinessInbox({ page: 1, limit: PAGE_SIZE * page, status, kind: kind === "all" ? undefined : kind })
        .then(
          (res) => {
            if (cancelled) return;
            setItems(res.items);
            setTotal(res.total);
            setError(null);
          },
          (err: unknown) => !cancelled && setError(err),
        );
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [status, kind, page, attempt, enabled]);

  return { items, total, error, more: () => setPage((p) => p + 1), hasMore: (items?.length ?? 0) < total };
}

/**
 * «الصندوق» on desktop (docs/UX_IA.md §4, S-Trader in the dense density): everything
 * that needs the business, «بانتظار ردّك» then «قيد التنفيذ», in the portal DataTable
 * (amber start bar = new to you), a type filter with waiting counts, who is asking
 * on quote requests (open-market inbox), my price, and links to every type's full
 * history. GET /business/inbox (NEW / ACTIVE), counts via `limit=1` per type.
 */
export default function InboxPage() {
  const { t, locale } = useI18n();
  const v = t.business.inbox.v2;
  const user = useAuthStore((s) => s.user);
  const kinds = useMemo(() => kindsFor(user?.role), [user?.role]);
  const [kind, setKind] = useState<Kind>("all");
  const [attempt, setAttempt] = useState(0);
  const [counts, setCounts] = useState<Partial<Record<InboxKind, number>>>({});
  const [market, setMarket] = useState<Map<string, MarketItem>>(new Map());

  const waiting = useSection("NEW", kind, attempt, true);
  const active = useSection("ACTIVE", kind, attempt, waiting.items !== null && !waiting.hasMore);

  // Waiting count per type for the filter labels.
  useEffect(() => {
    let cancelled = false;
    // One call on servers with GET /business/home; older servers: one limit=1 page per type.
    const viaHome = apiClient.getBusinessHome().then((home) => kinds.map((k) => [k, home.byKind[k]?.NEW ?? 0] as const));
    viaHome.catch(() => null).then((fromHome) => fromHome ?? Promise.all(
      kinds.map((k) =>
        apiClient
          .getBusinessInbox({ page: 1, limit: 1, status: "NEW", kind: k })
          .then((r) => [k, r.total] as const)
          .catch(() => null),
      ),
    )).then((rows) => {
      if (cancelled) return;
      const next: Partial<Record<InboxKind, number>> = {};
      for (const row of rows) if (row) next[row[0]] = row[1];
      setCounts(next);
    });
    return () => {
      cancelled = true;
    };
  }, [kinds, attempt]);

  // Photo, place, quantity, requester type, «seen» and my price for quote requests.
  const loadMarket = useCallback(() => {
    if (!kinds.includes("PART_REQUEST")) return;
    Promise.all([apiClient.getMarketInbox("new").catch(() => null), apiClient.getMarketInbox("offered").catch(() => null)]).then(([fresh, offered]) => {
      const map = new Map<string, MarketItem>();
      for (const it of [...((offered?.items as MarketItem[]) ?? []), ...((fresh?.items as MarketItem[]) ?? [])]) map.set(it.id, it);
      setMarket(map);
    });
  }, [kinds]);
  useEffect(() => {
    loadMarket();
    const timer = setInterval(loadMarket, POLL_MS);
    return () => clearInterval(timer);
  }, [loadMarket, attempt]);

  const waitingTotal = Object.values(counts).reduce<number>((a, b) => a + (b ?? 0), 0);
  const filterOptions: FilterOption<Kind>[] = [
    { value: "all", label: v.filters.all, count: waitingTotal },
    ...kinds.map((k) => ({ value: k as Kind, label: v.filters[k], count: counts[k] })),
  ];

  const titleOf = (i: InboxItem) =>
    i.kind === "PART_ORDER" || i.kind === "CABIN_ORDER" ? interpolate(v.titles[i.kind], { number: i.reference ?? i.title }) : i.title;

  const columns: ResponsiveColumn<InboxItem>[] = [
    {
      key: "item",
      header: v.columns.item,
      mobile: "title",
      cell: (i) => {
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        const Icon = KIND_ICON[i.kind];
        const lines = m?.lineCount ?? 1;
        const meta = m
          ? [`${flag(m.countryCode)} ${placeLabel(m, locale)}`, lines > 1 ? interpolate(v.lines, { count: lines }) : interpolate(v.pieces, { count: m.quantity })]
              .filter(Boolean)
              .join(" · ")
          : t.business.inbox.kinds[i.kind];
        return (
          <span className="flex items-center gap-3">
            {m?.images?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.images[0]} alt="" className="size-10 shrink-0 rounded-lg bg-muted object-cover" loading="lazy" />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
            )}
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-semibold">{titleOf(i)}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">{meta}</span>
            </span>
          </span>
        );
      },
    },
    {
      key: "needed",
      header: v.columns.needed,
      mobile: "badge",
      cell: (i) => {
        const section: Section = i.bucket === "NEW" ? "NEW" : "ACTIVE";
        return (
          <span
            className={cn(
              "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold",
              section === "NEW" ? "bg-ink text-ink-foreground" : "bg-action-soft text-action-text",
            )}
          >
            {v.tags[i.kind][section]}
          </span>
        );
      },
    },
    {
      key: "who",
      header: v.columns.who,
      cell: (i) => {
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        if (!m) return <span className="text-muted-foreground">—</span>;
        const who = m.requester?.proType === "TECHNICIAN" ? v.who.TECHNICIAN : m.requester?.proType === "COMPANY" ? v.who.COMPANY : v.who.CUSTOMER;
        return <span className="inline-flex whitespace-nowrap rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{who}</span>;
      },
    },
    {
      key: "received",
      header: v.columns.received,
      cell: (i) => <DateText value={i.createdAt} relative className="text-muted-foreground tabular" />,
    },
    {
      key: "deadline",
      header: v.columns.deadline,
      mobile: "hidden",
      cell: (i) => <DateText value={i.deadline} withTime className="text-muted-foreground tabular" fallback="—" />,
    },
    {
      key: "price",
      header: v.columns.price,
      className: "text-end",
      cell: (i) => {
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        const offer = m?.myOffer?.status === "ACTIVE" ? m.myOffer : null;
        if (!offer || !m) return <span className="text-muted-foreground">—</span>;
        return <span className="price-ltr font-bold">{formatMoney(offer.minPrice, offer.currency, m.country.currencyDecimals, locale)}</span>;
      },
    },
  ];

  const isFresh = (i: InboxItem) => {
    if (i.bucket !== "NEW") return false;
    const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
    return m ? !m.seen : true;
  };

  const retry = () => setAttempt((n) => n + 1);
  const subtitle = user?.role === "CABIN_MANUFACTURER" ? v.roleFactory : user?.role === "TRADER" ? v.roleTrader : "";
  const firstError = waiting.error && !waiting.items ? waiting.error : null;
  const nothing = waiting.items !== null && waiting.items.length === 0 && (active.items?.length ?? 0) === 0;

  const section = (label: string, s: ReturnType<typeof useSection>, accent: boolean) =>
    s.items && s.items.length ? (
      <section className="flex flex-col gap-3" aria-label={label}>
        <h2 className="text-sm font-semibold text-muted-foreground tabular">{`${label} · ${s.total}`}</h2>
        <DataTable
          caption={interpolate(v.caption, { section: label })}
          data={s.items}
          columns={columns}
          getRowKey={(i) => i.id}
          rowHref={(i) => i.link}
          rowAccent={accent ? isFresh : undefined}
        />
        {s.hasMore ? (
          <Button variant="ghost" className="self-center" onClick={s.more}>
            {v.showMore}
          </Button>
        ) : null}
      </section>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={v.title} description={subtitle || t.business.inbox.description} className="mb-0 md:mb-0" />

      {kinds.length > 1 ? <FilterTabs value={kind} onChange={setKind} options={filterOptions} ariaLabel={v.typeLabel} /> : null}

      {firstError ? (
        <ErrorState title={t.business.inbox.loadError} error={firstError} onRetry={retry} />
      ) : waiting.items === null ? (
        <LoadingState variant="page" />
      ) : nothing ? (
        <EmptyState icon={<Inbox />} title={kind === "all" ? v.emptyTitle : t.business.inbox.emptyFiltered} description={kind === "all" ? v.emptyDescription : undefined} />
      ) : (
        <>
          {section(v.waiting, waiting, true)}
          {section(v.active, active, false)}
        </>
      )}

      <nav aria-label={v.history} className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">{v.history}</h2>
        <ul className="overflow-hidden rounded-2xl bg-card shadow-1">
          {(kind === "all" ? kinds : kinds.filter((k) => k === kind)).map((k) => (
            <li key={k} className="border-b border-divider last:border-0">
              <Link
                href={FULL_LIST[k]}
                className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm font-medium transition-colors duration-200 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {v.fullList[k]}
                <ChevronLeft className="size-5 text-muted-foreground ltr:rotate-180" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
