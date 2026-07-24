"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { CabinDesignSummary, type CabinSummaryData } from "@/components/cabin/CabinDesignSummary";
import type { CabinQuote } from "@/lib/cabin/types";

export default function ReviewCabinPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const user = useAuthStore((s) => s.user);
  const selectedManufacturerId = useCabinDesignStore((s) => s.selectedManufacturerId);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const buildInput = useCabinDesignStore((s) => s.buildInput);
  const validate = useCabinDesignStore((s) => s.validate);
  const reset = useCabinDesignStore((s) => s.reset);

  const [quote, setQuote] = useState<CabinQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchQuote = () => {
    if (!selectedManufacturerId) return;
    setQuote(null);
    setQuoteError(null);
    apiClient
      .quoteCabin(selectedManufacturerId, buildInput())
      .then(setQuote)
      .catch((e) =>
        setQuoteError(e?.response?.data?.message || L("تعذّر حساب السعر", "Could not price the design")),
      );
  };

  useEffect(() => {
    if (!selectedManufacturerId) {
      router.replace("/design-cabin/manufacturer");
      return;
    }
    if (!validate().ok) {
      router.replace("/design-cabin/configure");
      return;
    }
    fetchQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summary: CabinSummaryData | null = quote
    ? {
        dimensions,
        doors,
        currency: quote.currency,
        selections: {
          wall: quote.selections.wall,
          ceiling: quote.selections.ceiling,
          floor: quote.selections.floor,
          doorStyle: quote.selections.doorStyle,
        },
      }
    : null;

  const handleSubmit = async () => {
    if (!user) {
      router.push("/login?redirect=/design-cabin/review");
      return;
    }
    if (!selectedManufacturerId) return;
    setSubmitting(true);
    try {
      const design = await apiClient.createCabinDesign({
        ...buildInput(),
        manufacturerId: selectedManufacturerId,
      });
      const order = await apiClient.submitCabinDesign(design.id, { notes: notes || undefined });
      reset();
      toast.success(L("تم إرسال طلب الكابينة بنجاح", "Cabin order submitted successfully"));
      router.push(`/cabin-orders/${order.id}`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || L("فشل إرسال الطلب", "Failed to submit order"));
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {L("الخطوة 3 من 3", "Step 3 of 3")}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{L("مراجعة وإرسال", "Review & submit")}</h1>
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
          <CardContent className="flex items-center justify-between p-5">
            <span className="text-sm text-destructive">{quoteError}</span>
            <Button variant="outline" size="sm" onClick={fetchQuote}>
              {L("إعادة المحاولة", "Retry")}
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
                  placeholder={L("أي تفاصيل إضافية للمُصنّع…", "Any extra details for the manufacturer…")}
                />
              </label>
            </CardContent>
          </Card>

          <Card className="border-primary/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">{L("السعر النهائي", "Final price")}</span>
                <span className="text-2xl font-bold text-foreground" dir="ltr">
                  {quote.total.toLocaleString()} {quote.currency}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                {L("سعر التصنيع", "Manufacturing")}: {quote.manufacturerPrice.toLocaleString()} {quote.currency}
              </p>
              <Button className="mt-4 w-full" size="lg" variant="electric" disabled={submitting} onClick={handleSubmit}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {L("جارٍ الإرسال…", "Submitting…")}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" />
                    {user ? L("تأكيد وإرسال الطلب", "Confirm & submit order") : L("سجّل الدخول للإرسال", "Log in to submit")}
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
