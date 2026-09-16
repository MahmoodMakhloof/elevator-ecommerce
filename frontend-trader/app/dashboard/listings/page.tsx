"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { SupplierListing, TraderProfile } from "@/lib/types";
import { apiClient, ImportPreview } from "@/lib/api/client";
import { VerificationStatusBanner } from "@/components/dashboard/VerificationStatusBanner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  Search,
  Package,
  Edit,
  Trash2,
  Plus,
  Download,
  Upload,
  AlertTriangle,
  EyeOff,
  X,
} from "lucide-react";
import Image from "next/image";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { useConfirm } from "@/components/portal";

export default function ListingsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { t, locale } = useI18n();
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [traderProfile, setTraderProfile] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState("ALL");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  // Excel import dry-run preview before committing
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);

  useEffect(() => {
    loadListings();
    // Fetched here rather than inside the banner so the per-listing "hidden
    // from customers" badges can share the one request.
    apiClient
      .getMyTraderProfile()
      .then((data: TraderProfile) => setTraderProfile(data))
      .catch(() => {
        /* non-critical: the page still renders without the verification hint */
      });
  }, []);

  const loadListings = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getListings();
      setListings(data || []);
    } catch (error: any) {
      console.error("Error loading listings:", error);
      toast.error(error?.response?.data?.message || t.listings.noListings);
    } finally {
      setLoading(false);
    }
  };

  const getLocalizedName = (item: any) => {
    if (locale === 'ar' && item.nameAr) {
      return item.nameAr;
    }
    return item.name;
  };

  const getLocalizedDescription = (item: any) => {
    if (locale === 'ar' && item.descriptionAr) {
      return item.descriptionAr;
    }
    return item.description;
  };

  const getLocalizedCategoryName = (category: any) => {
    if (locale === 'ar' && category.nameAr) {
      return category.nameAr;
    }
    return category.name;
  };

  const filteredListings = listings.filter((listing) => {
    if (statusFilter !== "ALL" && listing.status !== statusFilter) return false;
    if (categoryFilter !== "ALL" && listing.item.category.id !== categoryFilter) return false;
    if (stockFilter === "IN_STOCK" && listing.stock <= 0) return false;
    if (stockFilter === "OUT_OF_STOCK" && listing.stock > 0) return false;
    if (!search.trim()) return true;
    const searchLower = search.trim().toLowerCase();
    const itemName = [listing.item.name, listing.item.nameAr].filter(Boolean).join(" ").toLowerCase();
    const itemBrand = listing.item.brand?.toLowerCase() || '';
    const itemDescription = getLocalizedDescription(listing.item)?.toLowerCase() || '';
    
    return (
      itemName.includes(searchLower) ||
      itemBrand.includes(searchLower) ||
      itemDescription.includes(searchLower)
    );
  });

  const categories = Array.from(new Map(listings.map((listing) => [listing.item.category.id, listing.item.category])).values());

  const toggleStatus = async (listing: SupplierListing) => {
    setUpdatingId(listing.id);
    try {
      const updated = await apiClient.updateListing(listing.id, { status: listing.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" });
      setListings((current) => current.map((entry) => entry.id === listing.id ? { ...entry, ...updated } : entry));
      toast.success(t.common.success);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setUpdatingId(null);
    }
  };

  // Until an admin verifies the supplier, the pricing engine drops their
  // listings, so even an ACTIVE one never reaches a customer.
  const hiddenFromCustomers =
    traderProfile !== null && !traderProfile.isVerified;

  const handleDelete = async (id: string) => {
    const { confirmed } = await confirm({
      title: t.listings.deleteListing,
      description: t.listings.confirmDelete,
      confirmLabel: t.common.delete,
      tone: "destructive",
    });
    if (!confirmed) return;

    setDeletingId(id);
    try {
      await apiClient.deleteListing(id);
      toast.success(t.listings.listingDeleted);
      loadListings();
    } catch (error: any) {
      console.error("Error deleting listing:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setDeletingId(null);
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
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(t.analytics.exportData);
    } catch (error: any) {
      console.error("Error exporting listings:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setExporting(false);
    }
  };

  // Step 1: upload as a dry run and show the preview modal — nothing is written yet
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const result = await apiClient.previewListingsImport(file);
      setPreview(result);
      setPreviewFile(file);
    } catch (error: any) {
      console.error("Error previewing import:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setImporting(false);
      // Reset input so re-selecting the same file fires onChange again
      e.target.value = "";
    }
  };

  // Step 2: the supplier confirmed the preview — actually write the rows
  const handleConfirmImport = async () => {
    if (!previewFile) return;

    setImporting(true);
    try {
      const result = await apiClient.importListingsFromExcel(previewFile);
      const flaggedNote =
        result.flagged > 0
          ? `, ${t.listings.importFlaggedNote.replace(
              "{n}",
              String(result.flagged)
            )}`
          : "";
      const errorNote =
        result.errors.length > 0 ? `, ${result.errors.length} errors` : "";
      toast.success(
        `${t.listings.importCompleted}: ${result.created} created, ${result.updated} updated${flaggedNote}${errorNote}`
      );
      if (result.errors.length > 0) {
        console.error("Import errors:", result.errors);
      }
      setPreview(null);
      setPreviewFile(null);
      loadListings();
    } catch (error: any) {
      console.error("Error importing listings:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setImporting(false);
    }
  };

  const cancelPreview = () => {
    setPreview(null);
    setPreviewFile(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      {confirmDialog}
    <div className="space-y-6">
      {/* An unverified supplier's listings are ACTIVE here but invisible on the
          storefront — the badges below would otherwise imply they are live. */}
      <VerificationStatusBanner trader={traderProfile} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t.listings.myListings}</h1>
          <p className="text-muted-foreground mt-1">
            {t.listings.noListingsDescription}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400" onClick={handleExport} disabled={exporting}>
            {exporting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            {t.analytics.exportExcel}
          </Button>
          <label className="cursor-pointer">
            <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 border border-blue-600 text-blue-700 dark:text-blue-400 bg-background shadow-sm hover:bg-blue-50 h-9 px-4 py-2">
              {importing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {locale === "ar" ? "استيراد Excel" : "Import Excel"}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleImport}
              disabled={importing}
            />
          </label>
          <Button asChild>
            <Link href="/dashboard/listings/new">
              <Plus className="h-4 w-4 mr-2" />
              {t.listings.addNew}
            </Link>
          </Button>
        </div>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t.listings.status}>
            {[["ALL", locale === "ar" ? "الكل" : "All"], ["ACTIVE", t.listings.active], ["INACTIVE", t.listings.inactive], ["PENDING_REVIEW", t.listings.pendingReview]].map(([value, label]) => (
              <Button key={value} role="tab" aria-selected={statusFilter === value} variant={statusFilter === value ? "default" : "outline"} onClick={() => setStatusFilter(value)} className={value === "ACTIVE" ? "border-emerald-600" : value === "INACTIVE" ? "border-slate-400" : ""}>
                {label} ({listings.filter((listing) => value === "ALL" || listing.status === value).length})
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <select aria-label={locale === "ar" ? "القسم" : "Category"} className="h-10 rounded-md border bg-background px-3" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="ALL">{locale === "ar" ? "كل الأقسام" : "All categories"}</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{getLocalizedCategoryName(category)}</option>)}
            </select>
            <select aria-label={t.listings.stock} className="h-10 rounded-md border bg-background px-3" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
              <option value="ALL">{locale === "ar" ? "كل المخزون" : "All stock"}</option>
              <option value="IN_STOCK">{locale === "ar" ? "متوفر" : "In stock"}</option>
              <option value="OUT_OF_STOCK">{locale === "ar" ? "نفد المخزون" : "Out of stock"}</option>
            </select>
            <Button variant="ghost" onClick={() => { setSearch(""); setStatusFilter("ALL"); setCategoryFilter("ALL"); setStockFilter("ALL"); }}>{locale === "ar" ? "مسح الفلاتر" : "Clear filters"}</Button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t.common.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Listings List */}
      {filteredListings.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">{t.listings.noListings}</h3>
            <p className="text-muted-foreground mb-4">
              {search
                ? t.common.search
                : t.listings.noListingsDescription}
            </p>
            {!search && (
              <Button asChild>
                <Link href="/dashboard/listings/new">
                  <Plus className="h-4 w-4 mr-2" />
                  {t.listings.createListing}
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredListings.map((listing) => (
            <Card key={listing.id}>
              <CardContent className="p-6">
                <div className="flex gap-6">
                  <div className="relative w-24 h-24 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                    {listing.item.images && listing.item.images.length > 0 ? (
                      <Image
                        src={
                          Array.isArray(listing.item.images)
                            ? listing.item.images[0]
                            : listing.item.images
                        }
                        alt={getLocalizedName(listing.item)}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <Package className="h-8 w-8 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <h3 className="font-semibold text-lg">
                          {getLocalizedName(listing.item)}
                        </h3>
                        {locale === 'ar' && listing.item.name && listing.item.nameAr && (
                          <p className="text-sm text-muted-foreground">
                            {listing.item.name}
                          </p>
                        )}
                        {locale === 'en' && listing.item.nameAr && (
                          <p className="text-sm text-muted-foreground">
                            {listing.item.nameAr}
                          </p>
                        )}
                        {getLocalizedDescription(listing.item) && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {getLocalizedDescription(listing.item)}
                          </p>
                        )}
                      </div>
                      <div className="ml-2 flex flex-wrap items-start justify-end gap-1">
                        {listing.status === "PENDING_REVIEW" ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            {t.listings.pendingReview}
                          </Badge>
                        ) : (
                          <Badge
                            className={listing.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"}
                            variant={
                              listing.status === "ACTIVE"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {listing.status === "ACTIVE"
                              ? t.listings.active
                              : t.listings.inactive}
                          </Badge>
                        )}
                        {hiddenFromCustomers && listing.status === "ACTIVE" && (
                          <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-600 dark:text-amber-400"
                          >
                            <EyeOff className="h-3 w-3 mr-1" />
                            {t.dashboard.verificationListingHidden}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mb-3">
                      <Badge variant="outline">
                        {getLocalizedCategoryName(listing.item.category)}
                      </Badge>
                      {listing.item.brand && (
                        <Badge variant="secondary">{listing.item.brand}</Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">{t.listings.price}</p>
                        <p className="font-semibold">{formatCurrency(Number(listing.supplierPrice))}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t.listings.stock}</p>
                        <p className="font-semibold">{listing.stock}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t.projects.deliveryTime}</p>
                        <p className="font-semibold">
                          {listing.leadTimeDays} {t.projects.days}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-4">
                      {listing.status !== "PENDING_REVIEW" && <Button variant="outline" size="sm" onClick={() => toggleStatus(listing)} disabled={updatingId === listing.id}>
                        {updatingId === listing.id && <Loader2 className="h-4 w-4 animate-spin" />}
                        {listing.status === "ACTIVE" ? (locale === "ar" ? "إيقاف مؤقت" : "Deactivate") : (locale === "ar" ? "تنشيط" : "Activate")}
                      </Button>}
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/dashboard/listings/${listing.id}/edit`}>
                          <Edit className="h-4 w-4 mr-2" />
                          {t.common.edit}
                        </Link>
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(listing.id)}
                        disabled={deletingId === listing.id}
                      >
                        {deletingId === listing.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {preview && (
        <ImportPreviewModal
          preview={preview}
          importing={importing}
          onConfirm={handleConfirmImport}
          onCancel={cancelPreview}
          t={t}
        />
      )}
    </div>
    </>
  );
}

function ImportPreviewModal({
  preview,
  importing,
  onConfirm,
  onCancel,
  t,
}: {
  preview: ImportPreview;
  importing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  t: any;
}) {
  const verdictBadge = (row: ImportPreview["rows"][number]) => {
    if (row.error) {
      return (
        <Badge variant="destructive">{t.listings.importVerdictError}</Badge>
      );
    }
    if (row.verdict === "REVIEW") {
      return (
        <Badge
          variant="outline"
          className="border-amber-500 text-amber-600 dark:text-amber-400"
        >
          {t.listings.importVerdictReview}
        </Badge>
      );
    }
    if (row.verdict === "WARN") {
      return (
        <Badge
          variant="outline"
          className="border-yellow-500 text-yellow-600 dark:text-yellow-400"
        >
          {t.listings.importVerdictWarn}
        </Badge>
      );
    }
    return <Badge variant="secondary">{t.listings.importVerdictOk}</Badge>;
  };

  const validRows = preview.summary.ok + preview.summary.warn + preview.summary.review;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="w-full max-w-3xl max-h-[85vh] flex flex-col">
        <CardContent className="p-6 flex flex-col gap-4 overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold">{t.listings.importPreviewTitle}</h2>
              <p className="text-sm text-muted-foreground">
                {t.listings.importPreviewSubtitle}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={onCancel}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="secondary">
              {t.listings.importVerdictOk}: {preview.summary.ok}
            </Badge>
            <Badge
              variant="outline"
              className="border-yellow-500 text-yellow-600 dark:text-yellow-400"
            >
              {t.listings.importVerdictWarn}: {preview.summary.warn}
            </Badge>
            <Badge
              variant="outline"
              className="border-amber-500 text-amber-600 dark:text-amber-400"
            >
              {t.listings.importVerdictReview}: {preview.summary.review}
            </Badge>
            {preview.summary.errors > 0 && (
              <Badge variant="destructive">
                {t.listings.importVerdictError}: {preview.summary.errors}
              </Badge>
            )}
          </div>

          {preview.summary.review > 0 && (
            <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              <span>
                {preview.summary.review} {t.listings.importSummaryFlagged}
              </span>
            </div>
          )}

          <div className="overflow-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">
                    {t.listings.itemName ?? "Item"}
                  </th>
                  <th className="px-3 py-2 text-end font-medium">
                    {t.listings.importColCurrent}
                  </th>
                  <th className="px-3 py-2 text-end font-medium">
                    {t.listings.importColNew}
                  </th>
                  <th className="px-3 py-2 text-end font-medium">
                    {t.listings.priceHistoryDeviation}
                  </th>
                  <th className="px-3 py-2 text-end font-medium">
                    {t.listings.importColVerdict}
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row, i) => (
                  <tr key={`${row.item_id}-${i}`} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.item_name}</div>
                      {row.error && (
                        <div className="text-xs text-destructive">{row.error}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {row.current_price ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-end font-semibold">
                      {row.supplier_price}
                    </td>
                    <td className="px-3 py-2 text-end">
                      {row.deviationPct !== null && row.deviationPct !== undefined
                        ? `${row.deviationPct > 0 ? "+" : ""}${Math.round(
                            row.deviationPct
                          )}%`
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-end">{verdictBadge(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onCancel} disabled={importing}>
              {t.listings.importPreviewCancel}
            </Button>
            <Button onClick={onConfirm} disabled={importing || validRows === 0}>
              {importing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {validRows === 0
                ? t.listings.importNothingToApply
                : t.listings.importPreviewConfirm}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
