"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import type { AdminOrderReview } from "@/lib/trust";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { MarketReviewsPanel } from "@/components/market/market-reviews";
import {
  FilterTabs,
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Pagination,
  ResponsiveTable,
} from "@/components/admin";

const LIMIT = 20;

function Stars({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${formatNumber(rating)} من ${formatNumber(5)}`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={i <= rating ? "size-4 fill-warning text-warning" : "size-4 text-muted-foreground/40"}
        />
      ))}
    </span>
  );
}

/**
 * Order reviews moderation. Hiding a review removes its comment and rating
 * from the public "تقييمات عملاء مونترا" block and the site rating.
 */
function OrderReviewsPanel() {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  const { data, error, loading, refreshing, reload, setData } = useAsync(
    () => apiClient.getAdminReviews({ page, limit: LIMIT }),
    [page],
  );
  const items = data?.items ?? [];

  // A failed page change keeps the previous rows on screen; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);


  const toggle = async (r: AdminOrderReview) => {
    setBusy(r.orderId);
    try {
      await apiClient.setReviewVisibility(r.orderId, !r.isPublic);
      setData((prev) =>
        prev
          ? { ...prev, items: prev.items.map((x) => (x.orderId === r.orderId ? { ...x, isPublic: !r.isPublic } : x)) }
          : prev,
      );
      toast.success(r.isPublic ? "تم إخفاء التقييم من الموقع" : "التقييم ظاهر على الموقع");
    } catch (e) {
      toast.error(`تعذّر تحديث التقييم: ${apiErrorText(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const orderLink = (r: AdminOrderReview) =>
    r.orderNumber ? (
      <Link
        href={`/dashboard/orders/${r.orderId}`}
        className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <bdi dir="ltr">{r.orderNumber}</bdi>
      </Link>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  const comment = (r: AdminOrderReview) => (
    <p className="whitespace-pre-line break-words text-sm leading-7" dir="auto">
      {r.comment || <span className="text-muted-foreground">بدون تعليق</span>}
    </p>
  );

  const visibility = (r: AdminOrderReview) => (
    <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm">
      <span>ظاهر على الموقع</span>
      <Switch
        checked={r.isPublic}
        disabled={busy === r.orderId || refreshing}
        onCheckedChange={() => void toggle(r)}
        aria-label={`إظهار تقييم ${r.customerName || "العميل"} على الموقع`}
      />
    </label>
  );

  const customer = (r: AdminOrderReview) => (
    <span className="flex items-center gap-2">
      <span className="font-medium text-foreground">{r.customerName || "عميل"}</span>
      {!r.isPublic ? <Badge variant="neutral">مخفي</Badge> : null}
    </span>
  );

  return (
    <div>
      <PageHeader
        title="تقييمات العملاء"
        description="تقييم واحد لكل طلب. تظهر التقييمات المعروضة في الصفحة الرئيسية وصفحات الأصناف (بعد ثلاثة تقييمات على الأقل) باسم العميل الأول والحرف الأول من اسم العائلة فقط. أخفِ أي تعليق مسيء أو يتضمن بيانات شخصية"
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
            <ResponsiveTable
              data={items}
              getRowKey={(r) => r.orderId}
              empty={
                <EmptyState
                  icon={<Star />}
                  title="لا توجد تقييمات بعد"
                  description="تظهر هنا تقييمات العملاء بعد استلام طلباتهم."
                />
              }
              renderMobileCard={(r) => (
                <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {customer(r)}
                    <Stars rating={r.rating} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    {orderLink(r)}
                    <DateText value={r.createdAt} />
                  </div>
                  {comment(r)}
                  <div className="flex justify-end border-t border-border pt-3">{visibility(r)}</div>
                </div>
              )}
              columns={[
                { key: "rating", header: "التقييم", cell: (r) => <Stars rating={r.rating} /> },
                { key: "customer", header: "العميل", cell: customer },
                { key: "order", header: "الطلب", cell: orderLink },
                {
                  key: "date",
                  header: "التاريخ",
                  cell: (r) => <DateText value={r.createdAt} className="text-muted-foreground" />,
                },
                { key: "comment", header: "التعليق", cell: comment, className: "min-w-[16rem] max-w-[28rem]" },
                { key: "visibility", header: "الظهور", cell: visibility, className: "text-end" },
              ]}
            />
          </div>
          <Pagination
            className="mt-4"
            page={page}
            pageSize={LIMIT}
            total={data?.total ?? 0}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}

/** Store order reviews and open-market trader reviews, one tab each. */
export default function ReviewsPage() {
  const [tab, setTab] = useState<"ORDERS" | "MARKET">("ORDERS");
  return (
    <div className="space-y-4">
      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "ORDERS", label: "طلبات المتجر" },
          { value: "MARKET", label: "السوق المفتوح (تقييم التجار)" },
        ]}
      />
      {tab === "ORDERS" ? <OrderReviewsPanel /> : <MarketReviewsPanel />}
    </div>
  );
}
