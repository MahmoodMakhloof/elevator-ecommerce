"use client";

/**
 * OWNER: agent "PROVIDERS". Public directory (GET /providers): verified
 * technicians and companies, filtered by country/region, service, brand,
 * rating and kind; ranked by the server. Phones are never shown here.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { Country, Region } from "@/lib/market/types";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type Paged, type ProKind, type ProviderCard } from "./_lib/api";
import { CategoryOptions, ProviderCardView, useCategories } from "./_ui/bits";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { RowsSkeleton } from "@/components/ui/list-page-skeleton";

export function DirectoryClient() {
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
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<ProviderCard> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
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

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="text-2xl font-bold">{L("الفنيون والشركات", "Technicians and companies")}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {L("فنيون وشركات تركيب وصيانة موثّقون من مونترا. تواصل مباشرة أو اطلب عروضًا من عدة فنيين.", "Installation and maintenance technicians and companies verified by Montra. Contact one directly or get offers from several.")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="electric">
              <Link href="/technicians/request">
                <Wrench />
                {L("اطلب فني", "Request a technician")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/technicians/jobs">{L("طلباتي", "My requests")}</Link>
            </Button>
          </div>
        </div>
        {/* The «اطلب فني» flow in motion: urgent pulse → nearby verified technicians → visit-fee offers → on the way. */}
        <FeatureScene scene="techs" className="max-md:hidden" />
      </div>

      <Card className="mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <select className="h-10 rounded border bg-card px-3 text-sm" value={countryCode} onChange={(e) => { setCountryCode(e.target.value); setPage(1); }} aria-label={L("الدولة", "Country")}>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>{name(c)}</option>
          ))}
        </select>
        <select className="h-10 rounded border bg-card px-3 text-sm" value={regionId} onChange={(e) => { setRegionId(e.target.value); setPage(1); }} aria-label={L("المنطقة", "Region")}>
          <option value="">{L("كل المناطق", "All regions")}</option>
          {regions.map((r) => (
            <option key={r.id} value={r.id}>{name(r)}</option>
          ))}
        </select>
        <select className="h-10 rounded border bg-card px-3 text-sm" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} aria-label={L("الخدمة", "Service")}>
          <option value="">{L("كل الخدمات", "All services")}</option>
          <CategoryOptions list={categories} />
        </select>
        <Input value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }} placeholder={L("ماركة المصعد (Otis، Kone…)", "Elevator brand (Otis, Kone…)")} />
        <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={L("ابحث بالاسم", "Search by name")} />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={minRating} onChange={(e) => { setMinRating(e.target.checked); setPage(1); }} />
            {L("تقييم 4 فأعلى", "Rated 4+")}
          </label>
          <select className="h-9 rounded border bg-card px-2" value={kind} onChange={(e) => { setKind(e.target.value as ProKind | ""); setPage(1); }} aria-label={L("النوع", "Type")}>
            <option value="">{L("فنيون وشركات", "Technicians and companies")}</option>
            <option value="TECHNICIAN">{L("فنيون", "Technicians")}</option>
            <option value="COMPANY">{L("شركات", "Companies")}</option>
          </select>
        </div>
      </Card>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {loading && !data && <RowsSkeleton />}
      {data?.items.length === 0 && !loading && (
        <Card className="p-8 text-center">
          <p className="mb-4 text-muted-foreground">{L("لا يوجد مقدّمو خدمة مطابقون بعد.", "No matching providers yet.")}</p>
          <Button asChild variant="electric">
            <Link href="/technicians/request">{L("اطلب فني وسنرسل طلبك للمتاحين", "Request a technician and we will send it to those available")}</Link>
          </Button>
        </Card>
      )}
      <div className={`grid gap-3 sm:grid-cols-2 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {data?.items.map((p) => <ProviderCardView key={p.id} p={p} />)}
      </div>
      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{L("السابق", "Previous")}</Button>
          <span className="text-sm text-muted-foreground">{page} / {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>{L("التالي", "Next")}</Button>
        </div>
      )}
    </div>
  );
}
