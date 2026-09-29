"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Star } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import type { AdminOrderReview } from "@/lib/trust";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

const LIMIT = 20;

/**
 * Order reviews moderation. Hiding a review removes its comment and rating
 * from the public "تقييمات عملاء مونترا" block and the site rating.
 */
export default function ReviewsPage() {
  const [items, setItems] = useState<AdminOrderReview[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await apiClient.getAdminReviews({ page: p, limit: LIMIT });
      setItems(res.items);
      setTotal(res.total);
    } catch {
      toast.error("تعذر تحميل التقييمات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(page);
  }, [load, page]);

  const toggle = async (r: AdminOrderReview) => {
    setBusy(r.orderId);
    try {
      await apiClient.setReviewVisibility(r.orderId, !r.isPublic);
      setItems((prev) => prev.map((x) => (x.orderId === r.orderId ? { ...x, isPublic: !r.isPublic } : x)));
      toast.success(r.isPublic ? "تم إخفاء التقييم من الموقع" : "التقييم ظاهر على الموقع");
    } catch {
      toast.error("تعذر تحديث التقييم");
    } finally {
      setBusy(null);
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">تقييمات العملاء</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          تقييم واحد لكل طلب. التقييمات الظاهرة بتتعرض في الصفحة الرئيسية وصفحات المنتجات (بعد 3 تقييمات على الأقل)
          باسم العميل الأول وأول حرف من اسم العيلة بس. اخفي أي تعليق مسيء أو فيه بيانات شخصية.
        </p>
      </div>

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">لا توجد تقييمات بعد</CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.orderId}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="inline-flex items-center gap-0.5" aria-label={`${r.rating} من 5`}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star
                          key={i}
                          className={i <= r.rating ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4 text-muted-foreground/40"}
                        />
                      ))}
                    </span>
                    <span className="font-semibold">{r.customerName || "عميل"}</span>
                    {r.orderNumber && (
                      <Link href={`/dashboard/orders/${r.orderId}`} className="text-primary hover:underline" dir="ltr">
                        {r.orderNumber}
                      </Link>
                    )}
                    <span className="text-muted-foreground">
                      {new Date(r.createdAt).toLocaleDateString("ar-EG")}
                    </span>
                    {!r.isPublic && <Badge variant="secondary">مخفي</Badge>}
                  </div>
                  <p className="whitespace-pre-line break-words text-sm leading-7">
                    {r.comment || <span className="text-muted-foreground">بدون تعليق</span>}
                  </p>
                </div>
                <label className="flex shrink-0 items-center gap-2 text-sm">
                  <span>ظاهر على الموقع</span>
                  <Switch checked={r.isPublic} disabled={busy === r.orderId} onCheckedChange={() => toggle(r)} />
                </label>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            السابق
          </Button>
          <span className="text-sm text-muted-foreground">
            صفحة {page} من {pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            التالي
          </Button>
        </div>
      )}
    </div>
  );
}
