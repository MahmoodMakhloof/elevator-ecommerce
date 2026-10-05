"use client";

import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle, Loader2, XCircle } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText, arabicLabel, arabicName } from "@/lib/i18n";
import { formatNumber, formatSignedPercent } from "@/lib/format/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
} from "@/components/admin";

interface PriceHistoryEntry {
  id: string;
  source: string;
  oldPrice: number | null;
  newPrice: number;
  deviationPct: number | null;
  verdict: string;
  createdAt: string;
}

interface PendingListing {
  id: string;
  supplierPrice: number;
  stock: number;
  status: string;
  updatedAt: string;
  item?: {
    id: string;
    name: string;
    nameAr?: string | null;
    category?: { name: string };
  };
  supplier?: { id: string; companyName?: string | null };
  priceHistory?: PriceHistoryEntry[];
}

export default function PendingPriceReviewPage() {
  const [actingId, setActingId] = useState<string | null>(null);
  const { data, error, loading, refreshing, reload, setData } = useAsync(
    async () => ((await apiClient.getPendingReviewListings()) as PendingListing[] | null) ?? [],
    [],
  );

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const listings = data ?? [];

  const review = async (id: string, action: "APPROVE" | "REJECT") => {
    setActingId(id);
    try {
      await apiClient.reviewListing(id, action);
      toast.success(action === "APPROVE" ? "تم قبول العرض وتفعيله" : "تم رفض العرض");
      setData((prev) => (prev ?? []).filter((l) => l.id !== id));
    } catch (e) {
      toast.error(`تعذّر تنفيذ الإجراء: ${apiErrorText(e)}`);
    } finally {
      setActingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="مراجعة الأسعار"
        description="عروض أوقفها النظام لأن أسعارها بعيدة عن سعر السوق. اقبل العرض لتفعيله أو ارفضه لإلغاء تفعيله."
        meta={
          listings.length > 0 ? (
            <Badge variant="warning">{formatNumber(listings.length)} عرض</Badge>
          ) : null
        }
      />

      {loading && !data ? (
        <LoadingState variant="list" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : listings.length === 0 ? (
        <EmptyState
          icon={<CheckCircle />}
          title="لا توجد مراجعات معلقة"
          description="لا توجد عروض تنتظر مراجعة السعر حاليًا."
        />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ul className="flex flex-col gap-3">
            {listings.map((listing) => {
              const latest = listing.priceHistory?.[0];
              const busy = actingId === listing.id;
              return (
                <li
                  key={listing.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5"
                >
                  <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">
                        {listing.item?.name ?? "الصنف"}
                      </h2>
                      <Badge variant="warning">
                        <AlertTriangle aria-hidden="true" />
                        <bdi dir="ltr">{formatSignedPercent(latest?.deviationPct)}</bdi> مقارنة بالسوق
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {listing.supplier?.companyName ?? "المورد"}
                      {listing.item?.category ? ` · ${arabicName(listing.item.category)}` : ""}
                    </p>

                    <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                      <div>
                        <dt className="text-muted-foreground">السعر المرسل</dt>
                        <dd className="font-semibold">
                          <Money amount={listing.supplierPrice} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">السعر السابق</dt>
                        <dd className="font-semibold">
                          {latest?.oldPrice != null ? <Money amount={latest.oldPrice} /> : "— (جديد)"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">الانحراف</dt>
                        <dd className="font-semibold text-warning-text">
                          <bdi dir="ltr">{formatSignedPercent(latest?.deviationPct)}</bdi>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">المصدر</dt>
                        <dd className="font-semibold">{arabicLabel(latest?.source ?? "MANUAL")}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="success"
                      size="sm"
                      onClick={() => void review(listing.id, "APPROVE")}
                      disabled={busy || refreshing}
                    >
                      {busy ? (
                        <Loader2 className="animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle aria-hidden="true" />
                      )}
                      قبول
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => void review(listing.id, "REJECT")}
                      disabled={busy || refreshing}
                    >
                      <XCircle aria-hidden="true" />
                      رفض
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
