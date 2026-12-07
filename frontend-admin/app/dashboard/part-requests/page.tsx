"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useState } from "react";
import Link from "next/link";
import { ThumbsDown, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { flag, PART_REQUEST_STATUS, place, PRO_TYPE } from "@/lib/market";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, SearchInput } from "@/components/admin";

type Tab = "ALL" | "NO_OFFERS" | "OPEN" | "CLOSED" | "EXPIRED";

interface Row {
  id: string;
  reference: string;
  title: string;
  status: string;
  offersCount: number;
  /** Multi-line quote requests: number of lines; `attachments` = the customer's files (raw JSON). */
  lineCount?: number;
  attachments?: unknown;
  countryCode: string;
  hiddenAt?: string | null;
  city: string | null;
  createdAt: string;
  region: { nameAr: string } | null;
  country: { nameAr: string } | null;
  category: { nameAr: string | null; name: string } | null;
  user: { name: string; loginPhone: string | null; phone: string | null; proType: string | null; proCompanyName: string | null };
  _count: { dispatches: number };
}

/** Every part request in the market; "بدون عروض" is the list to act on. */
export default function PartRequestsPage() {
  const [tab, setTab] = useState<Tab>("NO_OFFERS");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);

  const { data, error, loading, reload } = useAsync(
    () =>
      apiClient.getPartRequests({
        status: tab === "ALL" || tab === "NO_OFFERS" ? undefined : tab,
        noOffers: tab === "NO_OFFERS",
        search: search || undefined,
        page,
        limit,
      }) as Promise<{ items: Row[]; total: number }>,
    [tab, search, page, limit],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="السوق المفتوح"
        description="طلبات القطع من العملاء وعروض التجار عليها. تابع الطلبات التي لم يصلها أي عرض."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/part-requests/declines">
              <ThumbsDown aria-hidden="true" />
              أسباب اعتذار التجار
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          options={[
            { value: "NO_OFFERS", label: "بدون عروض" },
            { value: "OPEN", label: "مفتوحة" },
            { value: "CLOSED", label: "مغلقة" },
            { value: "EXPIRED", label: "منتهية" },
            { value: "ALL", label: "الكل" },
          ]}
        />
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} debounceMs={300} placeholder="رقم الطلب، العنوان أو الموبايل" />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingState variant="table" />
      ) : !data?.items.length ? (
        <EmptyState icon={<Zap className="size-6" />} title={tab === "NO_OFFERS" ? "كل الطلبات المفتوحة وصلتها عروض" : "لا توجد طلبات"} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table className="w-full text-sm">
              <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
                <TableRow>
                  <TableHead className="p-3 text-start">الطلب</TableHead>
                  <TableHead className="p-3 text-start">العميل</TableHead>
                  <TableHead className="p-3 text-start">المكان</TableHead>
                  <TableHead className="p-3 text-start">أُرسل إلى</TableHead>
                  <TableHead className="p-3 text-start">العروض</TableHead>
                  <TableHead className="p-3 text-start">الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((r) => (
                  <TableRow key={r.id} className="border-t hover:bg-muted/30">
                    <TableCell className="p-3">
                      <Link href={`/dashboard/part-requests/${r.id}`} className="font-semibold hover:underline">
                        {r.title}
                      </Link>
                      {r.hiddenAt && <span className="ms-2 text-xs font-semibold text-destructive">مخفي</span>}
                      {(r.lineCount ?? 1) > 1 && <span className="ms-2 rounded bg-muted px-1.5 text-xs">البنود ({r.lineCount})</span>}
                      {Array.isArray(r.attachments) && r.attachments.length > 0 && (
                        <span className="ms-2 rounded bg-muted px-1.5 text-xs">ملفات ({r.attachments.length})</span>
                      )}
                      <div className="text-xs text-muted-foreground">
                        {r.reference} · <DateText value={r.createdAt} relative />
                        {r.category && <> · {r.category.nameAr || r.category.name}</>}
                      </div>
                    </TableCell>
                    <TableCell className="p-3">
                      <div>{r.user.name}</div>
                      <div className="text-xs text-muted-foreground" dir="ltr">{r.user.loginPhone ?? r.user.phone}</div>
                      {r.user.proType && (
                        <span className="text-xs font-semibold text-success">
                          {PRO_TYPE[r.user.proType]} موثّق{r.user.proCompanyName ? ` · ${r.user.proCompanyName}` : ""}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="p-3">{flag(r.countryCode)} {place(r)}</TableCell>
                    <TableCell className="p-3">{r._count.dispatches} تاجر</TableCell>
                    <TableCell className={`p-3 font-semibold ${r.offersCount === 0 ? "text-warning-text" : ""}`}>{r.offersCount}</TableCell>
                    <TableCell className="p-3">{PART_REQUEST_STATUS[r.status] ?? r.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={limit} total={data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}
