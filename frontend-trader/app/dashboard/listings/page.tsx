"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { AlertTriangle, ChevronLeft, Download, FileSpreadsheet, Library, MoreHorizontal, PackagePlus, Plus, Upload, SearchX, Zap } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { Modal } from "@/components/ui/modal";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import { ImportPreviewDialog } from "@/components/listings/import-preview-dialog";
import { LISTING_COLUMNS, ListingRow, type Listing } from "@/components/listings/listing-row";
import { EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, SearchInput, useConfirm } from "@/components/portal";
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
import { localizedBrand, localizedName, stockLevel } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import type { TraderProfile } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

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
  /** Phones: the tools behind «…». */
  const [moreOpen, setMoreOpen] = React.useState(false);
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

  const handleSaved = (updated: Listing) =>
    setListings((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));

  // ---- page ---------------------------------------------------------------
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={handleFileChosen}
    />
  );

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
      <Button variant="secondary" onClick={() => setExcelOpen(true)} disabled={previewing || applying}>
        {previewing ? <ButtonLoading /> : <FileSpreadsheet aria-hidden="true" />}
        {previewing ? t.listings.importing : t.listings.excel.open}
      </Button>
    </>
  );

  // Phones: the title and one primary on a line; what is used now and then sits behind «…».
  const phoneHeader = (
    <div className="flex items-center gap-2 md:hidden">
      <h1 className="min-w-0 flex-1 truncate text-xl font-bold text-foreground">{t.listings.title}</h1>
      <Button variant="outline" size="icon" onClick={() => setMoreOpen(true)} disabled={previewing || applying} aria-label={t.listings.more}>
        {previewing ? <ButtonLoading /> : <MoreHorizontal aria-hidden="true" />}
      </Button>
      <Button variant="default" asChild>
        <Link href="/dashboard/listings/new" aria-label={t.listings.addNew}>
          <Plus aria-hidden="true" />
          {t.listings.addShort}
        </Link>
      </Button>
    </div>
  );

  const moreRow = "flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const moreDialog = (
    <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={t.listings.more} size="sm">
      <div className="divide-y divide-divider">
        <button
          type="button"
          className={moreRow}
          onClick={() => {
            setMoreOpen(false);
            setExcelOpen(true);
          }}
        >
          <FileSpreadsheet className="size-5 text-primary" aria-hidden="true" />
          <span className="flex-1">{t.listings.excel.title}</span>
          <ChevronLeft className="size-4 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
        </button>
        <Link href="/dashboard/item-requests" className={moreRow}>
          <PackagePlus className="size-5 text-primary" aria-hidden="true" />
          <span className="flex-1">{t.listings.cantFindItem}</span>
          <ChevronLeft className="size-4 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </Modal>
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
            {/* The fast way in for a new shop: many items at once. On phones this is its only entry until the list exists. */}
            <Button variant="electric" asChild>
              <Link href="/dashboard/listings/quick-edit?add=catalog">
                <Library aria-hidden="true" />
                {t.listings.addFromCatalog}
              </Link>
            </Button>
            <Button variant="outline" asChild>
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
        <div className="flex flex-col gap-2">
          {/* Phones: bulk pricing over the list, and what the switches mean. */}
          <div className="flex min-h-11 items-center justify-between gap-3 md:hidden">
            <Link
              href="/dashboard/listings/quick-edit"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Zap className="size-4" aria-hidden="true" />
              {t.listings.quickEdit.open}
            </Link>
            <span className="text-xs text-muted-foreground" aria-hidden="true">
              {t.status.listing.ACTIVE}
            </span>
          </div>
          <div className="overflow-hidden rounded-2xl bg-card shadow-1">
            <div
              aria-hidden="true"
              className={cn("hidden h-11 items-center border-b border-divider bg-muted text-sm text-muted-foreground xl:grid", LISTING_COLUMNS)}
            >
              <span className="col-span-2">{t.listings.colItem}</span>
              <span>{t.listings.colPrice}</span>
              <span>{t.listings.colStock}</span>
              <span>{t.listings.colLeadTime}</span>
              <span className="col-span-2">{t.listings.colStatus}</span>
            </div>
            {grouped.map((g, i) => (
              <section key={g.id} aria-labelledby={`cat-${g.id}`} className={i > 0 ? "border-t border-divider" : undefined}>
                <h2
                  id={`cat-${g.id}`}
                  className="flex min-h-9 items-center justify-between gap-2 bg-surface px-3 text-[13px] font-semibold text-muted-foreground xl:justify-start xl:px-4 xl:text-sm"
                >
                  <span className="truncate">{g.name}</span>
                  <span className="shrink-0 text-xs font-medium">
                    {interpolate(t.listings.categoryCount, { n: formatNumber(g.rows.length, locale) })}
                  </span>
                </h2>
                <ul className="divide-y divide-divider">
                  {g.rows.map((l) => (
                    <ListingRow
                      key={l.id}
                      listing={l}
                      busy={busyId === l.id}
                      hiddenFromCustomers={hiddenFromCustomers}
                      onToggle={toggleStatus}
                      onDelete={handleDelete}
                      onSaved={handleSaved}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      );
  }

  const showStatsAndFilters = !loadError && (listings.length > 0 || loading);

  return (
    <div className="flex flex-col gap-3 md:gap-6">
      {confirmDialog}
      <VerificationStatusBanner trader={traderProfile} />

      {phoneHeader}
      <PageHeader
        className="mb-0 max-md:hidden md:mb-0"
        title={t.listings.title}
        description={t.listings.description}
        actions={headerActions}
      />
      {fileInput}

      {showStatsAndFilters && listings.length > 0 ? (
        <div className="flex flex-col gap-3 md:gap-4">
          <FilterTabs
            className="max-md:order-2"
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
            ariaLabel={t.listings.filterStatusLabel}
          />
          <div className="contents md:flex md:flex-col md:gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t.listings.searchPlaceholder}
              className="max-md:order-1 lg:max-w-sm"
            />
            {/* Phones: one row to swipe, so the products start on the first screen. */}
            <div className="scrollbar-hide flex gap-2 overflow-x-auto max-md:order-3 max-md:-mx-4 max-md:px-4 sm:max-md:-mx-6 sm:max-md:px-6 md:grid md:grid-cols-3 md:gap-3 lg:flex lg:flex-wrap">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-36 shrink-0 md:w-full lg:w-48" aria-label={t.listings.filterCategory}>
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
                <SelectTrigger className="w-36 shrink-0 md:w-full lg:w-44" aria-label={t.listings.filterBrand}>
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
                <SelectTrigger className="w-36 shrink-0 md:w-full lg:w-40" aria-label={t.listings.filterStock}>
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
              <Button variant="ghost" onClick={clearFilters} className="w-fit max-md:order-4">
                {t.listings.clearFilters}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {body}

      {excelDialog}
      {moreDialog}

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
