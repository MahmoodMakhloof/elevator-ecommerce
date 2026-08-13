"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MainSubCategorySelect } from "@/components/ui/main-sub-category-select";
import { BrandSelect } from "@/components/ui/brand-select";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Loader2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";

export default function NewItemPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [uploading, setUploading] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    nameAr: "",
    description: "",
    descriptionAr: "",
    categoryId: "",
    brand: "",
    brandId: "",
    specifications: "",
    images: [] as string[],
    isActive: true,
    length: "",
    width: "",
    height: "",
    weight: "",
  });

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      // The tree, not the flat list: products may only be attached to a
      // sub-category, so the form needs the parent/child structure.
      const data = await apiClient.getCategoryTree();
      setTree(data || []);
    } catch (error) {
      console.error("Error loading categories:", error);
      toast.error("Failed to load categories");
    }
  };

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const response = await apiClient.uploadImage(file);
      setFormData((prev) => ({
        ...prev,
        images: [...prev.images, response.url],
      }));
      toast.success("Image uploaded successfully");
    } catch (error: any) {
      console.error("Error uploading image:", error);
      toast.error(error?.response?.data?.message || "Failed to upload image");
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.categoryId) {
      toast.error("Name and category are required");
      return;
    }

    setLoading(true);
    try {
      let specifications: Record<string, any> | undefined;
      if (formData.specifications.trim()) {
        try {
          specifications = JSON.parse(formData.specifications);
        } catch {
          toast.error("Invalid JSON in specifications");
          return;
        }
      }

      await apiClient.createItem({
        name: formData.name,
        nameAr: formData.nameAr || undefined,
        description: formData.description || undefined,
        descriptionAr: formData.descriptionAr || undefined,
        categoryId: formData.categoryId,
        brand: formData.brand || undefined,
        brandId: formData.brandId || undefined,
        specifications,
        images: formData.images.length > 0 ? formData.images : undefined,
        isActive: formData.isActive,
        length: formData.length ? parseFloat(formData.length) : undefined,
        width: formData.width ? parseFloat(formData.width) : undefined,
        height: formData.height ? parseFloat(formData.height) : undefined,
        weight: formData.weight ? parseFloat(formData.weight) : undefined,
      });

      toast.success("Item created successfully");
      router.push("/dashboard/items");
    } catch (error: any) {
      console.error("Error creating item:", error);
      toast.error(error?.response?.data?.message || "Failed to create item");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/items">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">New Item</h1>
          <p className="text-muted-foreground mt-1">
            Create a new global item that suppliers can list
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Item Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="Elevator Door - Semi Automatic"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nameAr">Name (Arabic)</Label>
                <Input
                  id="nameAr"
                  value={formData.nameAr}
                  onChange={(e) =>
                    setFormData({ ...formData, nameAr: e.target.value })
                  }
                  placeholder="باب مصعد - نصف أوتوماتيك"
                />
              </div>
            </div>

            <MainSubCategorySelect
              tree={tree}
              value={formData.categoryId}
              onChange={(categoryId) => setFormData({ ...formData, categoryId })}
            />

            <div className="flex items-center gap-3 rounded-md border p-3">
              <Switch
                checked={formData.isActive}
                onCheckedChange={(isActive) =>
                  setFormData({ ...formData, isActive })
                }
              />
              <div>
                <Label>Visible on the storefront</Label>
                <p className="text-xs text-muted-foreground">
                  Turn this off to keep the product out of the catalog, search,
                  and sitemap while you finish setting it up.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="brand">Brand</Label>
                <BrandSelect
                  value={formData.brandId}
                  // The denormalised `brand` text is kept in step with the link
                  // so the two never disagree.
                  onValueChange={(brandId, brand) =>
                    setFormData({
                      ...formData,
                      brandId: brandId ?? "",
                      brand: brand?.name ?? "",
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Missing a manufacturer?{" "}
                  <Link href="/dashboard/brands/new" className="underline">
                    Add it under Brands
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                placeholder="High quality semi-automatic elevator door..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="descriptionAr">Description (Arabic)</Label>
              <Textarea
                id="descriptionAr"
                value={formData.descriptionAr}
                onChange={(e) =>
                  setFormData({ ...formData, descriptionAr: e.target.value })
                }
                placeholder="باب مصعد عالي الجودة..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="specifications">Specifications (JSON)</Label>
              <Textarea
                id="specifications"
                value={formData.specifications}
                onChange={(e) =>
                  setFormData({ ...formData, specifications: e.target.value })
                }
                placeholder='{"origin": "TURKEY", "capacity": 1000, "speed": 1.0}'
                rows={4}
              />
              <p className="text-xs text-muted-foreground">
                Enter specifications as JSON object (optional)
              </p>
            </div>

            <div className="border-t pt-4">
              <h3 className="text-lg font-semibold mb-4">Shipping Dimensions & Weight</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="length">Length (cm)</Label>
                  <Input
                    id="length"
                    type="number"
                    step="0.01"
                    value={formData.length}
                    onChange={(e) =>
                      setFormData({ ...formData, length: e.target.value })
                    }
                    placeholder="e.g. 30.5"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="width">Width (cm)</Label>
                  <Input
                    id="width"
                    type="number"
                    step="0.01"
                    value={formData.width}
                    onChange={(e) =>
                      setFormData({ ...formData, width: e.target.value })
                    }
                    placeholder="e.g. 20.0"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="height">Height (cm)</Label>
                  <Input
                    id="height"
                    type="number"
                    step="0.01"
                    value={formData.height}
                    onChange={(e) =>
                      setFormData({ ...formData, height: e.target.value })
                    }
                    placeholder="e.g. 15.5"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weight">Weight (kg)</Label>
                  <Input
                    id="weight"
                    type="number"
                    step="0.01"
                    value={formData.weight}
                    onChange={(e) =>
                      setFormData({ ...formData, weight: e.target.value })
                    }
                    placeholder="e.g. 2.5"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Required for accurate shipping cost calculation. Volume = L × W × H (cm³)
              </p>
            </div>

            <div className="space-y-2">
              <Label>Images</Label>
              <div className="flex flex-wrap gap-4">
                {formData.images.map((url, index) => (
                  <div key={index} className="relative group">
                    <img
                      src={url}
                      alt={`Image ${index + 1}`}
                      className="w-24 h-24 object-cover rounded border"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute -top-2 -right-2 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => removeImage(index)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                <label className="flex items-center justify-center w-24 h-24 border-2 border-dashed rounded cursor-pointer hover:bg-muted transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageUpload(file);
                    }}
                    disabled={uploading}
                  />
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin" />
                  ) : (
                    <Upload className="h-6 w-6 text-muted-foreground" />
                  )}
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/items">Cancel</Link>
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              "Create Item"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

