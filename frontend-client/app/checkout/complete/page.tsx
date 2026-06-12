"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useLoyalty } from "@/components/loyalty/LoyaltyCard";
import {
  CheckCircle2,
  XCircle,
  Package,
  ArrowRight,
  RotateCcw,
  Headphones,
  Hash,
  UserCheck,
  Truck,
  ClipboardList,
  TrendingUp,
} from "lucide-react";

function CheckoutCompleteContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { profile: loyalty } = useLoyalty();
  const [result, setResult] = useState<{
    success: boolean;
    paymentId?: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    // Read payment status directly from URL parameters
    const success = params.get("success") === "true";
    const paymentId = params.get("payment");
    const message = params.get("message");

    setResult({
      success,
      paymentId: paymentId || undefined,
      message: message || undefined,
    });
  }, [params]);

  const goToOrders = () => router.push("/orders");

  // Loading state while reading params
  if (!result) {
    return (
      <div className="container px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-lg">
          <Skeleton className="mx-auto h-20 w-20 rounded-full" />
          <Skeleton className="mx-auto mt-6 h-9 w-64" />
          <Skeleton className="mx-auto mt-3 h-4 w-80" />
          <Skeleton className="mt-8 h-48 w-full rounded-md" />
        </div>
      </div>
    );
  }

  const nextSteps = [
    {
      icon: UserCheck,
      text:
        locale === "ar"
          ? "نقوم بتعيين الطلب لأفضل مورد معتمد."
          : "We assign your order to the best certified supplier.",
    },
    {
      icon: Truck,
      text:
        locale === "ar"
          ? "ستصلك مصاريف الشحن والتأكيد النهائي."
          : "You'll receive shipping costs and final confirmation.",
    },
    {
      icon: ClipboardList,
      text:
        locale === "ar"
          ? "تابع حالة الطلب من صفحة الطلبات."
          : "Track your order status from the orders page.",
    },
  ];

  return (
    <div className="container px-4 py-16 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="mx-auto max-w-lg"
      >
        {result.success ? (
          <>
            {/* Premium ink confirmation panel */}
            <div className="overflow-hidden rounded-lg bg-ink text-ink-foreground shadow-lg">
              <div className="relative flex flex-col items-center px-6 py-10 text-center">
                {/* soft radial accent */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,hsl(var(--electric)/0.18),transparent_60%)]" />
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
                  className="relative flex h-20 w-20 items-center justify-center rounded-full bg-success-soft ring-8 ring-success/10"
                >
                  <CheckCircle2 className="h-10 w-10 text-success" />
                </motion.div>
                <Badge variant="success" className="relative mt-5">
                  {locale === "ar" ? "تم التأكيد" : "Confirmed"}
                </Badge>
                <h1 className="relative mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
                  {locale === "ar" ? "تم الدفع بنجاح" : "Payment successful"}
                </h1>
                <p className="relative mt-2 max-w-sm leading-relaxed text-ink-foreground/75">
                  {locale === "ar"
                    ? "شكرًا لتعاملك معنا. تم تأكيد دفعتك ونعمل الآن على تجهيز طلبك."
                    : "Thank you. Your payment is confirmed and we're preparing your order."}
                </p>

                {result.paymentId && (
                  <div className="relative mt-6 inline-flex items-center gap-2 rounded-full border border-ink-foreground/15 bg-ink-foreground/5 px-4 py-2 text-sm">
                    <Hash className="h-3.5 w-3.5 text-ink-foreground/60" />
                    <span className="text-ink-foreground/70">
                      {locale === "ar" ? "رقم العملية" : "Payment ID"}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {result.paymentId}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Next steps */}
            <Card className="mt-6 text-start">
              <CardContent className="p-6 pt-6">
                <h2 className="text-sm font-semibold tracking-tight">
                  {locale === "ar" ? "الخطوات التالية" : "What happens next"}
                </h2>
                <ol className="mt-5 space-y-5">
                  {nextSteps.map((s, i) => {
                    const Icon = s.icon;
                    return (
                      <li key={i} className="relative flex items-start gap-4">
                        {i < nextSteps.length - 1 && (
                          <span className="absolute start-[21px] top-11 h-[calc(100%-1rem)] w-px bg-border" />
                        )}
                        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-4">
                          <Icon />
                          <span className="absolute -end-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground tabular-nums">
                            {i + 1}
                          </span>
                        </span>
                        <span className="pt-2.5 text-sm leading-relaxed text-muted-foreground">
                          {s.text}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>

            {/* Loyalty motivator — this order counts toward the next tier */}
            {loyalty?.enabled && (
              <div className="mt-6 flex items-center justify-center gap-2.5 rounded-lg bg-success-soft px-4 py-3 text-sm font-semibold text-success">
                <TrendingUp className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
                {t.loyalty.completeMotivator}
              </div>
            )}

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button
                size="lg"
                variant="electric"
                onClick={goToOrders}
                className="group"
              >
                <Package className="h-4 w-4" />
                {locale === "ar" ? "عرض طلباتي" : "View my orders"}
              </Button>
              <Button size="lg" variant="outline" asChild className="group">
                <Link href="/items">
                  {t.cart.continueShopping}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <>
            {/* Failure panel */}
            <div className="overflow-hidden rounded-lg border border-border bg-card text-center shadow-sm">
              <div className="flex flex-col items-center px-6 py-10">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive-soft ring-8 ring-destructive/5">
                  <XCircle className="h-10 w-10 text-destructive" />
                </div>
                <Badge variant="destructive" className="mt-5">
                  {locale === "ar" ? "غير مكتمل" : "Not completed"}
                </Badge>
                <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
                  {locale === "ar"
                    ? "تعذّر تأكيد الدفع"
                    : "Payment not confirmed"}
                </h1>
                <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">
                  {result.message ||
                    (locale === "ar"
                      ? "لم نتمكن من تأكيد دفعتك. لم يتم خصم أي مبلغ — يمكنك المحاولة مرة أخرى."
                      : "We couldn't confirm your payment. Nothing was charged — you can try again.")}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button size="lg" variant="electric" asChild>
                <Link href="/checkout">
                  <RotateCcw className="h-4 w-4" />
                  {locale === "ar" ? "إعادة المحاولة" : "Try again"}
                </Link>
              </Button>
              <Button size="lg" variant="outline" onClick={goToOrders}>
                <Package className="h-4 w-4" />
                {locale === "ar" ? "الذهاب لطلباتي" : "Go to my orders"}
              </Button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <Headphones className="h-4 w-4" />
              <span>{locale === "ar" ? "تحتاج مساعدة؟" : "Need help?"}</span>
              <Link
                href="/support"
                className="font-semibold text-primary hover:underline"
              >
                {t.nav.support}
              </Link>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}

export default function CheckoutCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="container px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-lg">
            <Skeleton className="mx-auto h-20 w-20 rounded-full" />
            <Skeleton className="mx-auto mt-6 h-9 w-64" />
            <Skeleton className="mt-8 h-48 w-full rounded-md" />
          </div>
        </div>
      }
    >
      <CheckoutCompleteContent />
    </Suspense>
  );
}
