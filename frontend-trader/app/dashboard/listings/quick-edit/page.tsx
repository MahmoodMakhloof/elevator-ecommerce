"use client";

import * as React from "react";
import { toast } from "react-hot-toast";
import { AlertTriangle, ChevronDown, Info, Library, RefreshCw, Save, SearchX } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { CatalogPickerDialog } from "@/components/listings/quick-edit/catalog-picker-dialog";
import { ItemDetailsDialog } from "@/components/listings/quick-edit/item-details-dialog";
import { ItemThumb } from "@/components/listings/item-thumb";
import {
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  SearchInput,
  useConfirm,
} from "@/components/portal";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient, type ImportPreviewRow, type ImportResult } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { pluralize, localizedBrand, localizedDescription, localizedName, secondaryDescription, secondaryName } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import { toLatinDigits } from "@/lib/latin-digits";
import {
  QUICK_EDIT_BATCH,
  addCatalog,
  chunk,
  evaluateRow,
  groupByCategory,
  rowsToSave,
  type Draft,
  type QuickRow,
  type RowEval,
  type RowState,
} from "@/lib/quick-edit";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn, formatNumber } from "@/lib/utils";

type Filter = "ALL" | "CHANGED" | "INCOMPLETE" | "EMPTY" | "REVIEW" | "ERRORS";

/** Rows rendered per category before «show more»; the full catalog is ~1,300 rows of inputs. */
const CATEGORY_PAGE = 60;
const DRAFT_KEY = (userId: string) => `trader-quick-edit:v1:${userId}`;

type Named = { name?: string | null; nameAr?: string | null };
type ItemFields = Named & {
  id: string;
  images?: unknown;
  description?: string | null;
  descriptionAr?: string | null;
  brand?: string | null;
  brandAr?: string | null;
  brandRef?: Named | null;
  category?: (Named & { id: string }) | null;
};
type ListingResponse = {
  id: string;
  itemId: string;
  supplierPrice: number | string;
  stock: number;
  status: "ACTIVE" | "INACTIVE" | "PENDING_REVIEW";
  item: ItemFields;
};
type CatalogItem = ItemFields;

const INCOMPLETE: RowState[] = ["noPrice", "noStock", "cleared"];
const hasError = (v?: ImportPreviewRow) => Boolean(v && (v.error || v.errorCode));

export default function QuickEditPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <QuickEdit />
    </RoleGate>
  );
}

