"use client";

/**
 * «فني فوري»: live board of INSTANT-dispatch jobs (read-only, refreshes every 10 s).
 * Per-state counts, filter by state, and the admin actions (cancel / reassign /
 * confirm arrival on the customer's behalf) on each row's detail page.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination } from "@/components/admin";
import { INSTANT_STATE_AR, providersAdmin, type InstantState } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";
import { DisputesView } from "./_disputes";
import { PaymentsView } from "./_payments";
import { SettlementsView } from "./_settlements";

const NEEDS_ACTION: InstantState[] = ["DISPUTED"];
const ORDER: InstantState[] = ["DISPATCHING", "ACCEPTED", "EN_ROUTE", "ARRIVED", "REPORTED", "PAID", "DISPUTED", "SETTLED", "FELL_BACK", "EXPIRED", "CANCELLED"];
const PAY_STATUS_AR: Record<string, string> = { PENDING: "بانتظار دفع العميل", RECEIPT_SUBMITTED: "إيصال بانتظار التأكيد", CONFIRMED: "مدفوع لمونترا", VOID: "ملغى" };
type View = "jobs" | "disputes" | "settlements" | "payments";

export default function InstantBoardPage() {
  const [view, setView] = useState<View>("jobs");
  const [state, setState] = useState<string>("");
  // The ops inbox deep-links to ?view=disputes.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "disputes" || v === "settlements" || v === "payments") setView(v);
  }, []);
  const [page, setPage] = useState(1);
  const list = useAsync(() => providersAdmin.instantJobs({ state: state || undefined, page, limit: 30 }), [state, page]);
  useEffect(() => {
    const t = setInterval(() => list.reload(), 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, page]);
  const counts = list.data?.counts ?? {};
  const disputes = counts.DISPUTED ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader title="الطلبات الفورية" description="لوحة مباشرة لطلبات «فني فوري»: من يبحث عن فني، ومن في الطريق، ومن ينتظر تأكيد الدفع. تتحدث كل 10 ثوانٍ." />
      <ServicesNav />
      <FilterTabs<View>
        value={view}
        onChange={setView}
        ariaLabel="عرض اللوحة"
        options={[
          { value: "jobs", label: "الطلبات" },
          { value: "disputes", label: "النزاعات", count: disputes },
          { value: "payments", label: "المدفوعات", count: list.data?.awaitingReceipts ?? 0 },
          { value: "settlements", label: "التسويات" },
        ]}
      />
      {view === "disputes" && <DisputesView />}
      {view === "payments" && <PaymentsView />}
      {view === "settlements" && <SettlementsView />}
      {view === "jobs" && <>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="حالة الطلب">
        <button type="button" role="tab" aria-selected={!state} onClick={() => { setState(""); setPage(1); }} className={`rounded px-3 py-1 text-sm ${!state ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
          الكل
        </button>
        {ORDER.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={state === s}
            onClick={() => { setState(s); setPage(1); }}
            className={`rounded px-3 py-1 text-sm ${state === s ? "bg-primary text-primary-foreground" : "bg-muted"} ${NEEDS_ACTION.includes(s) ? "ring-1 ring-destructive" : ""}`}
          >
            {INSTANT_STATE_AR[s]} <span className="tabular-nums">({counts[s] ?? 0})</span>
          </button>
        ))}
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Zap className="size-6" />} title="لا توجد طلبات فورية" description="تظهر هنا بعد تفعيل «فوري» من إعدادات الفنيين." />
      ) : (
        <>
          <ul className="space-y-2" aria-busy={list.loading}>
            {list.data.items.map((r) => (
              <li key={r.id}>
                <Link href={`/dashboard/providers/instant/${r.job.id}`} className="block rounded-lg border bg-card p-3 hover:bg-muted/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="m-0 truncate font-medium">{r.job.title}</p>
                      <p className="m-0 text-xs text-muted-foreground">
                        {r.job.reference} · {r.job.category?.nameAr} · {r.job.user?.name ?? "—"} {r.provider ? `· الفني: ${r.provider.displayName}` : r.state === "DISPATCHING" ? `· الموجة ${r.wave}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.job.payment?.mismatch && <Badge variant="destructive">مبلغ مختلف</Badge>}
                      {r.paymentMode === "THROUGH_MONTRA" && <Badge variant="outline">{r.montraPayment ? (PAY_STATUS_AR[r.montraPayment.status] ?? r.montraPayment.status) : "عبر مونترا"}</Badge>}
                      <Badge variant="secondary">{INSTANT_STATE_AR[r.state] ?? r.state}</Badge>
                      <DateText value={r.updatedAt} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} pageSizeOptions={[30]} />
        </>
      )}
      </>}
    </div>
  );
}
