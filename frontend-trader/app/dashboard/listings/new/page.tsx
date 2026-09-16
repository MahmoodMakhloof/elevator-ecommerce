"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Item } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { ItemPicker } from "@/components/ui/item-picker";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { notifyPriceGuard } from "@/lib/price-guard";

export default function NewListingPage() {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  // Typeahead handled inside ItemPicker
  const [selectedItemId, setSelectedItemId] = useState("");

  const [formData, setFormData] = useState({
    itemId: "",
    supplierPrice: "",
    stock: "",
    leadTimeDays: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
  });

  useEffect(() => {
    loadAvailableItems();
  }, []);
  const loadAvailableItems = async () => {
    try {
      const data = await apiClient.getAvailableItemsForListing();
      setItems(Array.isArray(data) ? data : data.items || []);
    } catch (error) {
      console.error("Error loading available items:", error);
      toast.error(t.listings.failedToLoadItems);
    }
  };

  const handleItemSelect = (itemId: string) => {
    setSelectedItemId(itemId);
    setFormData({ ...formData, itemId });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.itemId) {
      toast.error(t.listings.pleaseSelectItem);
      return;
    }

    setLoading(true);
    try {
      const created = await apiClient.createListing({
        itemId: formData.itemId,
        supplierPrice: parseFloat(formData.supplierPrice),
        stock: parseInt(formData.stock, 10),
        leadTimeDays: parseInt(formData.leadTimeDays, 10),
        status: formData.status,
      });

      notifyPriceGuard(created?.priceGuard, t, t.listings.listingCreated);
      setSelectedItemId("");
      setFormData({ itemId: "", supplierPrice: "", stock: "", leadTimeDays: "", status: "ACTIVE" });
      setItems((current) => current.filter((item) => item.id !== formData.itemId));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error: any) {
      console.error("Error creating listing:", error);
      toast.error(error?.response?.data?.message || t.listings.failedToCreateListing);
    } finally {
      setLoading(false);
    }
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
          <h1 className="text-3xl font-bold">{t.listings.newListing}</h1>
          <p className="text-muted-foreground mt-1">
            {t.listings.createListingDescription}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>{t.listings.itemSelection}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Label>{t.listings.itemRequired}</Label>
            <ItemPicker
              key={selectedItemId || "empty"}
              items={items}
              disabled={loading}
              value={selectedItemId}
              onSelect={handleItemSelect}
              placeholder={t.listings.searchItems}
            />
            {!selectedItemId && (
              <p className="text-xs text-muted-foreground">
                {t.listings.mustSelectItem}
              </p>
            )}
          </CardContent>
        </Card>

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
                placeholder="1000"
                required
              />
              <p className="text-xs text-muted-foreground">
                {t.listings.supplierPriceDescription}
              </p>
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
                  placeholder="50"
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
                  placeholder={t.listings.leadTimeDaysPlaceholder}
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
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t.listings.creating}
              </>
            ) : (
              t.listings.createListing
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
