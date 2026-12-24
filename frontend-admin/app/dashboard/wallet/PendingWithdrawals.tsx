"use client";

/**
 * «سحب الرصيد» waiting for finance, beside the manual-entry approvals on the
 * wallet page: one line with the count and a link to the queue
 * (/dashboard/wallet/withdrawals), where finance transfers or rejects.
 * Hidden when nothing is pending. The count is the sidebar's (useNavBadges).
 */
import Link from "next/link";
import { ArrowLeft, Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavBadges } from "@/components/shell/use-nav-badges";
import { ADMIN_LOCALE } from "@/lib/i18n";

export function PendingWithdrawals() {
  const withdrawals = useNavBadges().waiting["/dashboard/wallet/withdrawals"] ?? 0;
  if (!withdrawals) return null;
  return (
    <section className="mb-6 rounded-lg border border-border bg-card p-4" aria-labelledby="pending-withdrawals">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Banknote className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden="true" />
          <div>
            <h2 id="pending-withdrawals" className="mb-1 text-base font-semibold">
              طلبات سحب رصيد بانتظار التحويل ({withdrawals.toLocaleString(ADMIN_LOCALE)})
            </h2>
            <p className="text-sm text-muted-foreground">المبلغ محجوز من محفظة العميل حتى يُحوَّل أو يُرفض الطلب.</p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/dashboard/wallet/withdrawals">
            فتح طلبات السحب
            <ArrowLeft className="rtl:rotate-0 ltr:rotate-180" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
