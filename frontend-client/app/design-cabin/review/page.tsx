"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ArrowLeft, Loader2, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { CabinDesignSummary, type CabinSummaryData } from "@/components/cabin/CabinDesignSummary";
import { formatCurrency } from "@/lib/utils";

export default function ReviewCabinPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const user = useAuthStore((s) => s.user);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const quote = useCabinDesignStore((s) => s.quote);
  const quoteError = useCabinDesignStore((s) => s.quoteError);
  const refreshQuote = useCabinDesignStore((s) => s.refreshQuote);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);
  const buildInput = useCabinDesignStore((s) => s.buildInput);
  const cop = useCabinDesignStore((s) => s.cop);
  const validate = useCabinDesignStore((s) => s.validate);
  const reset = useCabinDesignStore((s) => s.reset);

  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!catalog) {
      void loadCatalog();
      return;
    }
    if (!validate().ok) {
      router.replace("/design-cabin/configure");
      return;
    }
    // Re-price on arrival: a price-book change between designing and reviewing
    // must show here, not surprise the customer after they commit.
    void refreshQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  /** The design as chosen, in catalog order, with each line's charge attached. */
  const summary: CabinSummaryData | null = useMemo(() => {
    if (!quote) return null;
    return {
      dimensions,
      doors,
      cop,
      currency: quote.currency,
      rows: quote.lines.map((line) => ({
        groupCode: line.groupCode,
        groupName: line.groupName,
        groupNameAr: line.groupNameAr,
        optionName: line.optionName,
        optionNameAr: line.optionNameAr,
        amount: line.amount,
      })),
    };
  }, [quote, dimensions, doors, cop]);

  const handleSubmit = async () => {
    if (!user) {
      router.push("/login?redirect=/design-cabin/review");
      return;
    }
    setSubmitting(true);
    try {
      const design = await apiClient.createCabinDesign(buildInput());
      const order = await apiClient.submitCabinDesign(design.id, { notes: notes || undefined });
      reset();
      toast.success(L("طلبك اتسجّل", "Your order is placed"));
      router.push(`/cabin-orders/${order.id}`);
    } catch (e: any) {
      toast.error(
        e?.response?.data?.message || L("مانفعش نسجّل الطلب", "We could not place your order"),
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {L("الخطوة 3 من 3", "Step 3 of 3")}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {L("مراجعة وتأكيد", "Review & confirm")}
          </h1>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/design-cabin/configure">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("تعديل التصميم", "Edit design")}
          </Link>
        </Button>
      </div>

      {quoteError && (
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <span className="text-sm text-destructive">{quoteError}</span>
            <Button asChild variant="outline" size="sm">
              <Link href="/design-cabin/configure">{L("عدّل اختياراتك", "Change your choices")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!quote && !quoteError && <Skeleton className="h-72 w-full rounded-xl" />}

      {summary && quote && (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-5">
              <CabinDesignSummary data={summary} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-foreground">
                  {L("ملاحظات (اختياري)", "Notes (optional)")}
                </span>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder={L(
                    "أي تفاصيل إضافية تخص التصنيع…",
                    "Anything else we should know about the build…",
                  )}
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-primary/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  {L("سعرك", "Your price")}
                </span>
                <span className="text-2xl font-bold tabular-nums text-foreground">
                  {formatCurrency(quote.total, locale, quote.currency)}
                </span>
              </div>

              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" />
                {L(
                  `التسليم خلال ${quote.estimatedLeadTimeDays} يوم تقريبًا`,
                  `Ready in about ${quote.estimatedLeadTimeDays} days`,
                )}
              </p>

              <p className="mt-3 rounded-md bg-surface p-3 text-xs text-muted-foreground">
                {L(
                  "السعر ده مثبّت. إحنا اللي بنختار المصنع اللي هينفّذ، ولو اعتذر بنحوّلها لغيره — من غير ما يتغير سعرك أو معادك.",
                  "This price is locked. We choose the factory that builds it, and if one cannot take it we move it to another — your price and your date do not change.",
                )}
              </p>

              <Button
                className="mt-4 w-full"
                size="lg"
                variant="electric"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {L("بنسجّل…", "Placing…")}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" />
                    {user
                      ? L("أكّد الطلب", "Place the order")
                      : L("سجّل الدخول عشان تأكّد", "Log in to place the order")}
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
