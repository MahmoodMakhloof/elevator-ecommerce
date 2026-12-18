"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  Download,
  Eye,
  FileSpreadsheet,
  PackagePlus,
  Pause,
  Pencil,
  Plus,
  Trash2,
  Upload,
  SearchX,
  Zap,
} from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { Modal } from "@/components/ui/modal";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import { ImportPreviewDialog } from "@/components/listings/import-preview-dialog";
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
  StatusBadge,
  useConfirm,
  type ResponsiveColumn,
} from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiClient, type ImportEdits, type ImportPreview } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import {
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
  const [exportingCatalog, setExportingCatalog] = React.useState(false);
  const [excelOpen, setExcelOpen] = React.useState(false);
  const [previewing, setPreviewing] = React.useState(false);
  const [applying, setApplying] = React.useState(false);
  const [rechecking, setRechecking] = React.useState(false);
  /** Bumped per chosen file so the preview's edits start clean. */
  const [previewKey, setPreviewKey] = React.useState(0);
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

  // Category, then its products (categories and products in name order).
  const grouped = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; rows: Listing[] }>();
    for (const l of filtered) {
      const id = l.item.category?.id ?? "";
      const g = map.get(id) ?? { id, name: localizedName(l.item.category, locale), rows: [] };
      g.rows.push(l);
      map.set(id, g);
    }
    const byName = (a: string, b: string) => a.localeCompare(b, locale);
    return [...map.values()]
      .sort((a, b) => byName(a.name, b.name))
      .map((g) => ({
        ...g,
        rows: g.rows.sort((a, b) => byName(localizedName(a.item, locale), localizedName(b.item, locale))),
      }));
  }, [filtered, locale]);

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

  const download = (blob: Blob, name: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${new Date().toISOString().split("T")[0]}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      download(await apiClient.exportListingsToExcel(), "listings");
      toast.success(t.listings.exportDone);
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.exportFailed));
    } finally {
      setExporting(false);
    }
  };

  // Every catalog item in one sheet, so a new supplier can price it all at once.
  const handleExportCatalog = async () => {
    setExportingCatalog(true);
    try {
      download(await apiClient.exportCatalogToExcel(), "all-items");
      toast.success(t.listings.exportCatalogDone, { duration: 6000 });
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.exportCatalogFailed));
    } finally {
      setExportingCatalog(false);
    }
  };

  // Step 1: dry run -> preview dialog. Nothing is written yet.
  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setExcelOpen(false);
    setPreviewing(true);
    try {
      const result = await apiClient.previewListingsImport(file);
      setPreviewKey((k) => k + 1);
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

  // The supplier edited rows in the preview: dry-run again with the edits.
  const handleRecheck = async (edits: ImportEdits) => {
    if (!previewFile) return;
    setRechecking(true);
    try {
      setPreview(await apiClient.previewListingsImport(previewFile, edits));
    } catch (error) {
      toast.error(getErrorMessage(error, t, t.listings.importRecheckFailed));
    } finally {
      setRechecking(false);
    }
  };

  // Step 2: the supplier confirmed the preview, with their unticks and edits.
  const handleConfirmImport = async (edits: ImportEdits) => {
    if (!previewFile) return;
    setApplying(true);
    try {
      const result = await apiClient.importListingsFromExcel(previewFile, edits);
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
    if (applying || rechecking) return;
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
              {/* Each name isolated (bdi): a Latin brand next to an Arabic name no longer flips and clips at the wrong end. */}
              {[brand, other].filter(Boolean).map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? " · " : null}
                  <bdi>{part}</bdi>
                </React.Fragment>
              ))}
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
      </dl>
      <div className="border-t border-border pt-3">{rowActions(listing, true)}</div>
    </div>
  );

  // ---- page ---------------------------------------------------------------
  const headerActions = (
    <>
      {/* One primary (edit prices and stock in bulk), then «+ منتج» and the Excel sheet. */}
      <Button variant="default" asChild title={t.listings.quickEdit.openHint}>
        <Link href="/dashboard/listings/quick-edit">
          <Zap aria-hidden="true" />
          {t.listings.quickEdit.open}
        </Link>
      </Button>
      <Button variant="secondary" asChild>
        <Link href="/dashboard/listings/new">
          <Plus aria-hidden="true" />
          {t.listings.addNew}
        </Link>
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChosen}
      />
      <Button variant="secondary" onClick={() => setExcelOpen(true)} disabled={previewing || applying}>
        {previewing ? <ButtonLoading /> : <FileSpreadsheet aria-hidden="true" />}
        {previewing ? t.listings.importing : t.listings.excel.open}
      </Button>
    </>
  );

  const excelDialog = (
    <Modal open={excelOpen} onClose={() => setExcelOpen(false)} title={t.listings.excel.title}>
      <ol className="flex list-none flex-col gap-4 p-0">
        <li className="flex flex-col gap-2">
          <p className="m-0 text-sm font-semibold text-foreground">{t.listings.excel.step1}</p>
          <p className="m-0 text-sm text-muted-foreground">{t.listings.excel.step1Body}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="secondary" onClick={handleExportCatalog} disabled={exportingCatalog} className="w-full sm:w-auto">
              {exportingCatalog ? <ButtonLoading /> : <Download aria-hidden="true" />}
              {exportingCatalog ? t.listings.exportingCatalog : t.listings.exportCatalog}
            </Button>
            <Button variant="outline" onClick={handleExport} disabled={exporting || loading || listings.length === 0} className="w-full sm:w-auto">
              {exporting ? <ButtonLoading /> : <Download aria-hidden="true" />}
              {exporting ? t.listings.exporting : t.listings.exportExcel}
            </Button>
          </div>
        </li>
        <li className="flex flex-col gap-1">
          <p className="m-0 text-sm font-semibold text-foreground">{t.listings.excel.step2}</p>
          <p className="m-0 text-sm text-muted-foreground">{t.listings.excel.step2Body}</p>
        </li>
        <li className="flex flex-col gap-2">
          <p className="m-0 text-sm font-semibold text-foreground">{t.listings.excel.step3}</p>
          <p className="m-0 text-sm text-muted-foreground">{t.listings.excel.step3Body}</p>
          <Button
            variant="default"
            onClick={() => fileInputRef.current?.click()}
            disabled={previewing || applying}
            className="w-full sm:w-auto sm:self-start"
          >
            <Upload aria-hidden="true" />
            {t.listings.importExcel}
          </Button>
        </li>
      </ol>
      <p className="m-0 mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t.listings.excel.phoneTip}</p>
    </Modal>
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
    const noMatches = (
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
    );
    body =
      grouped.length === 0 ? (
        noMatches
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map((g) => (
            <section key={g.id} aria-labelledby={`cat-${g.id}`} className="flex flex-col gap-2">
              <h2 id={`cat-${g.id}`} className="flex items-center gap-2 text-base font-semibold text-foreground">
                <span className="truncate">{g.name}</span>
                <Badge variant="neutral">
                  {interpolate(t.listings.categoryCount, { n: formatNumber(g.rows.length, locale) })}
                </Badge>
              </h2>
              <ResponsiveTable
                data={g.rows}
                columns={columns}
                getRowKey={(l) => l.id}
                renderMobileCard={renderMobileCard}
                empty={noMatches}
              />
            </section>
          ))}
        </div>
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

      {excelDialog}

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
        key={previewKey}
        preview={preview}
        applying={applying}
        rechecking={rechecking}
        onRecheck={handleRecheck}
        onApply={handleConfirmImport}
        onClose={closePreview}
      />
    </div>
  );
}
