"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  Boxes,
  Clock,
  Download,
  Eye,
  Package,
  PackagePlus,
  Pause,
  Pencil,
  Plus,
  Trash2,
  Upload,
  PauseCircle,
  SearchX,
} from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import { ItemThumb } from "@/components/listings/item-thumb";
import {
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
  useConfirm,
  type ResponsiveColumn,
} from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ButtonLoading } from "@/components/ui/loading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient, type ImportPreview, type ImportPreviewRow } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import {
  LOW_STOCK_THRESHOLD,
  localizedBrand,
  localizedName,
  pluralize,
  secondaryName,
  stockLevel,
} from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import type { SupplierListing, TraderProfile } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type NamedRef = { name?: string | null; nameAr?: string | null };

/** Listing as returned by GET /supplier/listings (item includes its category). */
type Listing = Omit<SupplierListing, "item"> & {
  item: SupplierListing["item"] & {
    nameAr?: string | null;
    brandAr?: string | null;
    brandRef?: NamedRef | null;
    category: { id: string; name: string; nameAr?: string | null };
  };
};

type StatusFilter = "ALL" | Listing["status"];
type StockFilter = "ALL" | "LOW" | "OUT";
const ALL = "ALL";

/** Language-independent brand identity, used as the brand filter value. */
function brandKey(listing: Listing): string {
  return listing.item.brandRef?.name?.trim() || listing.item.brand?.trim() || "";
}

export default function ListingsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ListingsContent />
    </RoleGate>
  );
}

