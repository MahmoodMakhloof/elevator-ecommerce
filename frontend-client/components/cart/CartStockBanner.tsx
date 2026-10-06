"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

/** Stock revalidation banner — the cart is stale, say so and offer the fix. */
export function CartStockBanner({ onFix }: { onFix: () => void }) {
  const { t } = useI18n();

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="mb-6 rounded-md border border-destructive/30 bg-destructive-soft p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start gap-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1">
          <p className="text-small font-semibold text-destructive">
            {t.cart.stockIssueTitle}
          </p>
          <p className="mt-1 text-small leading-relaxed text-destructive/90">
            {t.cart.stockIssueDescription}
          </p>
        </div>
        <div className="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-start">
          <Button size="lg" variant="destructive" onClick={onFix}>
            <Wand2 />
            {t.cart.fixCart}
          </Button>
          <span className="text-caption text-destructive/80">
            {t.cart.fixCartHint}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
