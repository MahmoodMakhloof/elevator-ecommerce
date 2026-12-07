"use client";

import { arabicLabel } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BomPattern } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Check, Edit, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Skeleton } from "@/components/ui/skeleton";
import NextImage from "next/image";

export default function ViewBomPatternPage() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [pattern, setPattern] = useState<BomPattern | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [patternData, itemsData] = await Promise.all([
          apiClient.getBomPattern(id),
          apiClient.getItems(),
        ]);
        setPattern(patternData);
        setItems(Array.isArray(itemsData) ? itemsData : itemsData.items || []);
      } catch (error: unknown) {
        const err = error as {
          response?: { data?: { message?: string } };
          message?: string;
        };
        const message =
          err?.response?.data?.message ||
          err?.message ||
          "تعذر تحميل القالب";
        toast.error(message);
        router.push("/dashboard/bom-patterns");
      } finally {
        setLoading(false);
      }
    };
    if (id) load();
  }, [id, router]);

  const handleDelete = async () => {
    if (!confirm("هل أنت متأكد من حذف قالب قائمة المواد؟")) return;
    setDeleting(true);
    try {
      await apiClient.deleteBomPattern(id);
      toast.success("تم حذف قالب قائمة المواد");
      router.push("/dashboard/bom-patterns");
    } catch (error: unknown) {
      const err = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "تعذر حذف القالب";
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!pattern) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">القالب غير موجود</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/bom-patterns">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold">{pattern.name}</h1>
            <Badge variant={pattern.isActive ? "default" : "secondary"}>
              {pattern.isActive ? "نشط" : "غير نشط"}
            </Badge>
          </div>
          {pattern.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {pattern.description}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
            disabled={deleting}
            className="gap-2"
          >
            <Trash2 className="h-4 w-4" />
            {deleting ? "جارٍ الحذف..." : "حذف"}
          </Button>
          <Button asChild className="gap-2">
            <Link href={`/dashboard/bom-patterns/${id}/edit`}>
              <Edit className="h-4 w-4" />
              تعديل
            </Link>
          </Button>
        </div>
      </div>

      {/* Pattern Info */}
      <Card>
        <CardHeader>
          <CardTitle>بيانات القالب</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-sm text-muted-foreground">الأولوية</p>
              <p className="font-medium">{pattern.priority}</p>
              <p className="text-xs text-muted-foreground mt-1">
                تُراجع القوالب ذات الأولوية الأعلى أولًا
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">الحالة</p>
              <Badge
                variant={pattern.isActive ? "default" : "secondary"}
                className="mt-1"
              >
                {pattern.isActive ? "نشط" : "غير نشط"}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">إجمالي الأصناف</p>
              <p className="font-medium text-2xl">
                {pattern.items?.length || 0}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Pattern Items Summary */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>أصناف القالب ({pattern.items?.length || 0})</CardTitle>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/dashboard/bom-patterns/${id}/edit`}>
                <Edit className="h-4 w-4 me-2" />
                تعديل الأصناف
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!pattern.items || pattern.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              لا توجد أصناف في هذا القالب
            </p>
          ) : (
            <div className="space-y-3">
              {pattern.items.map((item, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-border/60 bg-muted/20 p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline">#{index + 1}</Badge>
                        {item.label && (
                          <span className="font-semibold text-base">
                            {item.label}
                          </span>
                        )}
                      </div>
                      <div className="grid gap-2.5 text-sm">
                        <div className="flex gap-2 items-start">
                          <span className="text-muted-foreground min-w-36 font-medium">
                            الدور:
                          </span>
                          <span className="font-mono font-medium bg-muted px-2 py-0.5 rounded">
                            {item.productRole}
                          </span>
                        </div>
                        <div className="flex gap-2 items-start">
                          <span className="text-muted-foreground min-w-36 font-medium">
                            معادلة الكمية:
                          </span>
                          <code className="text-xs bg-gradient-to-r from-blue-500/10 to-purple-500/10 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-md border border-blue-200/50 dark:border-blue-500/30 font-mono font-semibold">
                            {item.quantityFormula || "1"}
                          </code>
                        </div>
                        <div className="flex gap-2 items-start">
                          <span className="text-muted-foreground min-w-36 font-medium">
                            الوحدة:
                          </span>
                          <Badge variant="secondary" className="font-semibold">
                            {arabicLabel(item.unit)}
                          </Badge>
                        </div>
                        {item.itemSelectionRules &&
                          item.itemSelectionRules.length > 0 && (
                            <div className="flex gap-2 items-start">
                              <span className="text-muted-foreground min-w-36 font-medium">
                                قواعد الاختيار:
                              </span>
                              <span className="text-primary font-semibold">
                                {item.itemSelectionRules.length} قاعدة
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Show simplified rule summary */}
                  {item.itemSelectionRules &&
                    item.itemSelectionRules.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-border/60">
                        <p className="text-xs font-semibold text-muted-foreground mb-3">
                          📋 ملخص القواعد:
                        </p>
                        <div className="space-y-2">
                          {item.itemSelectionRules.map(
                            (
                              rule: {
                                when?: Record<string, unknown>;
                                default?: boolean;
                                useItemId?: string;
                              },
                              rIdx: number
                            ) => {
                              const selectedItem = items.find(
                                (it) => it.id === rule.useItemId
                              );
                              return (
                                <div
                                  key={rIdx}
                                  className="text-xs bg-background rounded-lg p-3 border border-border/50 hover:border-primary/40 transition"
                                >
                                  <div className="flex items-start gap-3 mb-2">
                                    <div className="flex items-center gap-2 flex-1">
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] font-semibold"
                                      >
                                        قاعدة {rIdx + 1}
                                      </Badge>
                                      {rule.default && (
                                        <Badge
                                          variant="default"
                                          className="text-[10px]"
                                        >
                                          <Check aria-hidden strokeWidth={1.75} />
                                          افتراضي
                                        </Badge>
                                      )}
                                    </div>
                                    {selectedItem && (
                                      <div className="flex items-center gap-2 bg-muted/50 px-2 py-1 rounded">
                                        {(selectedItem as any).images?.[0] && (
                                          <NextImage
                                            src={
                                              (selectedItem as any).images[0]
                                            }
                                            alt={selectedItem.name}
                                            width={24}
                                            height={24}
                                            className="rounded object-cover"
                                          />
                                        )}
                                        <span className="text-[11px] font-medium">
                                          {selectedItem.name}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  {rule.when &&
                                  Object.keys(rule.when).length > 0 ? (
                                    <div className="mt-2 space-y-1">
                                      <p className="text-[11px] text-muted-foreground mb-1.5">
                                        الشروط:
                                      </p>
                                      {Object.entries(rule.when).map(
                                        ([k, v], idx) => (
                                          <div
                                            key={idx}
                                            className="flex items-center gap-2 font-mono text-[11px] bg-muted/50 px-2 py-1 rounded"
                                          >
                                            <span className="text-primary font-semibold">
                                              {arabicLabel(k)}
                                            </span>
                                            <span className="text-muted-foreground">
                                              =
                                            </span>
                                            <span className="font-semibold">
                                              {arabicLabel(String(v))}
                                            </span>
                                          </div>
                                        )
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-muted-foreground italic">
                                      بدون شروط (يطابق أي مواصفات)
                                    </p>
                                  )}
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
