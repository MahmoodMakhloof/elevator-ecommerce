"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { rowsToSpecs, type SpecRowValue } from "@/lib/items/spec-rows";
import { parseOemList } from "@/lib/items/item-payload";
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
import { PageHeader, Section } from "@/components/admin";

export default function NewItemPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [uploading, setUploading] = useState(false);
  const [specRows, setSpecRows] = useState<SpecRowValue[]>([]);

  const [formData, setFormData] = useState({
    name: "",
    nameAr: "",
    description: "",
    descriptionAr: "",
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
      toast.error("تعذّر تحميل التصنيفات");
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

    setLoading(true);
    try {
      const specs = rowsToSpecs(specRows);
      const specifications = Object.keys(specs).length > 0 ? specs : undefined;

      await apiClient.createItem({
        name: formData.name,
        nameAr: formData.nameAr || undefined,
        description: formData.description || undefined,
        descriptionAr: formData.descriptionAr || undefined,
        categoryId: formData.categoryId,
        brand: formData.brand || undefined,
        brandId: formData.brandId || undefined,
        mpn: formData.mpn.trim() || undefined,
        oemPartNumbers: parseOemList(formData.oemPartNumbers),
        specifications,
        images: formData.images.length > 0 ? formData.images : undefined,
        isActive: formData.isActive,
        length: formData.length ? parseFloat(formData.length) : undefined,
        width: formData.width ? parseFloat(formData.width) : undefined,
        height: formData.height ? parseFloat(formData.height) : undefined,
        weight: formData.weight ? parseFloat(formData.weight) : undefined,
      });

      toast.success("تم إنشاء الصنف بنجاح");
      router.push("/dashboard/items");
    } catch (error) {
      console.error("Error creating item:", error);
      toast.error(`تعذّر إنشاء الصنف: ${apiErrorText(error)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="صنف جديد"
        description="إنشاء صنف في الكتالوج يمكن للموردين عرضه"
        backHref="/dashboard/items"
        backLabel="الأصناف"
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
                  placeholder="باب مصعد نصف أوتوماتيكي"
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
                  placeholder="باب مصعد - نصف أوتوماتيك"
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
                  ألغِ التفعيل لإخفاء الصنف من الكتالوج والبحث وخريطة الموقع حتى تنتهي من إعداده.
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
                placeholder="باب مصعد نصف أوتوماتيكي عالي الجودة..."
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
                placeholder="باب مصعد عالي الجودة..."
                rows={3}
              />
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
            <Link href="/dashboard/items">إلغاء</Link>
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
                جارٍ الإنشاء...
              </>
            ) : (
              "إنشاء الصنف"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

