"use client";

/** OWNER: agent "COMPLETE-SERVICES". Maintenance contracts (عقود الصيانة) between providers and customers: list and filters. KPIs: المؤشرات والإعدادات. */

import { useState } from "react";
import Link from "next/link";
import { FileSignature } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, SearchInput } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { flag, money } from "@/lib/market";
import { CONTRACT_STATUS_AR, providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

/** Filter value for «contracts with a disputed visit» (GET /admin/services/contracts?disputed=true). */
const DISPUTED = "disputed";

export default function ServiceContractsAdminPage() {
  // «disputed» (from the home «تحتاج إجراء» box): contracts with a visit the customer disputed, any status.
  const [status, setStatus] = useState<string>(() => {
    if (typeof window === "undefined") return "ACTIVE";
    return new URLSearchParams(window.location.search).get("disputed") === "1" ? DISPUTED : "ACTIVE";
  });
  const [countryCode, setCountryCode] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const countries = useCountries();
  const list = useAsync(
    () =>
      providersAdmin.contracts({ status: status === "all" || status === DISPUTED ? undefined : status, disputed: status === DISPUTED ? true : undefined, countryCode: countryCode || undefined, search: search || undefined, page, limit }) as Promise<{
        items: any[];
        total: number;
      }>,
    [status, countryCode, search, page, limit],
  );
  return (
    <div className="space-y-5">
      <PageHeader title="عقود الصيانة" description="عقود الصيانة الشهرية التي يعرضها الفنيون والشركات على العملاء: الحالة، الزيارات، والقيمة المسجّلة (الدفع خارج المنصة حاليًا)." />
      <ServicesNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "all", label: "الكل" },
            ...Object.entries(CONTRACT_STATUS_AR).map(([value, label]) => ({ value, label })),
            { value: DISPUTED, label: "زيارات معترض عليها" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <div className="w-44"><CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" /></div>
          <div className="w-56"><SearchInput value={search} debounceMs={350} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="المرجع أو العنوان أو مقدّم الخدمة" /></div>
        </div>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<FileSignature className="size-6" />} title={status === DISPUTED ? "لا توجد زيارات معترض عليها" : "لا توجد عقود"} />
      ) : (
        <>
          <ul className="space-y-2" aria-busy={list.loading}>
            {list.data.items.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/providers/contracts/${c.id}`} className="block rounded-lg border bg-card p-3 hover:bg-muted/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{c.reference} — {c.provider?.displayName}</p>
                    <div className="flex gap-1">
                      {c.billing === "IN_APP" && <Badge variant="outline">تحصيل داخل التطبيق</Badge>}
                      <Badge variant="outline">{CONTRACT_STATUS_AR[c.status] ?? c.status}</Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {flag(c.countryCode)} {c.buildingAddress} · {c.elevatorsCount} مصعد · {c.visitsPerMonth} زيارة/شهر · {c.months} شهرًا · {money(c.monthlyPrice, c.currency, c.currencyDecimals)} شهريًا ·
                    زيارات مؤكدة {c.summary?.confirmed ?? 0}/{c.summary?.total ?? 0} · <DateText value={c.createdAt} relative />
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
