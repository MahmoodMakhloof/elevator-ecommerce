"use client";

/** OWNER: agent "PROVIDERS". Reports on services (customers → offers/providers, providers → jobs/customers), resolved like open-market reports. */

import { useState } from "react";
import Link from "next/link";
import { Flag } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { REPORT_REASON } from "@/lib/market";
import { REPORT_TARGET_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

export default function ServiceReportsPage() {
  const [status, setStatus] = useState("OPEN");
  const [countryCode, setCountryCode] = useState("");
  const [page, setPage] = useState(1);
  const countries = useCountries();
  const list = useAsync(
    () => providersAdmin.reports({ status, countryCode: countryCode || undefined, page, limit: 30 }) as Promise<{ items: any[]; total: number; counts: Record<string, number> }>,
    [status, countryCode, page],
  );
  const { prompt, dialog } = usePrompt();
  const resolve = async (id: string, action: string, extra: { muteUntil?: string; reviewId?: string } = {}) => {
    const note = await prompt({ title: "ملاحظة المعالجة", label: "ملاحظة (اختيارية)", multiline: true });
    if (note === null) return;
    try {
      await providersAdmin.resolveReport(id, { action, note: note || undefined, ...extra });
      toast.success("تمت معالجة البلاغ");
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  const counts = list.data?.counts;
  return (
    <div className="space-y-5">
      <PageHeader title="بلاغات خدمات الفنيين" description="عالج المفتوح منها: تجاهل، إخفاء المحتوى، إيقاف مقدّم الخدمة أو إخفاؤه، أو إخفاء تقييم." />
      <ServicesNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "OPEN", label: `مفتوحة${counts ? ` (${counts.OPEN})` : ""}` },
            { value: "RESOLVED", label: "تمت معالجتها" },
            { value: "DISMISSED", label: "مرفوضة" },
          ]}
        />
        <div className="w-48"><CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" /></div>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Flag className="size-6" />} title="لا توجد بلاغات" />
      ) : (
        <>
          <ul className="space-y-3">
            {list.data.items.map((r) => (
              <li key={r.id} className="space-y-2 rounded-lg border bg-card p-4 text-sm">
                <p className="font-semibold">
                  {REPORT_TARGET_AR[r.targetType]} · {REPORT_REASON[r.reason] ?? r.reason} · <DateText value={r.createdAt} relative />
                </p>
                <p className="text-muted-foreground">
                  من: {r.reporter?.name ?? "—"} ({r.reporterSide === "CUSTOMER" ? "عميل" : "مقدّم خدمة"})
                  {r.provider && <> · مقدّم الخدمة: <Link className="hover:underline" href={`/dashboard/providers/${r.provider.id}`}>{r.provider.displayName}</Link>{r.provider.mutedNow ? " (موقوف)" : ""}{r.provider.hiddenAt ? " (مخفي)" : ""}</>}
                  {r.job && <> · الطلب: <Link className="hover:underline" href={`/dashboard/providers/jobs/${r.job.id}`}>{r.job.reference}</Link></>}
                  {r.targetUser && <> · العميل: {r.targetUser.name}</>}
                </p>
                {r.note && <p>{r.note}</p>}
                {r.offer?.note && <p className="text-muted-foreground">نص العرض: {r.offer.note}</p>}
                {r.resolutionNote && <p className="text-muted-foreground">المعالجة: {r.resolutionNote}</p>}
                {r.status === "OPEN" && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => resolve(r.id, "DISMISS")}>تجاهل</Button>
                    <Button size="sm" variant="outline" onClick={() => resolve(r.id, "NONE")}>تمت المراجعة</Button>
                    {(r.offerId || r.jobId) && <Button size="sm" variant="outline" onClick={() => resolve(r.id, "HIDE_CONTENT")}>إخفاء المحتوى</Button>}
                    {r.providerId && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => resolve(r.id, "MUTE_PROVIDER", { muteUntil: new Date(Date.now() + 7 * 86_400_000).toISOString() })}>إيقاف أسبوعًا</Button>
                        <Button size="sm" variant="destructive" onClick={() => resolve(r.id, "HIDE_PROVIDER")}>إخفاء مقدّم الخدمة</Button>
                      </>
                    )}
                    {(r.reviews as any[]).map((v) => (
                      <Button key={v.id} size="sm" variant="outline" onClick={() => resolve(r.id, "HIDE_REVIEW", { reviewId: v.id })}>إخفاء التقييم (<span dir="ltr">{v.rating}/5</span>)</Button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} />
        </>
      )}
      {dialog}
    </div>
  );
}
