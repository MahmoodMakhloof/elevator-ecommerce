"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Item, CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { buildItemUpdatePayload } from "@/lib/items/item-payload";
import { rowsToSpecs, specsToRows, type SpecRowValue } from "@/lib/items/spec-rows";
import { SpecsEditor } from "@/components/items/SpecsEditor";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MainSubCategorySelect } from "@/components/ui/main-sub-category-select";
import { BrandSelect } from "@/components/ui/brand-select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";

export default function EditItemPage() {
  const router = useRouter();
  const params = useParams();
  const itemId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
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
    mpn: "",
    oemPartNumbers: "",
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
    setLoadError(null);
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
        mpn: itemData.mpn || "",
        oemPartNumbers: Array.isArray(itemData.oemPartNumbers) ? itemData.oemPartNumbers.join("\n") : "",
        images: Array.isArray(itemData.images) ? itemData.images : [],
        isActive: itemData.isActive ?? true,
        length: itemData.length ? String(itemData.length) : "",
        width: itemData.width ? String(itemData.width) : "",
        height: itemData.height ? String(itemData.height) : "",
        weight: itemData.weight ? String(itemData.weight) : "",
      });
    } catch (error) {
      console.error("Error loading data:", error);
      setLoadError(error);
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
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error(`تعذّر رفع الصورة: ${apiErrorText(error)}`);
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
      router.push(`/dashboard/items/${itemId}`);
    } catch (error) {
      console.error("Error updating item:", error);
      toast.error(`تعذّر تحديث الصنف: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading || loadError || !item) {
    return (
      <div>
        <PageHeader title="تعديل الصنف" backHref={`/dashboard/items/${itemId}`} backLabel="الصنف" />
        {loading ? (
          <LoadingState variant="detail" />
        ) : (
          <ErrorState
            error={loadError}
            title="تعذّر تحميل الصنف"
            onRetry={() => void loadData()}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="تعديل الصنف"
        description="تحديث بيانات الصنف"
        backHref={`/dashboard/items/${itemId}`}
        backLabel="الصنف"
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Section title="بيانات الصنف" contentClassName="space-y-4">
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

            <div className="flex items-center gap-3 rounded-md border border-border p-3">
              <Switch
                checked={formData.isActive}
                onCheckedChange={(isActive) =>
                  setFormData({ ...formData, isActive })
                }
              />
              <div>
                <Label>ظاهر في المتجر</Label>
                <p className="text-xs text-muted-foreground">
                  إخفاء الصنف يزيله من الكتالوج والبحث وخريطة الموقع. تظل الطلبات وعروض الموردين الحالية محفوظة.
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

              <div className="space-y-2">
                <Label htmlFor="mpn">رقم القطعة (Part Number)</Label>
                <Input
                  id="mpn"
                  dir="ltr"
                  value={formData.mpn}
                  placeholder="KM-51 0042"
                  onChange={(e) => setFormData({ ...formData, mpn: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  الرقم المطبوع على القطعة من المصنّع. يُطابَق بأي كتابة (مسافات أو شرطات أو أرقام عربية).
                </p>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="oemPartNumbers">أرقام OEM البديلة</Label>
                <Textarea
                  id="oemPartNumbers"
                  dir="ltr"
                  rows={3}
                  value={formData.oemPartNumbers}
                  placeholder={"OEM-77X\nAB-1000"}
                  onChange={(e) => setFormData({ ...formData, oemPartNumbers: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">رقم في كل سطر (أو افصل بفاصلة). يستخدمها نظام ERP لمطابقة القطع.</p>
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

            <div className="space-y-4 rounded-md border border-border bg-surface p-4">
              <div>
                <h3 className="font-semibold">الظهور في جوجل</h3>
                <p className="text-sm text-muted-foreground">
                  اترك الحقلين فارغين ليُنشأ العنوان والوصف تلقائيًا من اسم الصنف.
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
                  {formatNumber(formData.seoTitle.length)} / {formatNumber(60)} حرف؛ يقتطع جوجل ما بعد {formatNumber(60)} حرفًا تقريبًا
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
                  {formatNumber(formData.seoDescription.length)} / {formatNumber(160)} حرف
                </p>
              </div>
            </div>

            <SpecsEditor rows={specRows} onChange={setSpecRows} />

            <div className="border-t border-border pt-4">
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
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`الصورة ${index + 1}`}
                      className="size-24 rounded border border-border object-cover"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute -top-2 -end-2 size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={() => removeImage(index)}
                      aria-label={`حذف الصورة ${index + 1}`}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                <label className="flex size-24 cursor-pointer items-center justify-center rounded border-2 border-dashed border-border transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted">
                  <span className="sr-only">إضافة صورة</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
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
        </Section>

        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href={`/dashboard/items/${itemId}`}>إلغاء</Link>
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

