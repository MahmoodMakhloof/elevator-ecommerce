"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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

export default function NewListingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  // Typeahead handled inside ItemPicker
  const [selectedItemId, setSelectedItemId] = useState("");

  const [formData, setFormData] = useState({
    itemId: "",
    minPrice: "",
    maxPrice: "",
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
      toast.error("Failed to load available items");
    }
  };

  const handleItemSelect = (itemId: string) => {
    setSelectedItemId(itemId);
    setFormData({ ...formData, itemId });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.itemId) {
      toast.error("Please select an item");
      return;
    }

    if (parseFloat(formData.minPrice) > parseFloat(formData.maxPrice)) {
      toast.error("Min price must be less than or equal to max price");
      return;
    }

    setLoading(true);
    try {
      await apiClient.createListing({
        itemId: formData.itemId,
        minPrice: parseFloat(formData.minPrice),
        maxPrice: parseFloat(formData.maxPrice),
        stock: parseInt(formData.stock, 10),
        leadTimeDays: parseInt(formData.leadTimeDays, 10),
        status: formData.status,
      });

      toast.success("Listing created successfully");
      router.push("/dashboard/listings");
    } catch (error: any) {
      console.error("Error creating listing:", error);
      toast.error(error?.response?.data?.message || "Failed to create listing");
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
          <h1 className="text-3xl font-bold">New Listing</h1>
          <p className="text-muted-foreground mt-1">
            Create a listing for an existing item
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Item Selection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Label>Item *</Label>
            <ItemPicker
              items={items}
              value={selectedItemId}
              onSelect={handleItemSelect}
              placeholder="Type to search items..."
            />
            {!selectedItemId && (
              <p className="text-xs text-muted-foreground">
                You must select an item to create a listing.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pricing & Stock</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="minPrice">Min Price (EGP) *</Label>
                <Input
                  id="minPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.minPrice}
                  onChange={(e) =>
                    setFormData({ ...formData, minPrice: e.target.value })
                  }
                  placeholder="1000"
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Hidden from clients
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="maxPrice">Max Price (EGP) *</Label>
                <Input
                  id="maxPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.maxPrice}
                  onChange={(e) =>
                    setFormData({ ...formData, maxPrice: e.target.value })
                  }
                  placeholder="1500"
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Hidden from clients
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="stock">Stock *</Label>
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
                <Label htmlFor="leadTimeDays">Lead Time (Days) *</Label>
                <Input
                  id="leadTimeDays"
                  type="number"
                  min="0"
                  value={formData.leadTimeDays}
                  onChange={(e) =>
                    setFormData({ ...formData, leadTimeDays: e.target.value })
                  }
                  placeholder="7"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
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
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/listings">Cancel</Link>
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              "Create Listing"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
