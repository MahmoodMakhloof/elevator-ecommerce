"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ClipboardList, Inbox, Loader2, Package, Receipt, RotateCcw, ShoppingBag, SquareStack } from "lucide-react";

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
import { pluralize, resolveImageUrl } from "@/lib/catalog";
import { shortOrderRef } from "@/lib/orders";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  appendPage,
  chipCounts,
  inboxTag,
  invoiceRow,
  isServerKind,
  listsActive,
  mergeFirstPage,
  mergeRows,
  orderPreviewTitle,
  returnBucket,
  returnRow,
  visibleKinds,
  type InboxFilter,
  type InboxRow,
  type InboxTone,
  type RowKind,
} from "@/lib/inbox";
import { formatMoney, placeLabel, type InboxItem as MarketItem } from "@/lib/market";
import { canSeeMoney, canSeeWork, useBusinessRole } from "@/lib/business-role";
import { useAuthStore } from "@/lib/store/auth.store";
import type { UnpaidInvoice } from "@/lib/types/balance";
import type { BusinessHome, InboxBucket, InboxItem, InboxKind } from "@/lib/types/business";
import type { TraderReturn } from "@/lib/types/returns";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

const PAGE_SIZE = 20;
const POLL_MS = 30_000;
type Kind = InboxFilter;

const KIND_ICON: Record<RowKind, typeof Inbox> = {
  PART_REQUEST: Package,
  PART_ORDER: ShoppingBag,
  CABIN_ORDER: SquareStack,
  TENDER: ClipboardList,
  RETURN: RotateCcw,
  INVOICE: Receipt,
};

const FULL_LIST: Record<RowKind, string> = {
  PART_REQUEST: "/dashboard/market",
  PART_ORDER: "/dashboard/orders",
  CABIN_ORDER: "/dashboard/cabin-orders",
  TENDER: "/dashboard/tenders",
  RETURN: "/dashboard/returns",
  INVOICE: "/dashboard/balance",
};

const TONE_CLASS: Record<InboxTone, string> = {
  new: "bg-ink text-ink-foreground",
  active: "bg-action-soft text-action-text",
  done: "bg-success-soft text-success",
  closed: "bg-muted text-muted-foreground",
};

/**
 * Kinds this account receives (the server decides too; /business/home hides the rest), in the
 * app's order. The team role narrows it like the app: ACCOUNTS only the money, SALES no money.
 */
function kindsFor(role: string | undefined, teamRole: ReturnType<typeof useBusinessRole>, isMember = false): RowKind[] {
  const work = canSeeWork(teamRole);
  const money = canSeeMoney(teamRole);
  const out: RowKind[] = [];
  // Tender bids are personal to the account: a team member does not get them.
  if (work && role === "TRADER") out.push("PART_REQUEST", "PART_ORDER", "RETURN", ...(isMember ? [] : (["TENDER"] as RowKind[])));
  if (work && role === "CABIN_MANUFACTURER") out.push("CABIN_ORDER", ...(isMember ? [] : (["TENDER"] as RowKind[])));
  if (money) out.push("INVOICE");
  return out;
}

const OPEN_RETURN = (r: TraderReturn) => {
  const b = returnBucket(r.status);
  return b === "NEW" || b === "ACTIVE";
};

/**
 * One paged section of the unified inbox (status NEW or ACTIVE): page-based append
 * (page n, limit 20); the poll re-reads page 1 only and merges it over what is shown.
 * Rows are cleared when the filter changes, so a stale list never shows under a new chip.
 */
function useSection(status: InboxBucket, kind: Kind, attempt: number, enabled: boolean) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);
  const apiKind: InboxKind | undefined = kind !== "all" && isServerKind(kind) ? kind : undefined;

  useEffect(() => {
    const gen = ++generation.current;
    setItems(null);
    setTotal(0);
    setPage(1);
    setError(null);
    if (!enabled) return;
    const first = (initial: boolean) =>
      apiClient.getBusinessInbox({ page: 1, limit: PAGE_SIZE, status, kind: apiKind }).then(
        (res) => {
          if (gen !== generation.current) return;
          setItems((prev) => (initial ? res.items : mergeFirstPage(prev, res.items, PAGE_SIZE)));
          setTotal(res.total);
          setError(null);
        },
        (err: unknown) => {
          // A failed poll keeps the list on screen; only the first load shows the error.
          if (gen === generation.current && initial) setError(err);
        },
      );
    void first(true);
    const timer = setInterval(() => void first(false), POLL_MS);
    return () => clearInterval(timer);
  }, [status, apiKind, attempt, enabled]);

  const more = useCallback(() => {
    if (loadingMore) return;
    const gen = generation.current;
    const next = page + 1;
    setLoadingMore(true);
    setError(null);
    apiClient
      .getBusinessInbox({ page: next, limit: PAGE_SIZE, status, kind: apiKind })
      .then(
        (res) => {
          if (gen !== generation.current) return;
          setItems((prev) => appendPage(prev ?? [], res.items));
          setTotal(res.total);
          setPage(next);
        },
        (err: unknown) => gen === generation.current && setError(err),
      )
      .finally(() => gen === generation.current && setLoadingMore(false));
  }, [loadingMore, page, status, apiKind]);

  return { items, total, error, loadingMore, more, hasMore: items !== null && items.length < total };
}

