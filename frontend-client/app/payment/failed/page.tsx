"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import {
  AlertTriangle,
  RotateCcw,
  Package,
  Headphones,
  Hash,
  ShieldCheck,
} from "lucide-react";

function PaymentFailedContent() {
  const search = useSearchParams();
  const payment = search.get("payment");
  const message = search.get("message");
  const { t, locale } = useI18n();

  return (
    <div className="container px-4 py-16 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="mx-auto max-w-lg"
      >
        {/* Reassuring error panel */}
        <div className="overflow-hidden rounded-lg border border-border bg-card text-center shadow-sm">
          <div className="flex flex-col items-center px-6 py-12">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive-soft ring-8 ring-destructive/5">
              <AlertTriangle className="h-9 w-9 text-destructive" />
            </div>
            <Badge variant="destructive" className="mt-5">
              {locale === "ar" ? "لم يكتمل الدفع" : "Payment failed"}
            </Badge>
            <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              {locale === "ar" ? "تعذّر إتمام الدفع" : "Payment failed"}
            </h1>
            <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">
              {message ||
                (locale === "ar"
                  ? "لم يكتمل الدفع ولم يتم خصم أي مبلغ. برجاء إعادة المحاولة أو استخدام طريقة دفع أخرى."
                  : "The payment didn't go through and nothing was charged. Please try again or use another payment method.")}
            </p>

            {/* Reassurance line */}
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-success-soft px-3.5 py-1.5 text-xs font-medium text-success">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {locale === "ar"
                  ? "لم يتم خصم أي مبلغ من حسابك"
                  : "No amount was charged to your account"}
              </span>
            </div>

            {payment && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm">
                <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {locale === "ar" ? "رقم عملية الدفع" : "Payment ID"}
                </span>
                <span className="font-semibold tabular-nums">{payment}</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button size="lg" variant="electric" asChild>
            <Link href="/checkout">
              <RotateCcw className="h-4 w-4" />
              {locale === "ar" ? "إعادة المحاولة" : "Try again"}
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/orders">
              <Package className="h-4 w-4" />
              {locale === "ar" ? "الذهاب لطلباتي" : "Go to my orders"}
            </Link>
          </Button>
        </div>

        {/* Support */}
        <Card className="mt-6">
          <CardContent className="flex flex-col items-center gap-3 p-6 pt-6 text-center sm:flex-row sm:justify-between sm:text-start">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Headphones className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {locale === "ar" ? "تحتاج مساعدة؟" : "Need help?"}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {locale === "ar"
                    ? "فريق الدعم جاهز لمساعدتك في إتمام طلبك."
                    : "Our support team is ready to help you complete your order."}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" asChild className="shrink-0">
              <Link href="/support">{t.nav.support}</Link>
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

export default function PaymentFailedPage() {
  return (
    <Suspense
      fallback={
        <div className="container px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-lg">
            <Skeleton className="h-72 w-full rounded-lg" />
          </div>
        </div>
      }
    >
      <PaymentFailedContent />
    </Suspense>
  );
}
