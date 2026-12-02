"use client";

/** OWNER: agent "PROVIDERS". «اطلب فني» jobs: filter by status / country / service, without offers first, hidden. */

import { useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, SearchInput } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { flag } from "@/lib/market";
import { JOB_STATUS_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

type Tab = "all" | "noOffers" | "OPEN" | "hidden";

export default function ServiceJobsAdminPage() {
  const [tab, setTab] = useState<Tab>("noOffers");
  const [countryCode, setCountryCode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const categories = useAsync(() => providersAdmin.categories(), []);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const countries = useCountries();
  const list = useAsync(
    () =>
      providersAdmin.jobs({
        status: tab === "OPEN" || tab === "noOffers" ? "OPEN" : undefined,
        noOffers: tab === "noOffers" ? "true" : undefined,
        hidden: tab === "hidden" ? "true" : undefined,
        countryCode: countryCode || undefined,
        categoryId: categoryId || undefined,
        search: search || undefined,
        page,
        limit,
      }) as Promise<{ items: any[]; total: number }>,
    [tab, countryCode, categoryId, search, page, limit],
  );
  return (
    <div className="space-y-5">
      <PageHeader title="طلبات الفنيين" description="طلبات العملاء «اطلب فني»: من أُرسلت إليهم، ومن رد، وأدوات الإشراف." />
      <ServicesNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={tab}
          onChange={(v) => { setTab(v); setPage(1); }}
          options={[
            { value: "noOffers", label: "مفتوحة بلا عروض" },
            { value: "OPEN", label: "مفتوحة" },
            { value: "all", label: "الكل" },
            { value: "hidden", label: "مخفية" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <div className="w-44"><CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" /></div>
          <Select value={categoryId || "all"} onValueChange={(v) => { setCategoryId(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger aria-label="الخدمة" className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الخدمات</SelectItem>
              {(categories.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.nameAr}{c.isActive ? "" : " (موقوفة)"}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="w-56"><SearchInput value={search} debounceMs={350} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="المرجع أو العنوان" /></div>
        </div>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Wrench className="size-6" />} title="لا توجد طلبات" />
      ) : (
        <>
          <ul className="space-y-2" aria-busy={list.loading}>
            {list.data.items.map((j) => (
              <li key={j.id}>
                <Link href={`/dashboard/providers/jobs/${j.id}`} className="block rounded-lg border bg-card p-3 hover:bg-muted/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{j.reference} — {j.title}</p>
                    <div className="flex gap-1">
                      {j.urgent && <Badge variant="destructive">عاجل</Badge>}
                      {j.hiddenAt && <Badge variant="warning">مخفي</Badge>}
                      <Badge variant="outline">{j.expiredNow ? "انتهى" : JOB_STATUS_AR[j.status]}</Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {j.category?.nameAr} · {flag(j.countryCode)} {j.region?.nameAr ?? j.country?.nameAr} · أُرسل إلى {j.providersNotified} · {j.offersCount} عرض · {j.user?.name} · <DateText value={j.createdAt} relative />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={limit} total={list.data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}
