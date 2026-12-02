"use client";

/**
 * OWNER: agent "PROVIDERS". Service providers (verified technicians/companies):
 * search, filter by country / status / tier; mute, hide, set the tier.
 */

import { useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, SearchInput, usePrompt } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { flag } from "@/lib/market";
import { KIND_AR, TIER_AR, categoryNames, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "./_nav";

type Status = "all" | "active" | "muted" | "hidden" | "unverified";

export default function ProvidersPage() {
  const [status, setStatus] = useState<Status>("all");
  const [countryCode, setCountryCode] = useState("");
  const [tier, setTier] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const countries = useCountries();
  const { prompt, dialog } = usePrompt();
  const list = useAsync(
    () => providersAdmin.providers({ status: status === "all" ? undefined : status, countryCode: countryCode || undefined, tier: tier || undefined, search: search || undefined, page, limit }),
    [status, countryCode, tier, search, page, limit],
  );

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  const mute = async (id: string) => {
    const reason = await prompt({ title: "إيقاف مقدّم الخدمة", description: "لن تصله طلبات جديدة ولن يستطيع الرد حتى يُرفع الإيقاف.", label: "السبب", required: true, requiredMessage: "السبب مطلوب", multiline: true });
    if (!reason) return;
    const days = await prompt({ title: "مدة الإيقاف", label: "عدد الأيام (اتركه فارغًا لإيقاف مفتوح)", inputMode: "numeric", dir: "ltr" });
    const n = parseInt(days ?? "", 10);
    const until = n > 0 ? new Date(Date.now() + n * 86_400_000).toISOString() : undefined;
    await run(() => providersAdmin.mute(id, reason, until), "تم الإيقاف");
  };
  const hide = async (id: string) => {
    const reason = await prompt({ title: "إخفاء من الدليل", description: "يختفي الملف من الدليل ولا تصله طلبات ولا يمكن التواصل معه.", label: "السبب", required: true, requiredMessage: "السبب مطلوب", multiline: true });
    if (reason) await run(() => providersAdmin.hide(id, reason), "تم الإخفاء");
  };
  const setTierFor = async (id: string) => {
    const t = await prompt({ title: "الخطة", description: "FREE = مجاني، SUBSCRIBED = اشتراك يدوي حتى تاريخ، EXEMPT = شريك بلا حدود", label: "الخطة", defaultValue: "EXEMPT", dir: "ltr", validate: (v) => (["FREE", "SUBSCRIBED", "EXEMPT"].includes(v.trim().toUpperCase()) ? null : "اكتب FREE أو SUBSCRIBED أو EXEMPT") });
    if (!t) return;
    const value = t.trim().toUpperCase();
    let until: string | undefined;
    if (value === "SUBSCRIBED") {
      const days = await prompt({ title: "مدة الاشتراك", label: "عدد الأيام", inputMode: "numeric", dir: "ltr", required: true, requiredMessage: "المدة مطلوبة" });
      const n = parseInt(days ?? "", 10);
      if (!(n > 0)) return;
      until = new Date(Date.now() + n * 86_400_000).toISOString();
    }
    await run(() => providersAdmin.setTier(id, value, until), "تم تحديث الخطة");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="خدمات الفنيين والشركات" description="مقدّمو الخدمة الموثّقون في الدليل وطلبات «اطلب فني». أوقف أو أخفِ أي ملف، وغيّر خطته." />
      <ServicesNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "all", label: "الكل" },
            { value: "active", label: "نشط" },
            { value: "muted", label: "موقوف" },
            { value: "hidden", label: "مخفي" },
            { value: "unverified", label: "أُلغي توثيقه" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <div className="w-44"><CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" /></div>
          <Select value={tier || "all"} onValueChange={(v) => { setTier(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger aria-label="الخطة" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الخطط</SelectItem>
              {Object.entries(TIER_AR).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="w-56"><SearchInput value={search} debounceMs={350} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="الاسم أو الهاتف" /></div>
        </div>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Users className="size-6" />} title="لا يوجد مقدّمو خدمة" />
      ) : (
        <>
          <ul className="space-y-3" aria-busy={list.loading}>
            {list.data.items.map((p: any) => (
              <li key={p.id} className="rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <Link href={`/dashboard/providers/${p.id}`} className="font-semibold hover:underline">{p.displayName}</Link>
                    <p className="text-xs text-muted-foreground">
                      {flag(p.countryCode)} {KIND_AR[p.kind]} · {p.user?.name} · <span dir="ltr">{p.user?.loginPhone ?? ""}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{categoryNames(p.categories)}</p>
                    <p className="text-xs">
                      التقييم {p.ratingCount ? `${p.rating.toFixed(1)} (${p.ratingCount})` : "—"} · الرد {p.responseRate ?? "—"}% · طلبات {p.jobsReceived} · عروض {p.offersSent} · تواصل {p.contacts} · بلاغات {p.reportsCount}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="outline">{TIER_AR[p.effectiveTier]}</Badge>
                      {p.mutedNow && <Badge variant="warning">موقوف{p.muteReason ? `: ${p.muteReason}` : ""}</Badge>}
                      {p.hiddenAt && <Badge variant="destructive">مخفي{p.hiddenReason ? `: ${p.hiddenReason}` : ""}</Badge>}
                      {!p.verified && <Badge variant="destructive">أُلغي التوثيق</Badge>}
                      {!p.acceptingJobs && <Badge variant="secondary">أوقف استقبال الطلبات</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.mutedNow ? <Button size="sm" variant="outline" onClick={() => run(() => providersAdmin.unmute(p.id), "تم رفع الإيقاف")}>رفع الإيقاف</Button> : <Button size="sm" variant="outline" onClick={() => mute(p.id)}>إيقاف</Button>}
                    {p.hiddenAt ? <Button size="sm" variant="outline" onClick={() => run(() => providersAdmin.unhide(p.id), "عاد الملف إلى الدليل")}>إظهار</Button> : <Button size="sm" variant="outline" onClick={() => hide(p.id)}>إخفاء</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setTierFor(p.id)}>الخطة</Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={limit} total={list.data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
      {dialog}
    </div>
  );
}
