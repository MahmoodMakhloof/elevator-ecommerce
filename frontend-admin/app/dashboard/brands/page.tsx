"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Brand } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Tag, Plus, Pencil, Trash2, ImageOff } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BrandsPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBrands();
  }, []);

  const loadBrands = async () => {
    setLoading(true);
    try {
      // Inactive brands are included: the admin must be able to see and
      // re-enable the ones they hid.
      const data = await apiClient.getBrands(true);
      setBrands(data || []);
    } catch (error) {
      console.error("Error loading brands:", error);
      toast.error("تعذر تحميل العلامات التجارية");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (brand: Brand) => {
    if (!confirm(`هل أنت متأكد من حذف «${brand.name}»؟`)) return;

    try {
      await apiClient.deleteBrand(brand.id);
      toast.success("تم حذف العلامة التجارية");
      loadBrands();
    } catch (error: any) {
      // The API refuses while products are still linked and says how many —
      // surfacing that message is more useful than a generic failure.
      const message =
        error.response?.data?.message || error.message || "تعذر حذف العلامة التجارية";
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const linked = brands.filter((b) => (b._count?.items ?? 0) > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            إدارة العلامات التجارية
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            {brands.length} شركة مصنعة, {linked} لديها منتجات
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/brands/new">
            <Plus className="me-2 h-4 w-4" />
            علامة تجارية جديدة
          </Link>
        </Button>
      </div>

      {brands.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Tag className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">لا توجد علامات تجارية</p>
            <Button asChild className="mt-4">
              <Link href="/dashboard/brands/new">
                <Plus className="me-2 h-4 w-4" />
                إنشاء أول علامة تجارية
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-2 shadow-lg">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50">
                  <tr className="text-start">
                    <th className="p-4 font-medium w-20">الشعار</th>
                    <th className="p-4 font-medium">الاسم</th>
                    <th className="p-4 font-medium">الرابط المختصر</th>
                    <th className="p-4 font-medium text-end">المنتجات</th>
                    <th className="p-4 font-medium">الحالة</th>
                    <th className="p-4 font-medium text-end">الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {brands.map((brand) => {
                    const itemCount = brand._count?.items ?? 0;
                    return (
                      <tr key={brand.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="p-4">
                          {brand.logo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={brand.logo}
                              alt={brand.name}
                              className="h-10 w-10 rounded object-contain bg-white border"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded border border-dashed flex items-center justify-center bg-muted/50">
                              <ImageOff className="h-4 w-4 text-muted-foreground/50" />
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="font-medium">{brand.name}</div>
                          {brand.nameAr && (
                            <div className="text-muted-foreground" dir="rtl">
                              {brand.nameAr}
                            </div>
                          )}
                        </td>
                        <td className="p-4 font-mono text-xs text-muted-foreground">
                          {brand.slug}
                        </td>
                        <td className="p-4 text-end tabular-nums">
                          {itemCount > 0 ? (
                            <Link
                              href={`/dashboard/items?brandId=${brand.id}`}
                              className="text-primary hover:underline"
                            >
                              {itemCount}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </td>
                        <td className="p-4">
                          <Badge variant={brand.isActive ? "default" : "secondary"}>
                            {brand.isActive ? "نشط" : "غير نشط"}
                          </Badge>
                        </td>
                        <td className="p-4">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="icon" asChild>
                              <Link href={`/dashboard/brands/${brand.id}/edit`}>
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => handleDelete(brand)}
                              // Deleting would unlink every product, so the API
                              // refuses; disabling here says so before the click.
                              disabled={itemCount > 0}
                              title={
                                itemCount > 0
                                  ? `${itemCount} منتج لا يزال مرتبطًا بهذه العلامة التجارية`
                                  : "حذف العلامة التجارية"
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
