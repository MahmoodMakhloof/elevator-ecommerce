"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { SupplierListing } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { CommissionQuote } from "@/components/commission-quote";
import { notifyPriceGuard } from "@/lib/price-guard";

export default function EditListingPage() {
  const router = useRouter();
  const params = useParams();
  const { t, locale } = useI18n();
  const listingId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listing, setListing] = useState<SupplierListing | null>(null);

  const [formData, setFormData] = useState({
    supplierPrice: "",
    stock: "",
    leadTimeDays: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
  });

  useEffect(() => {
    loadListing();
  }, [listingId]);

  const loadListing = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getListing(listingId);
      setListing(data);
      setFormData({
        supplierPrice: data.supplierPrice.toString(),
        stock: data.stock.toString(),
        leadTimeDays: data.leadTimeDays.toString(),
        status: data.status,
      });
    } catch (error: any) {
      console.error("Error loading listing:", error);
      toast.error(error?.response?.data?.message || t.listings.failedToLoadListing);
      router.push("/dashboard/listings");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setSaving(true);
    try {
      const updated = await apiClient.updateListing(listingId, {
        supplierPrice: parseFloat(formData.supplierPrice),
        stock: parseInt(formData.stock, 10),
        leadTimeDays: parseInt(formData.leadTimeDays, 10),
        status: formData.status,
      });

      notifyPriceGuard(updated?.priceGuard, t, t.listings.listingUpdated);
      router.push("/dashboard/listings");
    } catch (error: any) {
      console.error("Error updating listing:", error);
      toast.error(error?.response?.data?.message || t.listings.failedToUpdateListing);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!listing) {
    return null;
  }

  // Helper to get localized item name
  const getItemName = () => {
    return locale === 'ar' && listing.item.nameAr ? listing.item.nameAr : listing.item.name;
  };

  // Helper to get localized category name
  const getCategoryName = () => {
    if (!listing.item.category) return '';
    return locale === 'ar' && (listing.item.category as any).nameAr 
      ? (listing.item.category as any).nameAr 
      : listing.item.category.name;
  };

  // Helper to get localized brand
  const getBrand = () => {
    if (!listing.item.brand) return null;
    return locale === 'ar' && (listing.item as any).brandAr ? (listing.item as any).brandAr : listing.item.brand;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/listings">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{t.listings.editListing}</h1>
          <p className="text-muted-foreground mt-1">
            {t.listings.updatePricingDescription}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.listings.itemInformation}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <p className="font-semibold">{getItemName()}</p>
            {locale === 'en' && listing.item.nameAr && (
              <p className="text-sm text-muted-foreground">{listing.item.nameAr}</p>
            )}
            {locale === 'ar' && listing.item.name !== listing.item.nameAr && (
              <p className="text-sm text-muted-foreground">{listing.item.name}</p>
            )}
            <div className="flex gap-2 mt-2">
              <span className="text-sm text-muted-foreground">
                {t.listings.category}: {getCategoryName()}
              </span>
              {getBrand() && (
                <span className="text-sm text-muted-foreground">
                  {t.listings.brand}: {getBrand()}
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>{t.listings.pricingAndStock}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="supplierPrice">{t.listings.supplierPriceRequired}</Label>
              <Input
                id="supplierPrice"
                type="number"
                step="0.01"
                min="0"
                value={formData.supplierPrice}
                onChange={(e) =>
                  setFormData({ ...formData, supplierPrice: e.target.value })
                }
                required
              />
              <p className="text-xs text-muted-foreground">
                {t.listings.supplierPriceDescription}
              </p>
              <CommissionQuote price={formData.supplierPrice} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="stock">{t.listings.stockRequired}</Label>
                <Input
                  id="stock"
                  type="number"
                  min="0"
                  value={formData.stock}
                  onChange={(e) =>
                    setFormData({ ...formData, stock: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="leadTimeDays">{t.listings.leadTimeDaysRequired}</Label>
                <Input
                  id="leadTimeDays"
                  type="number"
                  min="0"
                  value={formData.leadTimeDays}
                  onChange={(e) =>
                    setFormData({ ...formData, leadTimeDays: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">{t.listings.status}</Label>
              <Select
                value={formData.status}
                onValueChange={(value: "ACTIVE" | "INACTIVE") =>
                  setFormData({ ...formData, status: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">{t.listings.active}</SelectItem>
                  <SelectItem value="INACTIVE">{t.listings.inactive}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/listings">{t.common.cancel}</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t.listings.saving}
              </>
            ) : (
              t.listings.saveChanges
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