/**
 * «الصندوق» on desktop (docs/UX_IA.md §4, S-Trader in the dense density): everything
 * that needs the business, «بانتظار ردّك» then «قيد التنفيذ», in the portal DataTable
 * (amber start bar = new to you), the type chips of GET /business/home (null = hidden;
 * «ينتظر سعرك» = quote requests not priced yet, priced ones under «الكل» only), who is
 * asking on quote requests (open-market inbox), my price, and links to every type's
 * full history. Same tags and wording as the business app (lib/inbox.ts).
 */
export default function InboxPage() {
  const { t, locale } = useI18n();
  const v = t.business.inbox.v2;
  const teamRole = useBusinessRole();
  const audience = useAuthStore((s) => s.portalRole()) ?? undefined;
  const isMember = useAuthStore((s) => s.activeBusiness !== null);
  const roleKinds = useMemo(() => kindsFor(audience, teamRole, isMember), [audience, teamRole, isMember]);
  const serverRoleKinds = useMemo(() => roleKinds.filter(isServerKind), [roleKinds]);
  const [kind, setKind] = useState<Kind>("all");
  const [attempt, setAttempt] = useState(0);
  const [home, setHome] = useState<BusinessHome | null>(null);
  const [fallback, setFallback] = useState<Partial<Record<InboxKind, { NEW: number; ACTIVE: number }>>>({});
  const [market, setMarket] = useState<Map<string, MarketItem>>(new Map());

  const kinds = useMemo<RowKind[]>(() => {
    const server = visibleKinds(serverRoleKinds, home);
    return roleKinds.filter((k) => !isServerKind(k) || server.includes(k));
  }, [roleKinds, serverRoleKinds, home]);
  useEffect(() => {
    if (kind !== "all" && !kinds.includes(kind)) setKind("all");
  }, [kind, kinds]);

  // Server sections run for «الكل» and the server kinds; returns and invoices come from their own endpoints.
  const serverOn = serverRoleKinds.length > 0 && (kind === "all" || isServerKind(kind));
  const waiting = useSection("NEW", kind, attempt, serverOn);
  const waitingItems = serverOn ? waiting.items : [];
  const waitingMore = serverOn && waiting.hasMore;
  const activeOn = serverOn && listsActive(kind) && waiting.items !== null && !waiting.hasMore;
  const active = useSection("ACTIVE", kind, attempt, activeOn);

  // Open returns on my orders and unpaid dues invoices (as the app's inbox), polled with the rest.
  const wantsReturns = roleKinds.includes("RETURN") && (kind === "all" || kind === "RETURN");
  const wantsInvoices = roleKinds.includes("INVOICE");
  const [returns, setReturns] = useState<TraderReturn[] | null>(null);
  const [invoices, setInvoices] = useState<UnpaidInvoice[] | null>(null);
  const [extraError, setExtraError] = useState<unknown>(null);
  useEffect(() => {
    let cancelled = false;
    const load = (initial: boolean) => {
      if (roleKinds.includes("RETURN"))
        apiClient.getTraderReturns().then(
          (rows) => !cancelled && setReturns(rows.filter(OPEN_RETURN)),
          (err: unknown) => !cancelled && initial && setExtraError(err),
        );
      else setReturns([]);
      if (wantsInvoices)
        apiClient.getMyPosition().then(
          (p) => !cancelled && setInvoices(p?.unpaidInvoices ?? []),
          (err: unknown) => !cancelled && initial && setExtraError(err),
        );
      else setInvoices([]);
    };
    setExtraError(null);
    load(true);
    const timer = setInterval(() => load(false), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [roleKinds, wantsInvoices, attempt]);

  // Chip counts: GET /business/home (polled; counts only, not the lists). Older servers: limit=1 per type and status.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      apiClient.getBusinessHome().then(
        (h) => !cancelled && setHome(h),
        () =>
          Promise.all(
            serverRoleKinds.map((k) =>
              Promise.all(
                (["NEW", "ACTIVE"] as const).map((status) => apiClient.getBusinessInbox({ page: 1, limit: 1, status, kind: k }).then((r) => r.total)),
              )
                .then(([n, a]) => [k, { NEW: n, ACTIVE: a }] as const)
                .catch(() => null),
            ),
          ).then((rows) => {
            if (cancelled) return;
            const next: Partial<Record<InboxKind, { NEW: number; ACTIVE: number }>> = {};
            for (const row of rows) if (row) next[row[0]] = row[1];
            setFallback(next);
          }),
      );
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [serverRoleKinds, attempt]);

  // Photo, place, quantity, requester type, «seen» and my price for quote requests.
  const loadMarket = useCallback(() => {
    if (!roleKinds.includes("PART_REQUEST")) return;
    Promise.all([apiClient.getMarketInbox("new").catch(() => null), apiClient.getMarketInbox("offered").catch(() => null)]).then(([fresh, offered]) => {
      const map = new Map<string, MarketItem>();
      for (const it of [...((offered?.items as MarketItem[]) ?? []), ...((fresh?.items as MarketItem[]) ?? [])]) map.set(it.id, it);
      setMarket(map);
    });
  }, [roleKinds]);
  useEffect(() => {
    loadMarket();
    const timer = setInterval(loadMarket, POLL_MS);
    return () => clearInterval(timer);
  }, [loadMarket, attempt]);

  const counts = chipCounts(kinds.filter(isServerKind), home, fallback);
  const returnCount = roleKinds.includes("RETURN") && returns ? returns.length : 0;
  const invoiceCount = wantsInvoices && invoices ? invoices.length : 0;
  const byKind: Partial<Record<RowKind, number | undefined>> = {
    ...counts.byKind,
    RETURN: returns ? returnCount : undefined,
    INVOICE: invoices ? invoiceCount : undefined,
  };
  const filterOptions: FilterOption<Kind>[] = [
    { value: "all", label: v.filters.all, count: counts.all + returnCount + invoiceCount },
    ...kinds.map((k) => ({ value: k as Kind, label: v.filters[k], count: byKind[k] })),
  ];

  // Rows: server pages + the added sources, merged without jumping (lib/inbox mergeRows).
  const openReturns = wantsReturns ? (returns ?? []).map(returnRow) : [];
  const newExtra = [...openReturns.filter((r) => r.bucket === "NEW"), ...(wantsInvoices && (kind === "all" || kind === "INVOICE") ? (invoices ?? []).map(invoiceRow) : [])];
  const activeExtra = listsActive(kind) ? openReturns.filter((r) => r.bucket === "ACTIVE") : [];
  const waitingRows = waitingItems ? mergeRows(waitingItems, newExtra, !waitingMore) : null;
  const activeRows = mergeRows(activeOn ? (active.items ?? []) : [], activeExtra, !activeOn || !active.hasMore);
  const extrasLoading = (wantsReturns && returns === null) || (wantsInvoices && invoices === null);

  const titleOf = (i: InboxRow) => {
    const ordered = orderPreviewTitle(i, locale === "ar");
    if (ordered) return ordered;
    if (i.kind === "PART_ORDER" || i.kind === "CABIN_ORDER" || i.kind === "RETURN" || i.kind === "INVOICE")
      return interpolate(v.titles[i.kind], { number: i.kind === "INVOICE" ? i.title : shortOrderRef(i.kind === "RETURN" ? i.title : (i.reference ?? i.title)) });
    return i.title;
  };
  const metaOf = (i: InboxRow, m: MarketItem | undefined) => {
    if (i.kind === "RETURN") return i.reference ?? v.kinds.RETURN;
    if (i.kind === "INVOICE") return i.deadline ? interpolate(v.invoiceDue, { date: formatDate(i.deadline, { locale }) }) : v.kinds.INVOICE;
    if (i.kind === "PART_ORDER" && i.preview) {
      const more = i.preview.lines - 1;
      return [interpolate(v.titles.PART_ORDER, { number: shortOrderRef(i.reference ?? i.title) }), more > 0 ? pluralize(more, v.moreItems, locale) : null].filter(Boolean).join(" · ");
    }
    if (!m) return t.business.inbox.kinds[i.kind];
    const lines = m.lineCount ?? 1;
    return [placeLabel(m, locale), lines > 1 ? pluralize(lines, v.lines, locale) : pluralize(m.quantity, v.pieces, locale)].filter(Boolean).join(" · ");
  };

  const columns: ResponsiveColumn<InboxRow>[] = [
    {
      key: "item",
      header: v.columns.item,
      mobile: "title",
      cell: (i) => {
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        const Icon = KIND_ICON[i.kind];
        const meta = metaOf(i, m);
        const photo = m?.images?.[0] ?? resolveImageUrl(i.preview?.image);
        return (
          <span className="flex items-center gap-3">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="size-10 shrink-0 rounded-lg bg-photo object-cover" loading="lazy" />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
            )}
            <span className="flex min-w-0 flex-col gap-0.5">
              {/* On phone cards two lines, so «× 4» and «وصنفان آخران» are never cut off. */}
              <span className="font-semibold max-md:line-clamp-2 md:truncate">{titleOf(i)}</span>
              <span className="text-xs font-normal text-muted-foreground max-md:line-clamp-2 md:truncate">{meta}</span>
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
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        const tag = inboxTag(i, m?.myOffer?.status === "ACTIVE");
        return <span className={cn("inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold", TONE_CLASS[tag.tone])}>{v.tags[tag.key]}</span>;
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
      cell: (i) => (i.kind === "INVOICE" ? <span className="text-muted-foreground">—</span> : <DateText value={i.createdAt} relative className="text-muted-foreground tabular" />),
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
        if (i.kind === "INVOICE" && i.amount !== undefined) return <span className="price-ltr font-bold">{formatCurrency(i.amount, locale)}</span>;
        const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
        const offer = m?.myOffer?.status === "ACTIVE" ? m.myOffer : null;
        if (!offer || !m) return <span className="text-muted-foreground">—</span>;
        return <span className="price-ltr font-bold">{formatMoney(offer.minPrice, offer.currency, m.country.currencyDecimals, locale)}</span>;
      },
    },
  ];

  const isFresh = (i: InboxRow) => {
    if (i.bucket !== "NEW") return false;
    const m = i.kind === "PART_REQUEST" ? market.get(i.sourceId) : undefined;
    return m ? !m.seen : true;
  };

  const retry = () => setAttempt((n) => n + 1);
  const firstError = (serverOn && waiting.error && !waiting.items ? waiting.error : null) ?? (!serverOn ? extraError : null);
  const activeError = activeOn && active.error && !active.items ? active.error : null;
  const activeSettled = !activeOn || active.items !== null || activeError !== null;
  const nothing =
    waitingRows !== null && waitingRows.length === 0 && !extrasLoading && activeSettled && !activeError && activeRows.length === 0;

  const section = (label: string, rows: InboxRow[], total: number, s: ReturnType<typeof useSection>, sOn: boolean, accent: boolean) =>
    rows.length ? (
      <section className="flex flex-col gap-3" aria-label={label}>
        <h2 className="text-sm font-semibold text-muted-foreground tabular">{`${label} · ${total}`}</h2>
        <DataTable
          caption={interpolate(v.caption, { section: label })}
          data={rows}
          columns={columns}
          getRowKey={(i) => i.id}
          rowHref={(i) => i.link}
          rowAccent={accent ? isFresh : undefined}
        />
        {sOn && s.error && s.items ? <ErrorState compact error={s.error} onRetry={s.more} /> : null}
        {sOn && s.hasMore && !s.error ? (
          <Button variant="ghost" className="self-center" onClick={s.more} disabled={s.loadingMore} aria-busy={s.loadingMore}>
            {s.loadingMore ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {v.showMore}
          </Button>
        ) : null}
      </section>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={v.title} description={t.business.inbox.description} className="mb-0 md:mb-0" />

      {kinds.length > 1 ? <FilterTabs value={kind} onChange={setKind} options={filterOptions} ariaLabel={v.typeLabel} /> : null}

      {firstError ? (
        <ErrorState title={t.business.inbox.loadError} error={firstError} onRetry={retry} />
      ) : waitingRows === null || (waitingRows.length === 0 && (!activeSettled || extrasLoading)) ? (
        <LoadingState variant="page" />
      ) : nothing ? (
        <EmptyState icon={<Inbox />} title={kind === "all" ? v.emptyTitle : t.business.inbox.emptyFiltered} description={kind === "all" ? v.emptyDescription : undefined} />
      ) : (
        <>
          {section(v.waiting, waitingRows, (serverOn ? waiting.total : 0) + newExtra.length, waiting, serverOn, true)}
          {waitingMore ? null : section(v.active, activeRows, (activeOn ? active.total : 0) + activeExtra.length, active, activeOn, false)}
          {activeError ? <ErrorState compact title={v.activeError} error={activeError} onRetry={retry} /> : null}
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