function QuickEdit() {
  const { t, locale } = useI18n();
  const q = t.listings.quickEdit;
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const { confirm, confirmDialog } = useConfirm();

  const [rows, setRows] = React.useState<QuickRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<unknown>(null);
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  /** Last check's verdict per item; rows edited since are in `stale`. */
  const [verdicts, setVerdicts] = React.useState<Record<string, ImportPreviewRow>>({});
  const [stale, setStale] = React.useState<Set<string>>(new Set());
  const [catalog, setCatalog] = React.useState<QuickRow[] | null>(null);
  const [catalogLoading, setCatalogLoading] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<Filter>("ALL");
  const [search, setSearch] = React.useState("");
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());
  const [limits, setLimits] = React.useState<Record<string, number>>({});
  const [checking, setChecking] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [restored, setRestored] = React.useState(false);
  const [details, setDetails] = React.useState<QuickRow | null>(null);
  const draftReady = React.useRef(false);

  const listingRow = React.useCallback(
    (l: ListingResponse): QuickRow => ({
      itemId: l.itemId,
      name: localizedName(l.item, locale) || l.itemId,
      secondary: secondaryName(l.item, locale),
      description: localizedDescription(l.item, locale),
      descriptionOther: secondaryDescription(l.item, locale),
      brand: localizedBrand(l.item, locale),
      images: l.item.images,
      categoryId: l.item.category?.id ?? "",
      categoryName: localizedName(l.item.category, locale),
      listing: { id: l.id, price: Number(l.supplierPrice), stock: l.stock, status: l.status },
    }),
    [locale],
  );
  const catalogRow = React.useCallback(
    (i: CatalogItem): QuickRow => ({
      itemId: i.id,
      name: localizedName(i, locale) || i.id,
      secondary: secondaryName(i, locale),
      description: localizedDescription(i, locale),
      descriptionOther: secondaryDescription(i, locale),
      brand: localizedBrand(i, locale),
      images: i.images,
      categoryId: i.category?.id ?? "",
      categoryName: localizedName(i.category, locale),
      listing: null,
    }),
    [locale],
  );

  const fetchCatalog = React.useCallback(async () => {
    const items: CatalogItem[] = await apiClient.getAvailableItemsForListing();
    const list = (Array.isArray(items) ? items : []).map(catalogRow);
    setCatalog(list);
    return list;
  }, [catalogRow]);

  const fetchListings = React.useCallback(async () => {
    const data: ListingResponse[] = await apiClient.getListings();
    return (Array.isArray(data) ? data : []).map(listingRow);
  }, [listingRow]);

  // First load: own listings, then any unsaved work from last time.
  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      let next = await fetchListings();
      let saved: { drafts?: Record<string, Draft>; added?: string[] } | null = null;
      try {
        const raw = userId ? window.localStorage.getItem(DRAFT_KEY(userId)) : null;
        saved = raw ? JSON.parse(raw) : null;
      } catch {
        saved = null;
      }
      if (saved?.added?.length) {
        const wanted = new Set(saved.added);
        const cat = await fetchCatalog().catch(() => [] as QuickRow[]);
        next = addCatalog(
          next,
          cat.filter((r) => wanted.has(r.itemId)),
          null,
        );
      }
      const known = new Set(next.map((r) => r.itemId));
      const restoredDrafts = Object.fromEntries(
        Object.entries(saved?.drafts ?? {}).filter(([id]) => known.has(id)),
      );
      setRows(next);
      setDrafts(restoredDrafts);
      setRestored(Object.keys(restoredDrafts).length > 0);
      draftReady.current = true;
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [fetchListings, fetchCatalog, userId]);

  React.useEffect(() => {
    if (userId) load();
  }, [load, userId]);

  // ---- derived -------------------------------------------------------------
  const evals = React.useMemo(() => {
    const map = new Map<string, RowEval>();
    for (const r of rows) map.set(r.itemId, evaluateRow(r, drafts[r.itemId]));
    return map;
  }, [rows, drafts]);

  const payload = React.useMemo(() => rowsToSave(rows, drafts), [rows, drafts]);
  const counts = React.useMemo(() => {
    const c = { ALL: rows.length, CHANGED: 0, INCOMPLETE: 0, EMPTY: 0, REVIEW: 0, ERRORS: 0, noPrice: 0, noStock: 0, cleared: 0, invalid: 0 };
    for (const r of rows) {
      const e = evals.get(r.itemId)!;
      const v = stale.has(r.itemId) ? undefined : verdicts[r.itemId];
      if (e.changed) c.CHANGED++;
      if (INCOMPLETE.includes(e.state)) c.INCOMPLETE++;
      if (e.state === "empty") c.EMPTY++;
      if (e.state === "noPrice") c.noPrice++;
      if (e.state === "noStock") c.noStock++;
      if (e.state === "cleared") c.cleared++;
      if (e.state === "invalid") c.invalid++;
      if (v?.verdict === "REVIEW" && !hasError(v)) c.REVIEW++;
      if (e.state === "invalid" || hasError(v)) c.ERRORS++;
    }
    return c;
  }, [rows, evals, verdicts, stale]);

  const visibleRows = React.useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((r) => {
      const e = evals.get(r.itemId)!;
      const v = stale.has(r.itemId) ? undefined : verdicts[r.itemId];
      if (filter === "CHANGED" && !e.changed) return false;
      if (filter === "INCOMPLETE" && !INCOMPLETE.includes(e.state)) return false;
      if (filter === "EMPTY" && e.state !== "empty") return false;
      if (filter === "REVIEW" && !(v?.verdict === "REVIEW" && !hasError(v))) return false;
      if (filter === "ERRORS" && !(e.state === "invalid" || hasError(v))) return false;
      if (!s) return true;
      return [r.name, r.secondary, r.categoryName].some((x) => x.toLowerCase().includes(s));
    });
  }, [rows, evals, verdicts, stale, filter, search]);

  const groups = React.useMemo(() => groupByCategory(visibleRows, locale), [visibleRows, locale]);
  const allGroups = React.useMemo(() => groupByCategory(rows, locale), [rows, locale]);
  const progress = React.useMemo(() => {
    const map = new Map<string, { priced: number; total: number }>();
    for (const g of allGroups) {
      map.set(g.id, {
        total: g.rows.length,
        priced: g.rows.filter((r) => evals.get(r.itemId)!.price !== null).length,
      });
    }
    return map;
  }, [allGroups, evals]);

  const remainingCatalog = React.useMemo(() => {
    if (!catalog) return [];
    const have = new Set(rows.map((r) => r.itemId));
    return catalog.filter((r) => !have.has(r.itemId));
  }, [catalog, rows]);

  const dirty = Object.keys(drafts).length > 0 || rows.some((r) => !r.listing);

  // ---- unsaved work: kept per user in this browser, and a leave warning ----
  React.useEffect(() => {
    if (!userId || !draftReady.current) return;
    const added = rows.filter((r) => !r.listing).map((r) => r.itemId);
    try {
      if (Object.keys(drafts).length === 0 && added.length === 0) window.localStorage.removeItem(DRAFT_KEY(userId));
      else window.localStorage.setItem(DRAFT_KEY(userId), JSON.stringify({ drafts, added }));
    } catch {
      /* storage full or blocked: the page still works, just without the safety net */
    }
  }, [drafts, rows, userId]);

  React.useEffect(() => {
    if (payload.length === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [payload.length]);

  // ---- actions -------------------------------------------------------------
  const edit = (itemId: string, field: keyof Draft, typed: string) => {
    const value = toLatinDigits(typed);
    setDrafts((d) => ({ ...d, [itemId]: { ...d[itemId], [field]: value } }));
    setStale((s) => (s.has(itemId) ? s : new Set(s).add(itemId)));
  };

  const discardDrafts = () => {
    setDrafts({});
    setVerdicts({});
    setStale(new Set());
    setRows((current) => current.filter((r) => r.listing));
    setRestored(false);
  };

  const openPicker = async () => {
    setPickerOpen(true);
    if (catalog) return;
    setCatalogLoading(true);
    try {
      await fetchCatalog();
    } catch (error) {
      setPickerOpen(false);
      toast.error(getErrorMessage(error, t, q.catalogLoadFailed));
    } finally {
      setCatalogLoading(false);
    }
  };

  // «أضف من كتالوج مونترا» on an empty «منتجاتي» comes with ?add=catalog: the picker opens by itself, once.
  const autoPicker = React.useRef(false);
  React.useEffect(() => {
    if (loading || loadError || autoPicker.current) return;
    autoPicker.current = true;
    if (new URLSearchParams(window.location.search).get("add") !== "catalog") return;
    window.history.replaceState(null, "", window.location.pathname);
    void openPicker();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, loadError]);

  const handleAdd = (categoryIds: string[] | null) => {
    const before = rows.length;
    const next = addCatalog(rows, catalog ?? [], categoryIds);
    setRows(next);
    setPickerOpen(false);
    toast.success(interpolate(q.added, { n: formatNumber(next.length - before, locale) }), { duration: 6000 });
  };

  /** Dry run in batches; verdicts land on the rows. */
  const runCheck = async () => {
    const batches = chunk(payload, QUICK_EDIT_BATCH);
    const merged: ImportPreviewRow[] = [];
    for (const batch of batches) merged.push(...(await apiClient.previewQuickEdit(batch)).rows);
    setVerdicts(Object.fromEntries(merged.map((r) => [r.item_id, r])));
    setStale(new Set());
    return merged;
  };

  const handleCheck = async () => {
    if (payload.length === 0 || counts.invalid > 0) return;
    setChecking(true);
    try {
      await runCheck();
      toast.success(q.checkedOk);
    } catch (error) {
      toast.error(getErrorMessage(error, t, q.checkFailed));
    } finally {
      setChecking(false);
    }
  };

  const handleSave = async () => {
    if (payload.length === 0 || counts.invalid > 0) return;
    setSaving(true);
    try {
      const preview = await runCheck();
      const n = (x: number) => formatNumber(x, locale);
      const fresh = preview.filter((r) => !hasError(r) && r.change === "NEW").length;
      const updates = preview.filter((r) => !hasError(r) && r.change === "UPDATE").length;
      const review = preview.filter((r) => !hasError(r) && r.verdict === "REVIEW").length;
      const errors = preview.filter(hasError).length;
      const noStock = payload.filter((p) => p.stock === null).length;
      const lines = [
        fresh ? interpolate(q.confirmNew, { n: n(fresh) }) : null,
        updates ? interpolate(q.confirmUpdate, { n: n(updates) }) : null,
        review ? interpolate(q.confirmReview, { n: n(review) }) : null,
        noStock ? interpolate(q.confirmNoStock, { n: n(noStock) }) : null,
        errors ? interpolate(q.confirmErrors, { n: n(errors) }) : null,
      ].filter(Boolean) as string[];
      const { confirmed } = await confirm({
        title: q.confirmTitle,
        description: (
          <ul className="list-disc space-y-1 ps-5">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ),
        confirmLabel: q.confirmSave,
      });
      if (!confirmed) return;

      const total: ImportResult = { created: 0, updated: 0, flagged: 0, unchanged: 0, skipped: 0, excluded: 0, errors: [], rowErrors: [] };
      const failedIds = new Set<string>();
      for (const batch of chunk(payload, QUICK_EDIT_BATCH)) {
        const r = await apiClient.saveQuickEdit(batch);
        total.created += r.created;
        total.updated += r.updated;
        total.flagged += r.flagged;
        total.errors.push(...(r.errors ?? []));
        for (const e of r.rowErrors ?? []) failedIds.add(e.itemId);
      }

      // No zero counts in the toast: only name what actually changed, with proper Arabic plurals.
      const parts = [
        total.created ? pluralize(total.created, q.savedNew, locale, n) : null,
        total.updated ? pluralize(total.updated, q.savedUpdated, locale, n) : null,
      ].filter(Boolean) as string[];
      let message = interpolate(q.saved, { parts: parts.length ? parts.join(q.savedJoin) : "—" });
      if (total.flagged) message += interpolate(q.savedFlagged, { n: n(total.flagged) });
      if (failedIds.size) {
        message += interpolate(q.savedErrors, { n: n(failedIds.size) });
        toast(message, { duration: 8000, icon: <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" /> });
      } else {
        toast.success(message, { duration: 6000 });
      }

      // Keep only what was not saved: failed rows and rows that were never sent.
      const sent = new Set(payload.map((p) => p.itemId));
      const listings = await fetchListings();
      const listed = new Set(listings.map((r) => r.itemId));
      setRows((current) => [...listings, ...current.filter((r) => !r.listing && !listed.has(r.itemId))]);
      setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([id]) => !sent.has(id) || failedIds.has(id))));
      setVerdicts((v) => Object.fromEntries(Object.entries(v).filter(([id]) => failedIds.has(id))));
      setRestored(false);
    } catch (error) {
      toast.error(getErrorMessage(error, t, q.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  // Enter moves price → stock → next row's price, like a spreadsheet.
  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>, index: number, field: "price" | "stock") => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const target =
      field === "price"
        ? document.querySelector<HTMLInputElement>(`[data-qe-row="${index}"][data-qe="stock"]`)
        : document.querySelector<HTMLInputElement>(`[data-qe-row="${index + 1}"][data-qe="price"]`);
    target?.focus();
    target?.select();
  };

  // ---- rendering -----------------------------------------------------------
  // «أعلى من متوسط السوق بـ X%»: says what the price was compared with (market median, or the supplier's own last price).
  const deviationText = (v: ImportPreviewRow): string | null => {
    if (typeof v.deviationPct !== "number" || !Number.isFinite(v.deviationPct)) return null;
    const pct = Math.round(Math.abs(v.deviationPct));
    if (pct < 1) return null;
    const above = v.deviationPct > 0;
    const own = v.basis === "OWN_LAST";
    const key = own
      ? above ? "deviationAboveOwn" : "deviationBelowOwn"
      : above ? "deviationAboveMarket" : "deviationBelowMarket";
    return interpolate(t.listings[key], { pct: formatNumber(pct, locale) });
  };

  const stateBadge = (row: QuickRow, ev: RowEval) => {
    const v = stale.has(row.itemId) ? undefined : verdicts[row.itemId];
    if (ev.state === "invalid") return <Badge variant="danger">{q.stateInvalid}</Badge>;
    if (v && ev.changed) {
      if (hasError(v)) {
        return (
          <span className="flex flex-col items-start gap-0.5">
            <Badge variant="danger">{t.listings.importVerdictError}</Badge>
            <bdi dir="auto" className="text-xs text-destructive">
              {(v.errorCode && t.listings.importErrors[v.errorCode]) || v.error}
            </bdi>
          </span>
        );
      }
      if (v.verdict === "REVIEW")
        return (
          <span className="flex flex-col items-start gap-0.5">
            <Badge variant="info">{t.listings.importVerdictReview}</Badge>
            {deviationText(v) ? <span className="text-xs text-muted-foreground">{deviationText(v)}</span> : null}
          </span>
        );
      if (v.verdict === "WARN") return <Badge variant="warning">{deviationText(v) ?? t.listings.importVerdictWarn}</Badge>;
    }
    const map: Record<RowState, [BadgeVariant, string]> = {
      unchanged: ["neutral", q.stateUnchanged],
      empty: ["neutral", q.stateEmpty],
      ready: ["success", q.stateReady],
      noStock: ["warning", q.stateNoStock],
      noPrice: ["warning", q.stateNoPrice],
      cleared: ["warning", q.stateCleared],
      invalid: ["danger", q.stateInvalid],
    };
    const [variant, label] = map[ev.state];
    return <Badge variant={variant}>{label}</Badge>;
  };

  let flatIndex = 0;
  const renderRow = (row: QuickRow) => {
    const index = flatIndex++;
    const ev = evals.get(row.itemId)!;
    const busy = saving || checking;
    const priceBad = ev.state === "invalid" && ev.priceText.trim() !== "" && ev.price === null;
    const stockBad = ev.state === "invalid" && ev.stockText.trim() !== "" && ev.stock === null;
    return (
      <li
        key={row.itemId}
        className={cn(
          "grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-3 py-3 md:grid-cols-[3rem_minmax(0,1fr)_9rem_7rem_11rem] md:items-center",
          ev.state === "empty" && "bg-muted/40",
          ev.changed && "bg-primary/[0.03]",
        )}
      >
        <button
          type="button"
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setDetails(row)}
          aria-label={interpolate(q.detailsAria, { name: row.name })}
          tabIndex={-1}
        >
          <ItemThumb images={row.images} className="size-12" />
        </button>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <bdi className="truncate font-medium" title={row.name}>
              {row.name}
            </bdi>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 shrink-0 gap-1 px-2 text-xs text-primary"
              onClick={() => setDetails(row)}
              aria-label={interpolate(q.detailsAria, { name: row.name })}
            >
              <Info className="size-3.5" aria-hidden="true" />
              {q.details}
            </Button>
          </span>
          {row.description ? (
            <bdi dir="auto" className="line-clamp-1 text-xs text-foreground/75" title={row.description}>
              {row.description}
            </bdi>
          ) : null}
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {row.secondary ? <bdi className="truncate">{row.secondary}</bdi> : null}
            {!row.listing ? <span className="font-medium text-electric">{q.newFromCatalog}</span> : null}
            {row.listing?.status === "INACTIVE" ? <span>{q.pausedNote}</span> : null}
            {row.listing?.status === "PENDING_REVIEW" ? <span className="text-info">{q.reviewNote}</span> : null}
          </span>
        </div>
        <div className="col-span-2 col-start-1 grid grid-cols-2 gap-2 md:contents">
          <label className="flex flex-col gap-1 md:block">
            <span className="text-xs text-muted-foreground md:sr-only">{q.colPrice}</span>
            <Input
              inputMode="decimal"
              dir="ltr"
              className="h-9 text-end numeric"
              value={ev.priceText}
              disabled={busy}
              data-qe="price"
              data-qe-row={index}
              aria-invalid={priceBad || undefined}
              aria-label={interpolate(q.priceLabel, { name: row.name })}
              onChange={(e) => edit(row.itemId, "price", e.target.value)}
              onKeyDown={(e) => onEnter(e, index, "price")}
            />
          </label>
          <label className="flex flex-col gap-1 md:block">
            <span className="text-xs text-muted-foreground md:sr-only">{q.colStock}</span>
            <Input
              inputMode="numeric"
              dir="ltr"
              className="h-9 text-end numeric"
              value={ev.stockText}
              disabled={busy}
              data-qe="stock"
              data-qe-row={index}
              aria-invalid={stockBad || undefined}
              aria-label={interpolate(q.stockLabel, { name: row.name })}
              onChange={(e) => edit(row.itemId, "stock", e.target.value)}
              onKeyDown={(e) => onEnter(e, index, "stock")}
            />
          </label>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1">{stateBadge(row, ev)}</div>
      </li>
    );
  };

  const filterOptions = (
    [
      ["ALL", q.filterAll],
      ["CHANGED", q.filterChanged],
      ["INCOMPLETE", q.filterIncomplete],
      ["EMPTY", q.filterEmpty],
      ["REVIEW", q.filterReview],
      ["ERRORS", q.filterErrors],
    ] as const
  )
    .filter(([v]) => v === "ALL" || v === filter || counts[v] > 0)
    .map(([value, label]) => ({ value, label, count: counts[value] }));

  const warnings = [
    counts.noPrice ? { key: "noPrice", text: interpolate(q.warnNoPrice, { n: formatNumber(counts.noPrice, locale) }) } : null,
    counts.noStock ? { key: "noStock", text: interpolate(q.warnNoStock, { n: formatNumber(counts.noStock, locale) }) } : null,
    counts.cleared ? { key: "cleared", text: interpolate(q.warnCleared, { n: formatNumber(counts.cleared, locale) }) } : null,
  ].filter(Boolean) as { key: string; text: string }[];

  const headerActions = (
    <Button variant="electric" onClick={openPicker} disabled={saving || catalogLoading}>
      {catalogLoading ? <ButtonLoading /> : <Library aria-hidden="true" />}
      {q.addCatalog}
    </Button>
  );

  let body: React.ReactNode;
  if (loading || (catalogLoading && rows.length === 0)) body = <LoadingState variant="table" />;
  else if (loadError) body = <ErrorState title={q.loadFailed} error={loadError} onRetry={load} />;
  else if (rows.length === 0)
    body = (
      <EmptyState
        icon={<Library />}
        title={q.empty}
        description={q.emptyDescription}
        action={
          <Button variant="electric" onClick={openPicker}>
            <Library aria-hidden="true" />
            {q.addCatalog}
          </Button>
        }
      />
    );
  else
    body = (
      <div className="flex flex-col gap-4">
        <FilterTabs value={filter} onChange={setFilter} options={filterOptions} ariaLabel={q.filterLabel} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder={t.listings.searchPlaceholder} className="sm:max-w-sm" />
          <p className="text-xs text-muted-foreground [@media(pointer:coarse)]:hidden">{q.keyboardHint}</p>
        </div>

        {warnings.length > 0 ? (
          <div className="flex flex-col gap-2 rounded border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning sm:flex-row sm:items-start sm:justify-between">
            <ul className="flex flex-col gap-1">
              {warnings.map((w) => (
                <li key={w.key} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{w.text}</span>
                </li>
              ))}
            </ul>
            {filter !== "INCOMPLETE" ? (
              <Button size="sm" variant="secondary" onClick={() => setFilter("INCOMPLETE")}>
                {q.showThem}
              </Button>
            ) : null}
          </div>
        ) : null}

        {groups.length === 0 ? (
          <EmptyState icon={<SearchX />} title={q.noRowsMatch} />
        ) : (
          groups.map((g) => {
            const open = !collapsed.has(g.id) || search.trim() !== "";
            const limit = limits[g.id] ?? CATEGORY_PAGE;
            const p = progress.get(g.id);
            return (
              <section key={g.id} className="overflow-hidden rounded-md border border-border bg-card">
                <h2>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 bg-muted px-3 py-2.5 text-start hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-expanded={open}
                    aria-label={interpolate(open ? q.collapse : q.expand, { name: g.name })}
                    onClick={() =>
                      setCollapsed((c) => {
                        const next = new Set(c);
                        if (next.has(g.id)) next.delete(g.id);
                        else next.add(g.id);
                        return next;
                      })
                    }
                  >
                    <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90 rtl:rotate-90")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {interpolate(t.listings.categoryCount, { n: formatNumber(g.rows.length, locale) })}
                      {p ? (
                        <>
                          {" · "}
                          {interpolate(q.categoryProgress, { priced: formatNumber(p.priced, locale), total: formatNumber(p.total, locale) })}
                        </>
                      ) : null}
                    </span>
                  </button>
                </h2>
                {open ? (
                  <>
                    <div
                      className="hidden grid-cols-[3rem_minmax(0,1fr)_9rem_7rem_11rem] gap-3 border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground md:grid"
                      aria-hidden="true"
                    >
                      <span />
                      <span>{q.colItem}</span>
                      <span>{q.colPrice}</span>
                      <span>{q.colStock}</span>
                      <span>{q.colState}</span>
                    </div>
                    <ul className="divide-y divide-border">{g.rows.slice(0, limit).map(renderRow)}</ul>
                    {g.rows.length > limit ? (
                      <div className="border-t border-border p-2 text-center">
                        <Button size="sm" variant="ghost" onClick={() => setLimits((l) => ({ ...l, [g.id]: limit + CATEGORY_PAGE }))}>
                          {interpolate(q.showMore, { n: formatNumber(Math.min(CATEGORY_PAGE, g.rows.length - limit), locale) })}
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </section>
            );
          })
        )}
      </div>
    );

  const busy = saving || checking;
  const blocked = counts.invalid > 0;

  return (
    <div className="flex flex-col gap-6 pb-24">
      {confirmDialog}
      <PageHeader
        className="mb-0 md:mb-0"
        title={q.title}
        description={q.description}
        backHref="/dashboard/listings"
        backLabel={q.back}
        actions={headerActions}
      />

      {restored ? (
        <div className="flex flex-col gap-2 rounded border border-info/30 bg-info-soft px-3 py-2.5 text-sm text-info sm:flex-row sm:items-center sm:justify-between">
          <span>{q.draftRestored}</span>
          <Button size="sm" variant="ghost" onClick={discardDrafts}>
            {q.draftDiscard}
          </Button>
        </div>
      ) : null}

      {body}

      {!loading && !loadError && rows.length > 0 ? (
        <div className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:-mx-8 lg:px-8">
          <span className={cn("text-sm font-medium", blocked ? "text-destructive" : "text-muted-foreground")}>
            {blocked
              ? q.fixInvalid
              : payload.length
                ? interpolate(q.pending, { n: formatNumber(payload.length, locale) })
                : q.nothingPending}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {dirty && !payload.length ? (
              <Button variant="ghost" size="sm" onClick={discardDrafts} disabled={busy}>
                {q.draftDiscard}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={handleCheck} disabled={busy || blocked || payload.length === 0}>
              {checking ? <ButtonLoading /> : <RefreshCw aria-hidden="true" />}
              {checking ? q.checking : q.check}
            </Button>
            <Button onClick={handleSave} disabled={busy || blocked || payload.length === 0}>
              {saving ? <ButtonLoading /> : <Save aria-hidden="true" />}
              {saving ? q.saving : interpolate(q.save, { n: formatNumber(payload.length, locale) })}
            </Button>
          </div>
        </div>
      ) : null}

      <ItemDetailsDialog row={details} onClose={() => setDetails(null)} />

      <CatalogPickerDialog
        open={pickerOpen && !catalogLoading}
        items={remainingCatalog}
        onAdd={handleAdd}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
