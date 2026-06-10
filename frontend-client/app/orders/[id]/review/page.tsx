"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Star, ChevronRight, Store, PackageX } from "lucide-react";
import { toast } from "react-hot-toast";

export default function ReviewOrderPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  const orderId = params.id as string;

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState("");
  const [selectedTrader, setSelectedTrader] = useState<any>(null);

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const loadOrder = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getOrder(orderId);

      if (data.status !== "DELIVERED") {
        toast.error(
          locale === "ar"
            ? "يمكنك فقط تقييم الطلبات المكتملة"
            : "You can only review completed orders"
        );
        router.push(`/orders/${orderId}`);
        return;
      }

      setOrder(data);

      // Set first trader as default
      if (data.subOrders && data.subOrders.length > 0) {
        setSelectedTrader(data.subOrders[0].trader);
      }
    } catch (error: any) {
      console.error("Error loading order:", error);
      toast.error(
        error.response?.data?.message ||
          (locale === "ar" ? "فشل تحميل الطلب" : "Failed to load order")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (rating === 0) {
      toast.error(locale === "ar" ? "الرجاء اختيار التقييم" : "Please select a rating");
      return;
    }

    if (!selectedTrader) {
      toast.error(locale === "ar" ? "الرجاء اختيار التاجر" : "Please select a supplier");
      return;
    }

    try {
      setSubmitting(true);
      await apiClient.createReview({
        orderId,
        traderId: selectedTrader.id,
        rating,
        comment: comment.trim() || undefined,
      });

      toast.success(locale === "ar" ? "تم إرسال التقييم بنجاح" : "Review submitted successfully");
      router.push(`/orders/${orderId}`);
    } catch (error: any) {
      console.error("Error submitting review:", error);
      toast.error(
        error.response?.data?.message ||
          (locale === "ar" ? "فشل إرسال التقييم" : "Failed to submit review")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const ratingLabels: Record<number, string> = {
    1: locale === "ar" ? "سيء جداً" : "Very poor",
    2: locale === "ar" ? "سيء" : "Poor",
    3: locale === "ar" ? "مقبول" : "Fair",
    4: locale === "ar" ? "جيد" : "Good",
    5: locale === "ar" ? "ممتاز" : "Excellent",
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="space-y-6">
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-52" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-80 rounded-md" />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:px-8">
        <EmptyState
          icon={<PackageX />}
          title={locale === "ar" ? "الطلب غير موجود" : "Order not found"}
          description={
            locale === "ar"
              ? "تعذّر العثور على هذا الطلب أو أنه لم يعد متاحاً."
              : "We couldn't find this order or it is no longer available."
          }
          action={
            <Button variant="outline" asChild>
              <Link href="/orders">
                {locale === "ar" ? "العودة للطلبات" : "Back to orders"}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const orderRef = order.orderNumber || `#${String(order.id).slice(-6).toUpperCase()}`;

  return (
    <div className="container mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <PageHeader
        breadcrumb={
          <Link
            href={`/orders/${orderId}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight className="size-4 ltr:rotate-180" />
            {locale === "ar" ? "العودة للطلب" : "Back to order"}
          </Link>
        }
        title={locale === "ar" ? "تقييم الطلب" : "Rate your order"}
        description={
          <>
            {t.orders.orderNumber}:{" "}
            <span className="font-medium text-foreground">{orderRef}</span>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{locale === "ar" ? "تقييمك يهمنا" : "Your feedback matters"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Trader selection */}
            {order.subOrders && order.subOrders.length > 1 && (
              <div className="space-y-2">
                <Label>
                  {locale === "ar" ? "اختر التاجر للتقييم" : "Select supplier to review"}
                </Label>
                <Select
                  value={selectedTrader?.id || ""}
                  onValueChange={(value) => {
                    const trader = order.subOrders.find(
                      (so: any) => so.trader.id === value
                    )?.trader;
                    setSelectedTrader(trader);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {order.subOrders.map((subOrder: any) => (
                      <SelectItem key={subOrder.trader.id} value={subOrder.trader.id}>
                        {subOrder.trader.user.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Selected trader card */}
            {selectedTrader && (
              <div className="flex items-center gap-3 rounded-md border border-border bg-surface p-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Store className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {selectedTrader.user.name}
                  </p>
                  {selectedTrader.companyName && (
                    <p className="truncate text-sm text-muted-foreground">
                      {selectedTrader.companyName}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Rating */}
            <div className="space-y-3 rounded-md border border-border bg-surface/40 p-5 text-center">
              <Label className="block">
                {locale === "ar" ? "كيف تقيّم تجربتك؟" : "How would you rate your experience?"}
              </Label>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoveredRating(star)}
                    onMouseLeave={() => setHoveredRating(0)}
                    className="rounded-md p-0.5 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    aria-label={`${star} ${locale === "ar" ? "نجوم" : "stars"}`}
                  >
                    <Star
                      className={cn(
                        "size-10 transition-colors",
                        star <= (hoveredRating || rating)
                          ? "fill-warning text-warning"
                          : "text-border-strong"
                      )}
                    />
                  </button>
                ))}
              </div>
              <p
                className={cn(
                  "text-sm font-medium transition-colors",
                  hoveredRating || rating ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {ratingLabels[hoveredRating || rating] ||
                  (locale === "ar" ? "اختر تقييماً" : "Tap a star to rate")}
              </p>
            </div>

            {/* Comment */}
            <div className="space-y-2">
              <Label htmlFor="comment">
                {locale === "ar" ? "التعليق (اختياري)" : "Comment (optional)"}
              </Label>
              <Textarea
                id="comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  locale === "ar"
                    ? "شارك تجربتك مع هذا التاجر..."
                    : "Share your experience with this supplier..."
                }
                rows={4}
              />
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                type="submit"
                variant="electric"
                disabled={submitting || rating === 0}
                className="flex-1"
              >
                {submitting
                  ? locale === "ar"
                    ? "جاري الإرسال..."
                    : "Submitting..."
                  : locale === "ar"
                    ? "إرسال التقييم"
                    : "Submit review"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push(`/orders/${orderId}`)}
                disabled={submitting}
              >
                {t.common.cancel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
