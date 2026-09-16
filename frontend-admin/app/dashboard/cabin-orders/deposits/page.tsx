"use client";

import { arabicLabel } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Loader2, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import type { CabinOrder, DepositEscrowSummary } from "@/lib/types/index";

const QUEUES: Array<{ key: "RECEIPT_SUBMITTED" | "CONFIRMED"; title: string; hint: string }> = [
  {
    key: "RECEIPT_SUBMITTED",
    title: "بانتظار المراجعة (Awaiting verification)",
    hint: "العميل أرفق إيصال التحويل، راجع وأكّد الاستلام.",
  },
  {
    key: "CONFIRMED",
    title: "بانتظار التسوية (Awaiting settlement)",
    hint: "العربون محفوظ، يُسوّى للمصنع بعد التسليم أو يُرد/يُحوّل عند الإلغاء.",
  },
];

function fmt(n: number | undefined, cur = "EGP") {
  return `${(n ?? 0).toLocaleString("ar-EG")} ${arabicLabel(cur)}`;
}

export default function CabinDepositsQueuePage() {
  const [summary, setSummary] = useState<DepositEscrowSummary | null>(null);
  const [queues, setQueues] = useState<Record<string, CabinOrder[] | null>>({
    RECEIPT_SUBMITTED: null,
    CONFIRMED: null,
  });

  const load = useCallback(() => {
    apiClient
      .getDepositEscrowSummary()
      .then((d: DepositEscrowSummary) => setSummary(d))
      .catch(() => setSummary(null));
    QUEUES.forEach((q) => {
      apiClient
        .getCabinDeposits(q.key)
        .then((d: CabinOrder[]) => setQueues((prev) => ({ ...prev, [q.key]: d })))
        .catch(() => setQueues((prev) => ({ ...prev, [q.key]: [] })));
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats: Array<{ label: string; value: string; accent?: string }> = [
    { label: "محفوظ حالياً (Held)", value: `${summary?.heldCount ?? 0}`, accent: "text-primary" },
    { label: "إجمالي المحفوظ", value: fmt(summary?.heldTotal) },
    { label: "إجمالي المستلم", value: fmt(summary?.receivedTotal) },
    { label: "المُسوّى للمصنّعين", value: fmt(summary?.settledTotal) },
    { label: "عمولة محصّلة", value: fmt(summary?.duesCollectedTotal), accent: "text-emerald-600" },
    { label: "مردود للعملاء", value: fmt(summary?.refundedTotal) },
    { label: "محوّل (Forfeited)", value: fmt(summary?.forfeitedTotal) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wallet className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">طلبات العربون</h1>
        </div>
        <Link
          href="/dashboard/cabin-orders"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> كل طلبات الكبائن
        </Link>
      </div>

      {/* Escrow summary stat cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <Card key={s.label} className="p-3">
            <p className="text-[11px] text-muted-foreground">{s.label}</p>
            <p className={`mt-1 text-base font-bold ${s.accent ?? ""}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      {/* Queues */}
      {QUEUES.map((q) => {
        const items = queues[q.key];
        return (
          <div key={q.key} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">
                {q.title}
                {items && (
                  <span className="ms-2 text-sm font-normal text-muted-foreground">({items.length})</span>
                )}
              </h2>
              <p className="text-xs text-muted-foreground">{q.hint}</p>
            </div>

            {!items && <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>}
            {items && items.length === 0 && (
              <Card className="p-6 text-center text-sm text-muted-foreground">لا يوجد طلبات في هذا الطابور.</Card>
            )}

            <div className="space-y-2">
              {items?.map((o) => (
                <Link key={o.id} href={`/dashboard/cabin-orders/${o.id}`}>
                  <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-shadow hover:shadow-md">
                    <div>
                      <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.manufacturer?.companyName} → {o.user?.name}
                        {o.user?.phone ? ` · ${o.user.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold">
                        عربون {o.depositAmount?.toLocaleString("ar-EG")} {arabicLabel(o.currency)}
                        {o.depositPercent != null && (
                          <span className="ms-1 text-xs font-normal text-muted-foreground">
                            ({Math.round((o.depositPercent ?? 0) * 100)}%)
                          </span>
                        )}
                      </span>
                      {q.key === "CONFIRMED" && (
                        <Badge
                          variant="outline"
                          className={
                            o.status === "DELIVERED"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : o.status === "CANCELLED"
                                ? "border-rose-300 bg-rose-50 text-rose-700"
                                : ""
                          }
                        >
                          {arabicLabel(o.status)}
                        </Badge>
                      )}
                      <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
