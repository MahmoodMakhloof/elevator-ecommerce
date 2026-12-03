"use client";

/** USED-MARKET — browse/search (guests too): text, category, condition, country, price range, sort. Same file in frontend-trader. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usedApi, usedError, type GeoCountry } from "@/lib/used/api";
import { usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Listing, Page, UsedCondition } from "@/lib/used/types";
import { CONDITIONS, Chip, ListingCard, Pager, btn, input, useUsedCategories, useUsedCopy } from "./kit";

export function UsedBrowse() {
  const c = useUsedCopy();
  const session = useUsedSession();
  const [countries, setCountries] = useState<GeoCountry[]>([]);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const cats = useUsedCategories();
  const [condition, setCondition] = useState<UsedCondition | "">("");
  const [countryCode, setCountryCode] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<"newest" | "priceAsc" | "priceDesc">("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Listing> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    usedApi.countries().then(setCountries).catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    setError(null);
    usedApi
      .browse({
        q: query || undefined,
        categoryId: categoryId || undefined,
        condition: condition || undefined,
        countryCode: countryCode || undefined,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        sort,
        page,
        limit: 20,
      })
      .then((r) => alive && setData(r))
      .catch((err) => alive && setError(usedError(err, c.L("تعذّر التحميل", "Could not load"))));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, categoryId, condition, countryCode, minPrice, maxPrice, sort, page]);

  const reset = () => setPage(1);

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{c.L("سوق المستعمل", "Used market")}</h1>
          <p className="text-sm text-gray-600">
            {c.L("معدات وقطع مستعملة وفائض مخزون من البائعين مباشرة. مونترا ليست طرفًا في البيع.", "Used equipment, parts and surplus stock straight from sellers. Montra is not a party to the sale.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={usedRoutes.create} className={btn.primary} onClick={(e) => !session.requireSignIn() && e.preventDefault()}>
            + {c.L("بيع شيء", "Sell something")}
          </Link>
          <Link href={usedRoutes.wanted} className={btn.outline}>{c.L("مطلوب", "Wanted")}</Link>
          {session.signedIn ? (
            <>
              <Link href={usedRoutes.mine} className={btn.outline}>{c.L("إعلاناتي", "My listings")}</Link>
              <Link href={usedRoutes.favorites} className={btn.outline}>{c.L("المحفوظة", "Saved")}</Link>
              <Link href={usedRoutes.contacts} className={btn.outline}>{c.L("تواصلت معهم", "Contacted")}</Link>
            </>
          ) : null}
        </div>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
          reset();
        }}
      >
        <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={c.L("ابحث: ماكينة، كنترول، باب…", "Search: machine, controller, door…")} />
        <button type="submit" className={btn.primary}>{c.L("بحث", "Search")}</button>
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip active={!categoryId} onClick={() => { setCategoryId(""); reset(); }}>{c.L("كل الأقسام", "All categories")}</Chip>
        {cats.map((x) => (
          <Chip key={x.id} active={categoryId === x.id} onClick={() => { setCategoryId(categoryId === x.id ? "" : x.id); reset(); }}>
            {c.cat(x)}
          </Chip>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-5">
        <select className={input} value={condition} onChange={(e) => { setCondition(e.target.value as UsedCondition | ""); reset(); }} aria-label={c.L("الحالة", "Condition")}>
          <option value="">{c.L("كل الحالات", "Any condition")}</option>
          {CONDITIONS.map((x) => (
            <option key={x} value={x}>{c.condition(x)}</option>
          ))}
        </select>
        <select className={input} value={countryCode} onChange={(e) => { setCountryCode(e.target.value); reset(); }} aria-label={c.L("الدولة", "Country")}>
          <option value="">{c.L("كل الدول", "All countries")}</option>
          {countries.map((x) => (
            <option key={x.code} value={x.code}>{c.ar ? x.nameAr : x.nameEn}</option>
          ))}
        </select>
        <input className={input} dir="ltr" inputMode="decimal" value={minPrice} onChange={(e) => { setMinPrice(e.target.value.replace(/[^\d.]/g, "")); reset(); }} placeholder={c.L("أقل سعر", "Min price")} />
        <input className={input} dir="ltr" inputMode="decimal" value={maxPrice} onChange={(e) => { setMaxPrice(e.target.value.replace(/[^\d.]/g, "")); reset(); }} placeholder={c.L("أعلى سعر", "Max price")} />
        <select className={input} value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); reset(); }} aria-label={c.L("الترتيب", "Sort")}>
          <option value="newest">{c.L("الأحدث", "Newest")}</option>
          <option value="priceAsc">{c.L("الأقل سعرًا", "Lowest price")}</option>
          <option value="priceDesc">{c.L("الأعلى سعرًا", "Highest price")}</option>
        </select>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!data && !error ? <p className="text-sm text-gray-500">…</p> : null}
      {data && !data.items.length ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-gray-600">
          <p className="font-semibold">{c.L("لا توجد إعلانات مطابقة", "No matching listings")}</p>
          <p className="text-sm">{c.L("جرّب تصفية أخرى، أو أضف إعلان «مطلوب» ليصل إلى البائعين.", "Try other filters, or post a «wanted» ad to reach sellers.")}</p>
          <Link href={usedRoutes.wantedNew} className={`${btn.outline} mt-3`}>{c.L("أضف «مطلوب»", "Post a wanted ad")}</Link>
        </div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {data?.items.map((l) => <ListingCard key={l.id} item={l} />)}
      </div>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
    </div>
  );
}
