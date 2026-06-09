"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import {
  CheckCircle2,
  XCircle,
  Package,
  ArrowRight,
  RotateCcw,
  Headphones,
} from "lucide-react";

function CheckoutCompleteContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { t, locale } = useI18n();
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
          <Skeleton className="mx-auto mt-6 h-8 w-64" />
          <Skeleton className="mx-auto mt-3 h-4 w-80" />
          <Skeleton className="mt-8 h-40 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="container px-4 py-16 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="mx-auto max-w-lg text-center"
      >
        {result.success ? (
          <>
            {/* Success mark */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
              className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-success-soft"
            >
              <CheckCircle2 className="h-10 w-10 text-success" />
            </motion.div>

            <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
              {locale === "ar" ? "تم الدفع بنجاح" : "Payment successful"}
            </h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {locale === "ar"
                ? "شكرًا لتعاملك معنا. تم تأكيد دفعتك ونعمل الآن على تجهيز طلبك."
                : "Thank you. Your payment is confirmed and we're preparing your order."}
            </p>

            {result.paymentId && (
              <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm">
                <span className="text-muted-foreground">
                  {locale === "ar" ? "رقم العملية" : "Payment ID"}
                </span>
                <span className="font-semibold tabular-nums">
                  {result.paymentId}
                </span>
              </div>
            )}

            {/* Next steps */}
            <Card className="mt-8 text-start">
              <CardContent className="p-6">
                <h2 className="text-sm font-semibold">
                  {locale === "ar" ? "الخطوات التالية" : "What happens next"}
                </h2>
                <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
                  <li className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                      1
                    </span>
                    <span>
                      {locale === "ar"
                        ? "نقوم بتعيين الطلب لأفضل مورد معتمد."
                        : "We assign your order to the best certified supplier."}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                      2
                    </span>
                    <span>
                      {locale === "ar"
                        ? "ستصلك مصاريف الشحن والتأكيد النهائي."
                        : "You'll receive shipping costs and final confirmation."}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                      3
                    </span>
                    <span>
                      {locale === "ar"
                        ? "تابع حالة الطلب من صفحة الطلبات."
                        : "Track your order status from the orders page."}
                    </span>
                  </li>
                </ol>
              </CardContent>
            </Card>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button size="lg" onClick={goToOrders} className="group">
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
            {/* Failure mark */}
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-destructive-soft">
              <XCircle className="h-10 w-10 text-destructive" />
            </div>

            <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
              {locale === "ar" ? "تعذّر تأكيد الدفع" : "Payment not confirmed"}
            </h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {result.message ||
                (locale === "ar"
                  ? "لم نتمكن من تأكيد دفعتك. لم يتم خصم أي مبلغ — يمكنك المحاولة مرة أخرى."
                  : "We couldn't confirm your payment. Nothing was charged — you can try again.")}
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button size="lg" asChild>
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

            <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Headphones className="h-4 w-4" />
              <span>
                {locale === "ar"
                  ? "تحتاج مساعدة؟ "
                  : "Need help? "}
              </span>
              <Link
                href="/support"
                className="font-medium text-primary hover:underline"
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
            <Skeleton className="mx-auto mt-6 h-8 w-64" />
            <Skeleton className="mt-8 h-40 w-full rounded-xl" />
          </div>
        </div>
      }
    >
      <CheckoutCompleteContent />
    </Suspense>
  );
}
