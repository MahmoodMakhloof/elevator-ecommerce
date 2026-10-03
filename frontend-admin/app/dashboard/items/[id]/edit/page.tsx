"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Item, CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { buildItemUpdatePayload } from "@/lib/items/item-payload";
import { rowsToSpecs, specsToRows, type SpecRowValue } from "@/lib/items/spec-rows";
import { SpecsEditor } from "@/components/items/SpecsEditor";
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

export default function EditItemPage() {
  const router = useRouter();
  const params = useParams();
  const itemId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [item, setItem] = useState<Item | null>(null);
  const [specRows, setSpecRows] = useState<SpecRowValue[]>([]);

  const [formData, setFormData] = useState({
    name: "",
    nameAr: "",
    description: "",
    descriptionAr: "",
    seoTitle: "",
    seoDescription: "",
    categoryId: "",
    brand: "",
    brandId: "",
    images: [] as string[],
    isActive: true,
    length: "",
    width: "",
    height: "",
    weight: "",
  });

  useEffect(() => {
    loadData();
  }, [itemId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [itemData, categoriesData] = await Promise.all([
        apiClient.getItem(itemId),
        // The tree, not the flat list: products may only be attached to a
        // sub-category, so the form needs the parent/child structure.
        apiClient.getCategoryTree(),
      ]);
      setItem(itemData);
      setSpecRows(specsToRows(itemData.specifications));
      setTree(categoriesData || []);

      // Populate form
      setFormData({
        name: itemData.name || "",
        nameAr: itemData.nameAr || "",
        description: itemData.description || "",
        descriptionAr: itemData.descriptionAr || "",
        seoTitle: itemData.seoTitle || "",
        seoDescription: itemData.seoDescription || "",
        categoryId: itemData.categoryId || "",
        brand: itemData.brand || "",
        brandId: itemData.brandId || "",
        images: Array.isArray(itemData.images) ? itemData.images : [],
        isActive: itemData.isActive ?? true,
        length: itemData.length ? String(itemData.length) : "",
        width: itemData.width ? String(itemData.width) : "",
        height: itemData.height ? String(itemData.height) : "",
        weight: itemData.weight ? String(itemData.weight) : "",
      });
    } catch (error: any) {
      console.error("Error loading data:", error);
      toast.error(error?.response?.data?.message || "تعذر تحميل الصنف");
      router.push("/dashboard/items");
    } finally {
      setLoading(false);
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
      toast.success("تم رفع الصورة بنجاح");
    } catch (error: any) {
      console.error("Error uploading image:", error);
      toast.error(error?.response?.data?.message || "تعذر رفع الصورة");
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
      toast.error("الاسم والتصنيف مطلوبان");
      return;
    }

    setSaving(true);
    try {
      // Always sent (as {} when every row was removed) so clearing sticks.
      const specifications = rowsToSpecs(specRows, item?.specifications);

      await apiClient.updateItem(
        itemId,
        buildItemUpdatePayload(formData, specifications)
      );

      toast.success("تم تحديث الصنف بنجاح");
      router.push("/dashboard/items");
    } catch (error: any) {
      console.error("Error updating item:", error);
      toast.error(error?.response?.data?.message || "تعذر تحديث الصنف");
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

  if (!item) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/items">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">تعديل الصنف</h1>
          <p className="text-muted-foreground mt-1">
            تحديث بيانات الصنف
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>بيانات الصنف</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">الاسم *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nameAr">الاسم (بالعربية)</Label>
                <Input
                  id="nameAr"
                  value={formData.nameAr}
                  onChange={(e) =>
                    setFormData({ ...formData, nameAr: e.target.value })
                  }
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
                <Label>ظاهر في المتجر</Label>
                <p className="text-xs text-muted-foreground">
                  إخفاء المنتج يزيله من الكتالوج والبحث وخريطة الموقع. تظل الطلبات وعروض الموردين الحالية محفوظة.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="brand">العلامة التجارية</Label>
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
                  هل الشركة المصنعة غير موجودة؟{" "}
                  <Link href="/dashboard/brands/new" className="underline">
                    أضفها في العلامات التجارية
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">الوصف</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="descriptionAr">الوصف (بالعربية)</Label>
              <Textarea
                id="descriptionAr"
                value={formData.descriptionAr}
                onChange={(e) =>
                  setFormData({ ...formData, descriptionAr: e.target.value })
                }
                rows={3}
              />
            </div>

            <div className="space-y-4 rounded-lg border p-4">
              <div>
                <h3 className="font-semibold">الظهور في جوجل</h3>
                <p className="text-sm text-muted-foreground">
                  اتركهم فاضيين ليتولّد العنوان والوصف تلقائيًا من اسم المنتج.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoTitle">عنوان SEO</Label>
                <Input
                  id="seoTitle"
                  value={formData.seoTitle}
                  maxLength={255}
                  onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })}
                />
                <p className={`text-xs ${formData.seoTitle.length > 60 ? "text-destructive" : "text-muted-foreground"}`}>
                  {formData.seoTitle.length} / 60 حرف — جوجل يقص ما بعد 60 تقريبًا
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoDescription">وصف SEO</Label>
                <Textarea
                  id="seoDescription"
                  value={formData.seoDescription}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setFormData({ ...formData, seoDescription: e.target.value })}
                />
                <p className={`text-xs ${formData.seoDescription.length > 160 ? "text-destructive" : "text-muted-foreground"}`}>
                  {formData.seoDescription.length} / 160 حرف
                </p>
              </div>
            </div>

            <SpecsEditor rows={specRows} onChange={setSpecRows} />

            <div className="border-t pt-4">
              <h3 className="text-lg font-semibold mb-4">أبعاد الشحن والوزن</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="length">الطول (سم)</Label>
                  <Input
                    id="length"
                    type="number"
                    step="0.01"
                    value={formData.length}
                    onChange={(e) =>
                      setFormData({ ...formData, length: e.target.value })
                    }
                    placeholder="مثال: 30.5"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="width">العرض (سم)</Label>
                  <Input
                    id="width"
                    type="number"
                    step="0.01"
                    value={formData.width}
                    onChange={(e) =>
                      setFormData({ ...formData, width: e.target.value })
                    }
                    placeholder="مثال: 20.0"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="height">الارتفاع (سم)</Label>
                  <Input
                    id="height"
                    type="number"
                    step="0.01"
                    value={formData.height}
                    onChange={(e) =>
                      setFormData({ ...formData, height: e.target.value })
                    }
                    placeholder="مثال: 15.5"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weight">الوزن (كجم)</Label>
                  <Input
                    id="weight"
                    type="number"
                    step="0.01"
                    value={formData.weight}
                    onChange={(e) =>
                      setFormData({ ...formData, weight: e.target.value })
                    }
                    placeholder="مثال: 2.5"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                مطلوبة لحساب تكلفة الشحن بدقة. الحجم = الطول × العرض × الارتفاع (سم³)
              </p>
            </div>

            <div className="space-y-2">
              <Label>الصور</Label>
              <div className="flex flex-wrap gap-4">
                {formData.images.map((url, index) => (
                  <div key={index} className="relative group">
                    <img
                      src={url}
                      alt={`الصورة ${index + 1}`}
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
            <Link href="/dashboard/items">إلغاء</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الحفظ...
              </>
            ) : (
              "حفظ التغييرات"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

