"use client";

import { useState, useEffect, useRef } from "react";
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
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Star, ArrowRight, PackageX } from "lucide-react";
import { toast } from "react-hot-toast";

export default function ReviewOrderPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale, dir } = useI18n();
  const orderId = params.id as string;

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const loadOrder = async () => {
    try {
      setLoading(true);
      setLoadFailed(false);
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
    } catch (error: any) {
      console.error("Error loading order:", error);
      setLoadFailed(true);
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

    try {
      setSubmitting(true);
      // One Montra review per order — never per trader. The customer
      // never names or picks a supplier (POST /reviews rejects a
      // traderId outright: the global ValidationPipe has
      // forbidNonWhitelisted).
      await apiClient.createReview({
        orderId,
        rating,
        comment: comment.trim() || undefined,
      });

      toast.success(locale === "ar" ? "تم إرسال التقييم بنجاح" : "Review submitted successfully");
      router.push(`/orders/${orderId}`);
    } catch (error: any) {
      console.error("Error submitting review:", error);
      toast.error(
        // A second submit on the same order gets a 400 with an Arabic
        // message ("لقد قيّمت هذا الطلب بالفعل") straight from the
        // backend — surface it as-is rather than the generic fallback.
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

  // Accessible names for the star radios: "٣ نجوم — مقبول" / "3 stars — Fair".
  const starName = (star: number) => {
    const count =
      locale === "ar"
        ? ["١ نجمة", "نجمتين", "٣ نجوم", "٤ نجوم", "٥ نجوم"][star - 1]
        : `${star} ${star === 1 ? "star" : "stars"}`;
    return `${count} — ${ratingLabels[star]}`;
  };

  // Radio-group keyboard model: arrows move the selection (and focus),
  // following the reading direction; Home/End jump to 1/5 stars.
  const handleStarKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, star: number) => {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backward = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    let next: number | null = null;
    if (e.key === forward || e.key === "ArrowUp") next = Math.min(5, star + 1);
    else if (e.key === backward || e.key === "ArrowDown") next = Math.max(1, star - 1);
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = 5;
    if (next === null) return;
    e.preventDefault();
    setRating(next);
    starRefs.current[next - 1]?.focus();
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-52 max-w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-80 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  if (!order && loadFailed) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-2xl">
          <ErrorState
            title={locale === "ar" ? "تعذّر تحميل الطلب" : "We couldn't load this order"}
            description={
              locale === "ar"
                ? "حصلت مشكلة وإحنا بنجيب الطلب. حاول تاني."
                : "Something went wrong while loading the order. Please try again."
            }
            onRetry={loadOrder}
          />
        </div>
      </PageContainer>
    );
  }

  if (!order) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-2xl">
          <EmptyState
            icon={<PackageX />}
            title={locale === "ar" ? "الطلب غير موجود" : "Order not found"}
            description={
              locale === "ar"
                ? "تعذّر العثور على هذا الطلب أو أنه لم يعد متاحاً."
                : "We couldn't find this order or it is no longer available."
            }
            action={
              <Button variant="outline" size="lg" asChild>
                <Link href="/orders">
                  {locale === "ar" ? "العودة للطلبات" : "Back to orders"}
                </Link>
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  const orderRef = order.orderNumber || `#${String(order.id).slice(-6).toUpperCase()}`;

  return (
    <PageContainer>
      <div className="mx-auto max-w-2xl">
        <PageHeader
          size="detail"
          breadcrumb={
            <Link
              href={`/orders/${orderId}`}
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {locale === "ar" ? "العودة للطلب" : "Back to order"}
            </Link>
          }
          title={t.reviews.montraTitle}
          description={
            <>
              {t.orders.orderNumber}:{" "}
              <span dir="ltr" className="font-medium text-foreground">{orderRef}</span>
            </>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-h3">{locale === "ar" ? "تقييمك يهمنا" : "Your feedback matters"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Rating */}
              <div className="space-y-3 rounded-md border border-border bg-surface/40 p-4 text-center sm:p-5">
                <Label id="rating-label" className="block">
                  {locale === "ar" ? "كيف تقيّم تجربتك؟" : "How would you rate your experience?"}
                </Label>
                <div
                  role="radiogroup"
                  aria-labelledby="rating-label"
                  aria-required="true"
                  className="flex items-center justify-center gap-1 sm:gap-2"
                  onMouseLeave={() => setHoveredRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const checked = rating === star;
                    // Roving tabindex: the chosen star (or the first one) is the tab stop.
                    const tabStop = rating === 0 ? star === 1 : checked;
                    return (
                      <Button
                        key={star}
                        ref={(el) => {
                          starRefs.current[star - 1] = el;
                        }}
                        type="button"
                        variant="ghost"
                        role="radio"
                        aria-checked={checked}
                        aria-label={starName(star)}
                        tabIndex={tabStop ? 0 : -1}
                        onClick={() => setRating(star)}
                        onKeyDown={(e) => handleStarKeyDown(e, star)}
                        onMouseEnter={() => setHoveredRating(star)}
                        className="size-12 rounded-md p-1 hover:bg-transparent [&_svg]:size-10"
                      >
                        <Star
                          aria-hidden
                          className={cn(
                            "transition-colors",
                            star <= (hoveredRating || rating)
                              ? "fill-warning text-warning"
                              : "text-border-strong"
                          )}
                        />
                      </Button>
                    );
                  })}
                </div>
                {/* Announce only the chosen rating, never hover previews. */}
                <span className="sr-only" aria-live="polite">
                  {rating ? starName(rating) : ""}
                </span>
                <p
                  className={cn(
                    "text-small font-medium transition-colors",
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
                      ? "شارك تجربتك مع Montra..."
                      : "Share your experience with Montra..."
                  }
                  rows={4}
                />
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  type="submit"
                  variant="electric"
                  size="lg"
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
                  size="lg"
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
    </PageContainer>
  );
}
