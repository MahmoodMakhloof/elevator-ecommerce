"use client";

/**
 * «أرباحي»: the technician's instant jobs in a date range: what he collected,
 * what Montra takes (projected until the job settles) and what he keeps, plus
 * the open dues with a link to pay them. Customers never see any of this.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type ProviderEarnings } from "../../technicians/_lib/api";
import { DuesBanner } from "../../technicians/_ui/instant-provider";
import { RowsSkeleton } from "../../technicians/_ui/list";
import { ProviderGate, useMyProvider } from "../_guard";

const STATE: Record<string, [string, string]> = {
  PAID: ["بانتظار انتهاء مهلة الاعتراض", "Inside the objection window"],
  SETTLED: ["تمت التسوية", "Settled"],
  DISPUTED: ["اعتراض قيد المراجعة", "Under objection"],
};

export function ProviderEarningsClient() {
  const { L, money } = useMarket();
  const { me, error } = useMyProvider("/provider/earnings");
  const [range, setRange] = useState({ from: "", to: "" });
  const [data, setData] = useState<ProviderEarnings | null>(null);
  const load = useCallback(() => {
    servicesApi
      .providerEarnings({ from: range.from || undefined, to: range.to || undefined })
      .then(setData)
      .catch((e) => toast.error(apiError(e, L("تعذّر تحميل الأرباح", "Could not load earnings"))));
  }, [range, L]);
  useEffect(() => {
    if (me?.profile) load();
  }, [me?.profile, load]);

  return (
    <ProviderGate me={me} error={error}>
      <div data-v2 className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="m-0 text-xl font-bold">{L("أرباحي من الطلبات الفورية", "Instant job earnings")}</h1>
        <DuesBanner dues={data?.dues} />
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            {L("من", "From")}
            <Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {L("إلى", "To")}
            <Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </label>
        </div>
        {!data ? (
          <RowsSkeleton />
        ) : (
          <>
            {data.summary.length === 0 ? (
              <p className="m-0 rounded-md bg-muted px-4 py-3 text-sm">{L("لا طلبات مدفوعة في هذه الفترة.", "No paid jobs in this period.")}</p>
            ) : (
              data.summary.map((s) => (
                <section key={s.currency} className="grid grid-cols-2 gap-3 rounded-lg bg-card p-4 shadow-1 sm:grid-cols-4" aria-label={s.currency}>
                  <Stat label={L("الطلبات", "Jobs")} value={String(s.jobs)} />
                  <Stat label={L("المحصّل", "Collected")} value={money(s.gross, s.currency)} />
                  <Stat label={L("عمولة مونترا", "Montra commission")} value={money(s.commission, s.currency)} />
                  <Stat label={L("يبقى لك", "You keep")} value={money(s.net, s.currency)} strong />
                </section>
              ))
            )}
            {data.items.length > 0 && (
              <ul className="m-0 flex list-none flex-col divide-y divide-divider rounded-lg bg-card p-0 shadow-1">
                {data.items.map((i) => (
                  <li key={i.jobId}>
                    <Link href={`/provider/instant/${i.jobId}`} className="focus-ring flex min-h-[64px] items-center justify-between gap-3 px-4 py-3">
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{i.title}</span>
                        <span className="text-[13px] text-muted-foreground">{L(...(STATE[i.state] ?? [i.state, i.state]))}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="tabular font-semibold">{money(i.net, i.currency)}</span>
                        {i.mode === "THROUGH_MONTRA" && <span className="text-xs text-muted-foreground">{i.paidToWallet ? L("في محفظتك", "In your wallet") : L("مدفوع لمونترا، يصلك بعد المهلة", "Paid to Montra, payout after the window")}</span>}
                        {i.commission > 0 && <span className="tabular text-xs text-muted-foreground">{L(`عمولة ${money(i.commission, i.currency)}`, `fee ${money(i.commission, i.currency)}`)}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/account/charges" className="focus-ring w-fit text-sm font-semibold text-action-text underline">
              {L("فواتير مونترا", "Montra invoices")}
            </Link>
          </>
        )}
      </div>
    </ProviderGate>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`tabular ${strong ? "text-lg font-bold" : "font-semibold"}`}>{value}</span>
    </div>
  );
}
