"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { CheckCircle2, Package, ArrowRight, Hash } from "lucide-react";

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
        className="mx-auto max-w-lg"
      >
        {/* Premium ink confirmation panel */}
        <div className="overflow-hidden rounded-lg bg-ink text-ink-foreground shadow-md">
          <div className="relative flex flex-col items-center px-6 py-12 text-center">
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
                ? "شكرًا لتعاملك معنا. تم تأكيد دفعتك بنجاح."
                : "Thank you. Your payment was confirmed successfully."}
            </p>

            <div className="relative mt-6 inline-flex items-center gap-2 rounded-full border border-ink-foreground/15 bg-ink-foreground/5 px-4 py-2 text-sm">
              <Hash className="h-3.5 w-3.5 text-ink-foreground/60" />
              <span className="text-ink-foreground/70">
                {locale === "ar" ? "رقم عملية الدفع" : "Payment ID"}
              </span>
              <span className="font-semibold tabular-nums">
                {payment || (locale === "ar" ? "غير متوفر" : "Not available")}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button size="lg" variant="electric" asChild>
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
          <div className="mx-auto max-w-lg">
            <Skeleton className="h-72 w-full rounded-lg" />
          </div>
        </div>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}
