"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { AlertTriangle, RotateCcw, Package, Headphones } from "lucide-react";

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
        className="mx-auto max-w-lg text-center"
      >
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-destructive-soft">
          <AlertTriangle className="h-9 w-9 text-destructive" />
        </div>

        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">
          {locale === "ar" ? "تعذّر إتمام الدفع" : "Payment failed"}
        </h1>
        <p className="mt-2 leading-relaxed text-muted-foreground">
          {message ||
            (locale === "ar"
              ? "لم يكتمل الدفع ولم يتم خصم أي مبلغ. برجاء إعادة المحاولة أو استخدام طريقة دفع أخرى."
              : "The payment didn't go through and nothing was charged. Please try again or use another payment method.")}
        </p>

        {payment && (
          <Card className="mt-8 text-start">
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <span className="text-sm text-muted-foreground">
                {locale === "ar" ? "رقم عملية الدفع" : "Payment ID"}
              </span>
              <span className="font-semibold tabular-nums">{payment}</span>
            </CardContent>
          </Card>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button size="lg" asChild>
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

        <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Headphones className="h-4 w-4" />
          <span>{locale === "ar" ? "تحتاج مساعدة؟ " : "Need help? "}</span>
          <Link
            href="/support"
            className="font-medium text-primary hover:underline"
          >
            {t.nav.support}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export default function PaymentFailedPage() {
  return (
    <Suspense
      fallback={
        <div className="container px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-lg text-center">
            <Skeleton className="mx-auto h-20 w-20 rounded-full" />
            <Skeleton className="mx-auto mt-6 h-8 w-56" />
            <Skeleton className="mt-8 h-20 w-full rounded-xl" />
          </div>
        </div>
      }
    >
      <PaymentFailedContent />
    </Suspense>
  );
}
