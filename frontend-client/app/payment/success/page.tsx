"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { CheckCircle2, Package, ArrowRight, ShieldCheck } from "lucide-react";

function PaymentSuccessContent() {
  const search = useSearchParams();
  const payment = search.get("payment");
  const { t, locale } = useI18n();

  return (
    <div className="container px-4 py-16 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="mx-auto max-w-lg text-center"
      >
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
            ? "شكرًا لتعاملك معنا. تم تأكيد دفعتك بنجاح."
            : "Thank you. Your payment was confirmed successfully."}
        </p>

        <Card className="mt-8 text-start">
          <CardContent className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-sm text-muted-foreground">
                {locale === "ar" ? "رقم عملية الدفع" : "Payment ID"}
              </span>
            </div>
            <span className="font-semibold tabular-nums">
              {payment || (locale === "ar" ? "غير متوفر" : "Not available")}
            </span>
          </CardContent>
        </Card>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button size="lg" asChild>
            <Link href="/orders">
              <Package className="h-4 w-4" />
              {locale === "ar" ? "عرض طلباتي" : "View my orders"}
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="group">
            <Link href="/items">
              {t.cart.continueShopping}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </Link>
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

export default function PaymentSuccessPage() {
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
      <PaymentSuccessContent />
    </Suspense>
  );
}
