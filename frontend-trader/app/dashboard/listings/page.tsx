"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { SupplierListing } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  PackagePlus,
} from "lucide-react";
import Image from "next/image";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";

export default function ListingsPage() {
  const { t, locale } = useI18n();
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    loadListings();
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
    if (!search) return true;
    const searchLower = search.toLowerCase();
    const itemName = getLocalizedName(listing.item).toLowerCase();
    const itemBrand = listing.item.brand?.toLowerCase() || '';
    const itemDescription = getLocalizedDescription(listing.item)?.toLowerCase() || '';
    
    return (
      itemName.includes(searchLower) ||
      itemBrand.includes(searchLower) ||
      itemDescription.includes(searchLower)
    );
  });

  const handleDelete = async (id: string) => {
    if (!confirm(t.listings.confirmDelete)) {
      return;
    }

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

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const result = await apiClient.importListingsFromExcel(file);
      toast.success(
        `Import completed: ${result.created} created, ${
          result.updated
        } updated${
          result.errors.length > 0 ? `, ${result.errors.length} errors` : ""
        }`
      );
      if (result.errors.length > 0) {
        console.error("Import errors:", result.errors);
      }
      loadListings();
    } catch (error: any) {
      console.error("Error importing listings:", error);
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setImporting(false);
      // Reset input
      e.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.listings.myListings}</h1>
          <p className="text-muted-foreground mt-1">
            {t.listings.noListingsDescription}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport} disabled={exporting}>
            {exporting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            {t.analytics.exportExcel}
          </Button>
          <label className="cursor-pointer">
            <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground h-9 px-4 py-2">
              {importing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              Import Excel
            </span>
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleImport}
              disabled={importing}
            />
          </label>
          <Button variant="outline" asChild>
            <Link href="/dashboard/item-requests">
              <PackagePlus className="h-4 w-4 mr-2" />
              {t.itemRequests.requestNew}
            </Link>
          </Button>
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
        <CardContent className="pt-6">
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
                      <Badge
                        variant={
                          listing.status === "ACTIVE" ? "default" : "secondary"
                        }
                        className="ml-2"
                      >
                        {listing.status === "ACTIVE" ? t.listings.active : t.listings.inactive}
                      </Badge>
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
                        <p className="font-semibold">{listing.supplierPrice} {t.common.egp}</p>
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

                    <div className="flex gap-2 mt-4">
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
    </div>
  );
}
