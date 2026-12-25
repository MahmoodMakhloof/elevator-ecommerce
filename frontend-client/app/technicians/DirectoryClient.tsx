"use client";

/**
 * OWNER: agent "PROVIDERS". Public directory (GET /providers): verified
 * technicians and companies, filtered by country/region, service, brand,
 * rating and kind; ranked by the server. Phones are never shown here.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Filter, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, StateView } from "@/components/v2/StateView";
import { RowsSkeleton } from "./_ui/list";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { Country, Region } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Paged, type ProKind, type ProviderCard } from "./_lib/api";
import { CategoryOptions, ProviderCardView, useCategories } from "./_ui/bits";
import { FeatureScene } from "@/components/motion/FeatureScene";

/** `initial`: the first page read on the server (Egypt, no filters), so the HTML lists providers. */
export function DirectoryClient({ initial = null }: { initial?: Paged<ProviderCard> | null } = {}) {
  const { L, name } = useMarket();
  const [countries, setCountries] = useState<Country[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [countryCode, setCountryCode] = useState("EG");
  const [regionId, setRegionId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [kind, setKind] = useState<ProKind | "">("");
  const [brand, setBrand] = useState("");
  const [search, setSearch] = useState("");
  const [minRating, setMinRating] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<ProviderCard> | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const categories = useCategories(countryCode);

  useEffect(() => {
    apiClient.getCountries().then(setCountries).catch(() => undefined);
    apiClient
      .detectCountry()
      .then((g) => g?.suggested && setCountryCode(g.suggested))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    setRegionId("");
    apiClient.getRegions(countryCode).then(setRegions).catch(() => setRegions([]));
  }, [countryCode]);

  // The server already read the first, unfiltered page: keep it on screen until a filter changes.
  const serverPage = useRef(!!initial);
  useEffect(() => {
    if (serverPage.current) {
      serverPage.current = false;
      return;
    }
    let off = false;
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      servicesApi
        .directory({ countryCode, regionId: regionId || undefined, categoryId: categoryId || undefined, kind: kind || undefined, brand: brand.trim() || undefined, search: search.trim() || undefined, minRating: minRating ? 4 : undefined, page, limit: 20 })
        .then((r) => !off && setData(r))
        .catch((err) => !off && setError(apiError(err, L("تعذّر تحميل الدليل", "Could not load the directory"))))
        .finally(() => !off && setLoading(false));
    }, 300);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [countryCode, regionId, categoryId, kind, brand, search, minRating, page, L]);

  const sel = "focus-ring h-11 rounded-md border border-border-strong bg-card px-3 text-sm";
  // One country enabled: the select is noise (W-29).
  const countrySelect =
    countries.length > 1 ? (
      <select className={sel} value={countryCode} onChange={(e) => { setCountryCode(e.target.value); setPage(1); }} aria-label={L("الدولة", "Country")}>
        {countries.map((c) => (
          <option key={c.code} value={c.code}>{name(c)}</option>
        ))}
      </select>
    ) : null;
  const regionSelect = (
    <select className={sel} value={regionId} onChange={(e) => { setRegionId(e.target.value); setPage(1); }} aria-label={L("المنطقة", "Region")}>
      <option value="">{L("كل المناطق", "All regions")}</option>
      {regions.map((r) => (
        <option key={r.id} value={r.id}>{name(r)}</option>
      ))}
    </select>
  );
  const serviceSelect = (
    <select className={sel} value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} aria-label={L("الخدمة", "Service")}>
      <option value="">{L("كل الخدمات", "All services")}</option>
      <CategoryOptions list={categories} />
    </select>
  );
  const brandInput = <Input className="h-11" value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }} placeholder={L("ماركة المصعد (Otis، Kone…)", "Elevator brand (Otis, Kone…)")} aria-label={L("ماركة المصعد", "Elevator brand")} />;
  const searchInput = <Input className="h-11" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={L("ابحث بالاسم", "Search by name")} aria-label={L("ابحث بالاسم", "Search by name")} />;
  const ratingCheck = (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-[hsl(var(--action))]" checked={minRating} onChange={(e) => { setMinRating(e.target.checked); setPage(1); }} />
      {L("تقييم 4 فأعلى", "Rated 4+")}
    </label>
  );
  const kindSelect = (
    <select className={sel} value={kind} onChange={(e) => { setKind(e.target.value as ProKind | ""); setPage(1); }} aria-label={L("النوع", "Type")}>
      <option value="">{L("فنيون وشركات", "Technicians and companies")}</option>
      <option value="TECHNICIAN">{L("فنيون", "Technicians")}</option>
      <option value="COMPANY">{L("شركات", "Companies")}</option>
    </select>
  );
  const filterCount = [regionId, categoryId, kind, brand.trim(), minRating].filter(Boolean).length;

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="m-0 text-2xl font-bold leading-[1.35]">{L("شركات المصاعد والفنيون", "Technicians and companies")}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {L("فنيون وشركات تركيب وصيانة موثّقون من مونترا. تواصل مباشرة أو اطلب عروضًا من عدة فنيين.", "Installation and maintenance technicians and companies verified by Montra. Contact one directly or get offers from several.")}
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/technicians/request" className="focus-ring press flex h-12 items-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
              <Wrench aria-hidden className="size-5" strokeWidth={1.75} />
              {L("اطلب فنيًّا أو شركة", "Request a technician or company")}
            </Link>
            <Link href="/technicians/jobs" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">
              {L("طلباتي", "My requests")}
            </Link>
          </div>
        </div>
        {/* The «اطلب فني» flow in motion: urgent pulse → nearby verified technicians → visit-fee offers → on the way. */}
        <FeatureScene scene="techs" className="max-md:hidden" />
      </div>

      {/* Phones: one search field + «التصفية (n)» (a bottom sheet, as on the items catalog). md+: the full grid. */}
      <div className="mb-4 flex items-center gap-2 md:hidden">
        <div className="min-w-0 flex-1">{searchInput}</div>
        <Button variant="outline" className="h-11 shrink-0 gap-2" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
          <Filter className="h-4 w-4" aria-hidden />
          {L(`التصفية${filterCount > 0 ? ` (${filterCount})` : ""}`, `Filters${filterCount > 0 ? ` (${filterCount})` : ""}`)}
        </Button>
      </div>

      <section className="mb-6 hidden gap-3 rounded-lg bg-card p-4 shadow-1 md:grid md:grid-cols-2 lg:grid-cols-3">
        {countrySelect}
        {regionSelect}
        {serviceSelect}
        {brandInput}
        {searchInput}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {ratingCheck}
          {kindSelect}
        </div>
      </section>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="bottom-0 left-0 top-auto flex max-h-[88dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-b-none rounded-t-xl p-0 data-[state=closed]:slide-out-to-bottom data-[state=closed]:slide-out-to-left-0 data-[state=open]:slide-in-from-bottom data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 md:hidden">
          <div className="border-b border-border px-5 py-4 pe-12">
            <DialogTitle className="text-base font-semibold">{L("التصفية", "Filters")}</DialogTitle>
            <DialogDescription className="sr-only">{L("اختر المنطقة والخدمة والماركة والتقييم والنوع", "Pick region, service, brand, rating and type")}</DialogDescription>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
            {countrySelect}
            {regionSelect}
            {serviceSelect}
            {brandInput}
            {kindSelect}
            {ratingCheck}
          </div>
          <div className="border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button className="h-11 w-full" onClick={() => setFiltersOpen(false)}>
              {data ? L(`عرض النتائج (${data.total})`, `Show results (${data.total})`) : L("عرض النتائج", "Show results")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {error && !data && <ErrorState message={error} />}
      {loading && !data && !error && <RowsSkeleton rows={4} height="h-[104px]" />}
      {data?.items.length === 0 && !loading && (
        <StateView
          icon={<Wrench strokeWidth={1.75} />}
          title={L("لا يوجد مقدّمو خدمة مطابقون بعد", "No matching providers yet")}
          body={L("أرسل طلبك وسنوصله إلى المتاحين في منطقتك.", "Send your request and we will pass it to those available in your area.")}
          className="rounded-lg bg-card shadow-1"
        />
      )}
      <div className={`grid gap-3 sm:grid-cols-2 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {data?.items.map((p) => <ProviderCardView key={p.id} p={p} />)}
      </div>
      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <button type="button" className="focus-ring press flex h-11 items-center rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold disabled:opacity-50" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{L("السابق", "Previous")}</button>
          <span dir="ltr" className="text-sm tabular text-muted-foreground">{page} / {pages}</span>
          <button type="button" className="focus-ring press flex h-11 items-center rounded-md border-[1.5px] border-border-strong bg-card px-4 text-sm font-semibold disabled:opacity-50" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{L("التالي", "Next")}</button>
        </div>
      )}
    </div>
  );
}
