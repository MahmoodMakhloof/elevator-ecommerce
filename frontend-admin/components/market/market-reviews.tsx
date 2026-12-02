"use client";

import { useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { flag } from "@/lib/market";
import { useAsync } from "@/lib/use-async";
import { CountrySelect, useCountries } from "./pickers";

interface MarketReview {
  id: string;
  rating: number;
  comment: string | null;
  isPublic: boolean;
  createdAt: string;
  user: { id: string; name: string; loginPhone: string | null } | null;
  trader: { id: string; companyName: string; rating: number; countryCode: string } | null;
  partOffer: { id: string; request: { id: string; reference: string; title: string; countryCode: string } } | null;
  /** The customer confirmed buying from this trader («صفقة مؤكدة»). */
  confirmedDeal?: boolean;
}

type Filter = "ALL" | "VISIBLE" | "HIDDEN";

/** Ratings customers gave traders after contacting them. Hidden ones leave the trader's rating. */
export function MarketReviewsPanel() {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [countryCode, setCountryCode] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [busy, setBusy] = useState<string | null>(null);
  const countries = useCountries();
  const { data, error, loading, reload, setData } = useAsync(
    () =>
      apiClient.getMarketReviews({
        page,
        limit,
        hidden: filter === "ALL" ? undefined : filter === "HIDDEN",
        countryCode: countryCode || undefined,
      }) as Promise<{ items: MarketReview[]; total: number }>,
    [filter, countryCode, page, limit],
  );

  const toggle = async (r: MarketReview) => {
    setBusy(r.id);
    try {
      await apiClient.setMarketReviewVisibility(r.id, !r.isPublic);
      setData((d) => d && { ...d, items: d.items.map((x) => (x.id === r.id ? { ...x, isPublic: !r.isPublic } : x)) });
      toast.success(r.isPublic ? "تم إخفاء التقييم وإعادة حساب تقييم التاجر" : "عاد التقييم ظاهرًا");
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="تقييمات التجار في السوق المفتوح"
        description="يقيّم العميل التاجر بعد التواصل معه. التقييم المخفي لا يظهر للعملاء ولا يُحسب في تقييم التاجر."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={filter}
          onChange={(v) => { setFilter(v); setPage(1); }}
          options={[
            { value: "ALL", label: "الكل" },
            { value: "VISIBLE", label: "ظاهرة" },
            { value: "HIDDEN", label: "مخفية" },
          ]}
        />
        <div className="w-48">
          <CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" />
        </div>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingState variant="table" />
      ) : !data?.items.length ? (
        <EmptyState icon={<Star className="size-6" />} title="لا توجد تقييمات" />
      ) : (
        <>
          <ul className="divide-y rounded-lg border" aria-busy={loading}>
            {data.items.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-start justify-between gap-3 p-4 text-sm ${r.isPublic ? "" : "bg-muted/40"}`}>
                <div className="min-w-0 flex-1 space-y-1">
                  <p>
                    <span className="font-semibold text-warning">{"★".repeat(r.rating)}</span>
                    <span className="text-muted-foreground">{"★".repeat(5 - r.rating)}</span>
                    {r.confirmedDeal && <span className="ms-2 rounded bg-emerald-100 px-1.5 text-xs font-semibold text-emerald-800">صفقة مؤكدة</span>}
                    {!r.isPublic && <span className="ms-2 text-xs font-semibold text-destructive">مخفي</span>}
                  </p>
                  {r.comment && <p className="whitespace-pre-line">{r.comment}</p>}
                  <p className="text-xs text-muted-foreground">
                    {r.user?.name ?? "—"} ← {" "}
                    {r.trader ? (
                      <Link href={`/dashboard/traders/${r.trader.id}`} className="hover:underline">
                        {r.trader.companyName}
                      </Link>
                    ) : "—"}{" "}
                    {r.trader && flag(r.trader.countryCode)}
                    {r.partOffer && (
                      <>
                        {" · "}
                        <Link href={`/dashboard/part-requests/${r.partOffer.request.id}`} className="hover:underline">
                          {r.partOffer.request.reference}
                        </Link>
                      </>
                    )}
                    {" · "}
                    <DateText value={r.createdAt} relative />
                  </p>
                </div>
                <Button size="sm" variant={r.isPublic ? "outline" : "secondary"} disabled={busy === r.id} onClick={() => void toggle(r)}>
                  {r.isPublic ? "إخفاء" : "إظهار"}
                </Button>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={limit} total={data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}