function ListingsContent() {
  const { t, locale } = useI18n();
  const { confirm, confirmDialog } = useConfirm();

  const [listings, setListings] = React.useState<Listing[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<unknown>(null);
  const [traderProfile, setTraderProfile] = React.useState<TraderProfile | null>(null);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>(ALL);
  const [categoryFilter, setCategoryFilter] = React.useState<string>(ALL);
  const [brandFilter, setBrandFilter] = React.useState<string>(ALL);
  const [stockFilter, setStockFilter] = React.useState<StockFilter>(ALL);

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);
  const [previewing, setPreviewing] = React.useState(false);
  const [applying, setApplying] = React.useState(false);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [previewFile, setPreviewFile] = React.useState<File | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadListings = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getListings();
      setListings(Array.isArray(data) ? data : []);
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadListings();
    // Fetched here so the per-row "hidden until verified" note shares the request.
    apiClient
      .getMyTraderProfile()
      .then((data: TraderProfile) => setTraderProfile(data))
      .catch(() => {
        /* non-critical: the page still works without the verification hint */
      });
  }, [loadListings]);

  const hiddenFromCustomers = traderProfile !== null && !traderProfile.isVerified;

  // ---- derived data -------------------------------------------------------
  const stats = React.useMemo(() => {
    const count = (status: Listing["status"]) => listings.filter((l) => l.status === status).length;
    return {
      total: listings.length,
      live: count("ACTIVE"),
      paused: count("INACTIVE"),
      review: count("PENDING_REVIEW"),
      low: listings.filter((l) => stockLevel(l.stock) !== "ok").length,
    };
  }, [listings]);

  const categories = React.useMemo(() => {
    const map = new Map<string, Listing["item"]["category"]>();
    listings.forEach((l) => l.item.category && map.set(l.item.category.id, l.item.category));
    return Array.from(map.values()).sort((a, b) =>
      localizedName(a, locale).localeCompare(localizedName(b, locale), locale),
    );
  }, [listings, locale]);

  const brands = React.useMemo(() => {
    const map = new Map<string, string>();
    listings.forEach((l) => {
      const key = brandKey(l);
      if (key && !map.has(key)) map.set(key, localizedBrand(l.item, locale));
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], locale));
  }, [listings, locale]);

  const filtersActive =
    search.trim() !== "" ||
    statusFilter !== ALL ||
    categoryFilter !== ALL ||
    brandFilter !== ALL ||
    stockFilter !== ALL;

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      if (statusFilter !== ALL && l.status !== statusFilter) return false;
      if (categoryFilter !== ALL && l.item.category?.id !== categoryFilter) return false;
      if (brandFilter !== ALL && brandKey(l) !== brandFilter) return false;
      const level = stockLevel(l.stock);
      if (stockFilter === "LOW" && level === "ok") return false;
      if (stockFilter === "OUT" && level !== "out") return false;
      if (!q) return true;
      return [
        l.item.name,
        l.item.nameAr,
        l.item.brand,
        l.item.brandAr,
        l.item.brandRef?.name,
        l.item.brandRef?.nameAr,
        l.item.category?.name,
        l.item.category?.nameAr,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [listings, search, statusFilter, categoryFilter, brandFilter, stockFilter]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter(ALL);
    setCategoryFilter(ALL);
    setBrandFilter(ALL);
    setStockFilter(ALL);
  };

  // ---- actions ------------------------------------------------------------
  const toggleStatus = async (listing: Listing) => {
    if (listing.status === "PENDING_REVIEW") return;
    const next = listing.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setBusyId(listing.id);
    try {
      const updated = await apiClient.updateListing(listing.id, { status: next });
      setListings((current) =>
        current.map((entry) =>
          entry.id === listing.id
            ? { ...entry, status: (updated?.status as Listing["status"]) ?? next }
            : entry,
        ),
      );
      toast.success(next === "ACTIVE" ? t.listings.activated : t.listings.paused);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.statusChangeFailed));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (listing: Listing) => {
    const { confirmed } = await confirm({
      title: t.listings.deleteListing,
      description: t.listings.confirmDelete,
      confirmLabel: t.listings.deleteConfirm,
      tone: "destructive",
    });
    if (!confirmed) return;
    setBusyId(listing.id);
    try {
      await apiClient.deleteListing(listing.id);
      setListings((current) => current.filter((entry) => entry.id !== listing.id));
      toast.success(t.listings.listingDeleted);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.deleteFailed));
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await apiClient.exportListingsToExcel();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `listings-${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success(t.listings.exportDone);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.exportFailed));
    } finally {
      setExporting(false);
    }
  };

  // Step 1: dry run -> preview dialog. Nothing is written yet.
  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setPreviewing(true);
    try {
      const result = await apiClient.previewListingsImport(file);
      setPreview(result);
      setPreviewFile(file);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.importFailed));
    } finally {
      setPreviewing(false);
      // Reset so choosing the same file again fires onChange.
      input.value = "";
    }
  };

  // Step 2: the supplier confirmed the preview.
  const handleConfirmImport = async () => {
    if (!previewFile) return;
    setApplying(true);
    try {
      const result = await apiClient.importListingsFromExcel(previewFile);
      let message = interpolate(t.listings.importResult, {
        created: formatNumber(result.created, locale),
        updated: formatNumber(result.updated, locale),
      });
      if (result.flagged > 0) {
        message += interpolate(t.listings.importResultFlagged, { n: formatNumber(result.flagged, locale) });
      }
      const errorCount = Array.isArray(result.errors) ? result.errors.length : 0;
      if (errorCount > 0) {
        message += interpolate(t.listings.importResultErrors, { n: formatNumber(errorCount, locale) });
        toast(message, {
          duration: 8000,
          icon: <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" />,
        });
      } else {
        toast.success(message, { duration: 6000 });
      }
      setPreview(null);
      setPreviewFile(null);
      loadListings();
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.importApplyFailed));
    } finally {
      setApplying(false);
    }
  };

  const closePreview = () => {
    if (applying) return;
    setPreview(null);
    setPreviewFile(null);
  };

  // ---- rendering helpers --------------------------------------------------
  const leadTimeText = (days: number) =>
    pluralize(Number(days) || 0, t.listings.leadTime, locale, (n) => formatNumber(n, locale));

  const stockCell = (listing: Listing) => {
    const level = stockLevel(listing.stock);
    return (
      <span className="inline-flex items-center gap-2">
        <span
          className={cn(
            "numeric font-semibold",
            level === "out" && "text-destructive",
            level === "low" && "text-warning",
          )}
        >
          {formatNumber(listing.stock, locale)}
        </span>
        {level !== "ok" ? (
          <Badge variant={level === "out" ? "danger" : "warning"}>
            {level === "out" ? t.listings.outOfStock : t.listings.lowStock}
          </Badge>
        ) : null}
      </span>
    );
  };

  const statusCell = (listing: Listing) => (
    <span className="inline-flex flex-col items-start gap-1">
      <StatusBadge kind="listing" status={listing.status} />
      {hiddenFromCustomers && listing.status === "ACTIVE" ? (
        <span className="text-xs text-warning">{t.listings.hiddenUnverified}</span>
      ) : null}
    </span>
  );

  const itemCell = (listing: Listing) => {
    const name = localizedName(listing.item, locale);
    const other = secondaryName(listing.item, locale);
    const brand = localizedBrand(listing.item, locale);
    return (
      <span className="flex min-w-0 items-center gap-3">
        <ItemThumb images={listing.item.images} className="size-11" />
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 font-medium text-foreground">{name}</span>
          {brand || other ? (
            <span className="truncate text-xs text-muted-foreground">
              {[brand, other].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
      </span>
    );
  };

  const rowActions = (listing: Listing, withLabels = false) => {
    const name = localizedName(listing.item, locale);
    const busy = busyId === listing.id;
    const isLive = listing.status === "ACTIVE";
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="outline"
          size={withLabels ? "sm" : "icon-sm"}
          asChild
          title={t.listings.edit}
        >
          <Link
            href={`/dashboard/listings/${listing.id}/edit`}
            aria-label={interpolate(t.listings.editAria, { name })}
          >
            <Pencil aria-hidden="true" />
            {withLabels ? t.listings.edit : null}
          </Link>
        </Button>
        {listing.status !== "PENDING_REVIEW" ? (
          <Button
            variant="outline"
            size={withLabels ? "sm" : "icon-sm"}
            onClick={() => toggleStatus(listing)}
            disabled={busy}
            title={isLive ? t.listings.pause : t.listings.activate}
            aria-label={interpolate(isLive ? t.listings.pauseAria : t.listings.activateAria, { name })}
          >
            {busy ? <ButtonLoading /> : isLive ? <Pause aria-hidden="true" /> : <Eye aria-hidden="true" />}
            {withLabels ? (isLive ? t.listings.pause : t.listings.activate) : null}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size={withLabels ? "sm" : "icon-sm"}
          onClick={() => handleDelete(listing)}
          disabled={busy}
          title={t.listings.delete}
          aria-label={interpolate(t.listings.deleteAria, { name })}
          className="text-destructive hover:bg-destructive-soft hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          {withLabels ? t.listings.delete : null}
        </Button>
      </div>
    );
  };

  const columns: ResponsiveColumn<Listing>[] = [
    { key: "item", header: t.listings.colItem, cell: itemCell, className: "min-w-56" },
    {
      key: "category",
      header: t.listings.colCategory,
      cell: (l) => <span className="text-muted-foreground">{localizedName(l.item.category, locale)}</span>,
    },
    {
      key: "price",
      header: t.listings.colPrice,
      cell: (l) => <Money amount={l.supplierPrice} className="font-semibold" />,
      className: "text-end",
    },
    { key: "stock", header: t.listings.colStock, cell: stockCell },
    {
      key: "lead",
      header: t.listings.colLeadTime,
      cell: (l) => <span className="whitespace-nowrap">{leadTimeText(l.leadTimeDays)}</span>,
    },
    { key: "status", header: t.listings.colStatus, cell: statusCell },
    {
      key: "actions",
      header: <span className="sr-only">{t.listings.colActions}</span>,
      cell: (l) => rowActions(l),
      className: "w-px",
    },
  ];

  const renderMobileCard = (listing: Listing) => (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">{itemCell(listing)}</div>
        <div className="shrink-0">{statusCell(listing)}</div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{t.listings.colPrice}</dt>
          <dd className="font-semibold">
            <Money amount={listing.supplierPrice} />
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{t.listings.colStock}</dt>
          <dd>{stockCell(listing)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{t.listings.colLeadTime}</dt>
          <dd className="font-medium">{leadTimeText(listing.leadTimeDays)}</dd>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">{t.listings.colCategory}</dt>
          <dd className="truncate font-medium">{localizedName(listing.item.category, locale)}</dd>
        </div>
      </dl>
      <div className="border-t border-border pt-3">{rowActions(listing, true)}</div>
    </div>
  );

  // ---- page ---------------------------------------------------------------
  const headerActions = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChosen}
      />
      <Button
        variant="secondary"
        onClick={() => fileInputRef.current?.click()}
        disabled={previewing || applying}
      >
        {previewing ? <ButtonLoading /> : <Upload aria-hidden="true" />}
        {previewing ? t.listings.importing : t.listings.importExcel}
      </Button>
      <Button
        variant="secondary"
        onClick={handleExport}
        disabled={exporting || loading || listings.length === 0}
      >
        {exporting ? <ButtonLoading /> : <Download aria-hidden="true" />}
        {exporting ? t.listings.exporting : t.listings.exportExcel}
      </Button>
      <Button variant="electric" asChild>
        <Link href="/dashboard/listings/new">
          <Plus aria-hidden="true" />
          {t.listings.addNew}
        </Link>
      </Button>
    </>
  );

  const statusOptions = [
    { value: ALL as StatusFilter, label: t.listings.filterAll, count: stats.total },
    { value: "ACTIVE" as StatusFilter, label: t.status.listing.ACTIVE, count: stats.live },
    { value: "INACTIVE" as StatusFilter, label: t.status.listing.INACTIVE, count: stats.paused },
    { value: "PENDING_REVIEW" as StatusFilter, label: t.status.listing.PENDING_REVIEW, count: stats.review },
  ];

  let body: React.ReactNode;
  if (loading && listings.length === 0) {
    body = <LoadingState variant="table" />;
  } else if (loadError) {
    body = <ErrorState title={t.listings.loadFailed} error={loadError} onRetry={loadListings} />;
  } else if (listings.length === 0) {
    body = (
      <EmptyState
        icon={<PackagePlus />}
        title={t.listings.noListings}
        description={t.listings.noListingsDescription}
        action={
          <>
            <Button variant="electric" asChild>
              <Link href="/dashboard/listings/new">
                <Plus aria-hidden="true" />
                {t.listings.addNew}
              </Link>
            </Button>
            <Button variant="link" asChild>
              <Link href="/dashboard/item-requests">{t.listings.cantFindItem}</Link>
            </Button>
          </>
        }
      />
    );
  } else {
    body = (
      <ResponsiveTable
        data={filtered}
        columns={columns}
        getRowKey={(l) => l.id}
        renderMobileCard={renderMobileCard}
        empty={
          <EmptyState
            icon={<SearchX />}
            title={t.listings.noMatches}
            description={t.listings.noMatchesDescription}
            action={
              <Button variant="outline" onClick={clearFilters}>
                {t.listings.clearFilters}
              </Button>
            }
          />
        }
      />
    );
  }

  const showStatsAndFilters = !loadError && (listings.length > 0 || loading);

  return (
    <div className="flex flex-col gap-6">
      {confirmDialog}
      <VerificationStatusBanner trader={traderProfile} />

      <PageHeader
        className="mb-0 md:mb-0"
        title={t.listings.title}
        description={t.listings.description}
        actions={headerActions}
      />

      {showStatsAndFilters ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label={t.listings.statTotal}
            value={formatNumber(stats.total, locale)}
            icon={<Boxes />}
            loading={loading}
            className="col-span-2 sm:col-span-1"
          />
          <StatCard
            label={t.listings.statLive}
            value={formatNumber(stats.live, locale)}
            icon={<Eye />}
            tone="success"
            loading={loading}
          />
          <StatCard
            label={t.listings.statPaused}
            value={formatNumber(stats.paused, locale)}
            icon={<PauseCircle />}
            loading={loading}
          />
          <StatCard
            label={t.listings.statUnderReview}
            value={formatNumber(stats.review, locale)}
            icon={<Clock />}
            tone="info"
            loading={loading}
          />
          <StatCard
            label={t.listings.statLowStock}
            value={formatNumber(stats.low, locale)}
            hint={interpolate(t.listings.statLowStockHint, { n: formatNumber(LOW_STOCK_THRESHOLD, locale) })}
            icon={<Package />}
            tone={stats.low > 0 ? "warning" : "neutral"}
            emphasis={stats.low > 0}
            loading={loading}
          />
        </div>
      ) : null}

      {showStatsAndFilters && listings.length > 0 ? (
        <div className="flex flex-col gap-4">
          <FilterTabs
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
            ariaLabel={t.listings.filterStatusLabel}
          />
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t.listings.searchPlaceholder}
              className="lg:max-w-sm"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:flex lg:flex-wrap">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-full lg:w-48" aria-label={t.listings.filterCategory}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t.listings.allCategories}</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {localizedName(c, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={brandFilter} onValueChange={setBrandFilter} disabled={brands.length === 0}>
                <SelectTrigger className="w-full lg:w-44" aria-label={t.listings.filterBrand}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t.listings.allBrands}</SelectItem>
                  {brands.map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={stockFilter} onValueChange={(v) => setStockFilter(v as StockFilter)}>
                <SelectTrigger className="w-full lg:w-40" aria-label={t.listings.filterStock}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t.listings.allStock}</SelectItem>
                  <SelectItem value="LOW">{t.listings.stockLowOnly}</SelectItem>
                  <SelectItem value="OUT">{t.listings.stockOutOnly}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {filtersActive ? (
              <Button variant="ghost" onClick={clearFilters} className="w-fit">
                {t.listings.clearFilters}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {body}

      {listings.length > 0 && !loadError ? (
        <p className="text-sm text-muted-foreground">
          <Link
            href="/dashboard/item-requests"
            className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t.listings.cantFindItem}
          </Link>
        </p>
      ) : null}

      <ImportPreviewDialog
        preview={preview}
        applying={applying}
        onConfirm={handleConfirmImport}
        onClose={closePreview}
      />
    </div>
  );
}

function ImportPreviewDialog({
  preview,
  applying,
  onConfirm,
  onClose,
}: {
  preview: ImportPreview | null;
  applying: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const summary = preview?.summary ?? { ok: 0, warn: 0, review: 0, errors: 0 };
  const validRows = summary.ok + summary.warn + summary.review;

  const verdictBadge = (row: ImportPreviewRow) => {
    if (row.error || row.errorCode) return <Badge variant="danger">{t.listings.importVerdictError}</Badge>;
    if (row.verdict === "REVIEW") return <Badge variant="info">{t.listings.importVerdictReview}</Badge>;
    if (row.verdict === "WARN") return <Badge variant="warning">{t.listings.importVerdictWarn}</Badge>;
    return <Badge variant="success">{t.listings.importVerdictOk}</Badge>;
  };

  const deviation = (row: ImportPreviewRow) => {
    const pct = row.deviationPct;
    if (pct === null || pct === undefined || !Number.isFinite(pct)) {
      return <span className="text-muted-foreground">{t.common.notAvailable}</span>;
    }
    return (
      <bdi className="numeric">
        {formatNumber(pct / 100, locale, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 0 })}
      </bdi>
    );
  };

  type Row = ImportPreviewRow & { rowKey: string };
  const rows: Row[] = (preview?.rows ?? []).map((row, i) => ({ ...row, rowKey: `${i}-${row.item_id}` }));

  const columns: ResponsiveColumn<Row>[] = [
    {
      key: "item",
      header: t.listings.importColItem,
      mobile: "title",
      cell: (row) => (
        <span className="flex flex-col gap-0.5">
          <bdi className="font-medium">{row.item_name}</bdi>
          {row.error || row.errorCode ? (
            <bdi dir="auto" className="whitespace-normal text-xs text-destructive">
              {(row.errorCode && t.listings.importErrors[row.errorCode]) || row.error}
            </bdi>
          ) : null}
        </span>
      ),
    },
    {
      key: "current",
      header: t.listings.importColCurrent,
      className: "text-end",
      cell: (row) =>
        row.current_price === null || row.current_price === undefined ? (
          <span className="text-muted-foreground">{t.common.notAvailable}</span>
        ) : (
          <Money amount={row.current_price} />
        ),
    },
    {
      key: "new",
      header: t.listings.importColNew,
      className: "text-end",
      cell: (row) => <Money amount={row.supplier_price} className="font-semibold" />,
    },
    { key: "deviation", header: t.listings.importColDeviation, className: "text-end", cell: deviation },
    { key: "verdict", header: t.listings.importColVerdict, mobile: "badge", cell: verdictBadge },
  ];

  return (
    <Dialog open={preview !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t.listings.importPreviewTitle}</DialogTitle>
          <DialogDescription>{t.listings.importPreviewSubtitle}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Badge variant="success">
            {t.listings.importVerdictOk}: {formatNumber(summary.ok, locale)}
          </Badge>
          <Badge variant="warning">
            {t.listings.importVerdictWarn}: {formatNumber(summary.warn, locale)}
          </Badge>
          <Badge variant="info">
            {t.listings.importVerdictReview}: {formatNumber(summary.review, locale)}
          </Badge>
          {summary.errors > 0 ? (
            <Badge variant="danger">
              {t.listings.importVerdictError}: {formatNumber(summary.errors, locale)}
            </Badge>
          ) : null}
        </div>

        {summary.review > 0 ? (
          <div className="flex items-start gap-2 rounded border border-info/30 bg-info-soft px-3 py-2.5 text-sm text-info">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{interpolate(t.listings.importSummaryFlagged, { n: formatNumber(summary.review, locale) })}</span>
          </div>
        ) : null}

        <div className="max-h-[50dvh] overflow-y-auto">
          <ResponsiveTable
            data={rows}
            columns={columns}
            getRowKey={(row) => row.rowKey}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={applying}>
            {t.listings.importPreviewCancel}
          </Button>
          <Button onClick={onConfirm} disabled={applying || validRows === 0}>
            {applying ? <ButtonLoading /> : null}
            {validRows === 0
              ? t.listings.importNothingToApply
              : applying
                ? t.listings.importApplying
                : t.listings.importPreviewConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
