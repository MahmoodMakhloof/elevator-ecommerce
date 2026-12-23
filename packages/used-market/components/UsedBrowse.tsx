"use client";

/**
 * USED-MARKET — the home of سوق المستعمل, with two equal paths on top:
 * «اشترِ مستعملًا» (browse/search for guests too: text, category, condition,
 * country, price range, sort; saved, «مطلوب», sellers contacted) and «بِع قطعتك»
 * (list a part, my listings at a glance with contacts, buyer requests).
 * `?side=sell` opens the sell side. Every used page is one click from here.
 * Same file in frontend-trader. Pages wrap it in <Suspense> (useSearchParams).
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usedApi, usedError, type GeoCountry } from "@/lib/used/api";
import { usedRoutes, useUsedSession } from "@/lib/used/adapter";
import type { Listing, ListingStatus, Page, UsedCondition } from "@/lib/used/types";
import { Search, SlidersHorizontal } from "lucide-react";
import { CONDITIONS, Chip, ListingCard, ListingSkeleton, Pager, UsedEmpty, UsedError, UsedHeader, UsedLinks, UsedSideSwitch, btn, input, useUsedCategories, useUsedCopy, type UsedSide } from "./kit";

export function UsedBrowse({ hero }: { hero?: ReactNode } = {}) {
  const c = useUsedCopy();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const side: UsedSide = params.get("side") === "sell" ? "sell" : "buy";
  const intro = c.L("معدات وقطع مستعملة وفائض مخزون من البائعين مباشرة. مونترا ليست طرفًا في البيع.", "Used equipment, parts and surplus stock straight from sellers. Montra is not a party to the sale.");
  const setSide = (s: UsedSide) => router.replace(s === "sell" ? `${pathname}?side=sell` : pathname, { scroll: false });
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-4 md:space-y-6 md:py-8">
      <div className={hero ? "grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,360px)]" : undefined}>
        <UsedHeader
          title={c.L("سوق المستعمل", "Used market")}
          subtitle={<span className="max-md:hidden">{intro}</span>}
        />
        {/* Optional visual beside the title (the storefront passes its motion scene). */}
        {hero}
      </div>
      <UsedSideSwitch value={side} onChange={setSide} />
      {side === "buy" ? <BuySide /> : <SellSide />}
      {/* Phones: under the listings, so they start on the first screen. */}
      <p className="text-[13px] text-muted-foreground md:hidden">{intro}</p>
    </div>
  );
}

/** «اشترِ مستعملًا»: the buyer's own pages, then search + filters over the live listings. */
function BuySide() {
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

  /** Phones: the filters open on demand (always in view from sm). */
  const [showFilters, setShowFilters] = useState(false);
  const filtersOn = [condition, countryCode, minPrice, maxPrice, sort !== "newest"].filter(Boolean).length;

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(null);
    setData(null);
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
  }, [query, categoryId, condition, countryCode, minPrice, maxPrice, sort, page, attempt]);

  const reset = () => setPage(1);
  const gated = (e: React.MouseEvent) => {
    if (!session.requireSignIn()) e.preventDefault();
  };

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
          reset();
        }}
      >
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <input className={`${input} ps-12`} type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={c.L("ابحث في سوق المستعمل", "Search the used market")} placeholder={c.L("ابحث: ماكينة، كنترول، باب…", "Search: machine, controller, door…")} />
        </div>
        <button type="submit" className={`${btn.outline} h-12 max-sm:hidden`}>
          {c.L("ابحث", "Search")}
        </button>
        <button
          type="button"
          className={`${btn.outline} h-12 px-4 sm:hidden ${filtersOn ? "border-action! bg-action-soft text-action-text" : ""}`}
          aria-expanded={showFilters}
          aria-controls="used-filters"
          aria-label={filtersOn ? c.L(`تصفية (${filtersOn})`, `Filters (${filtersOn})`) : c.L("تصفية", "Filters")}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal aria-hidden strokeWidth={1.75} />
          {filtersOn ? <span className="tabular-nums">{filtersOn}</span> : null}
        </button>
      </form>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
        <Chip active={!categoryId} onClick={() => { setCategoryId(""); reset(); }}>{c.L("كل الأقسام", "All categories")}</Chip>
        {cats.map((x) => (
          <Chip key={x.id} active={categoryId === x.id} onClick={() => { setCategoryId(categoryId === x.id ? "" : x.id); reset(); }}>
            {c.cat(x)}
          </Chip>
        ))}
      </div>

      <div id="used-filters" className={`grid grid-cols-2 gap-3 sm:grid-cols-5 ${showFilters ? "" : "max-sm:hidden"}`}>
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

      <UsedLinks
        links={[
          { href: usedRoutes.favorites, icon: "heart", title: c.L("المحفوظة", "Saved"), onClick: gated },
          { href: `${usedRoutes.wanted}?tab=mine`, icon: "megaphone", title: c.L("مطلوب", "Wanted"), hint: c.L("اطلب قطعة لا تجدها", "Ask for a part you cannot find"), onClick: gated },
          { href: usedRoutes.contacts, icon: "chats", title: c.L("البائعون", "Sellers"), hint: c.L("بائعون تواصلت معهم", "Sellers you contacted"), onClick: gated },
        ]}
      />

      {error ? <UsedError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {!data && !error ? <ListingSkeleton /> : null}
      {data && !data.items.length ? (
        <UsedEmpty
          title={c.L("لا توجد قطع مطابقة", "No matching parts")}
          body={c.L("أضف طلب «مطلوب» ليصل إلى البائعين المناسبين، أو جرّب تصفية أخرى.", "Post a «wanted» request to reach the right sellers, or try other filters.")}
          action={<Link href={usedRoutes.wantedNew} className={btn.primary} onClick={gated}>{c.L("أضف طلب «مطلوب»", "Post a «wanted» request")}</Link>}
        />
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {data?.items.map((l) => <ListingCard key={l.id} item={l} />)}
      </div>
      {data ? <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} /> : null}
    </div>
  );
}

const SELL_STATUSES: ListingStatus[] = ["ACTIVE", "PENDING_REVIEW", "RESERVED", "SOLD", "EXPIRED", "REJECTED"];

/** «بِع قطعتك»: «اعرض قطعتك», my listings at a glance (status counts, latest with contacts), buyer requests. */
function SellSide() {
  const c = useUsedCopy();
  const session = useUsedSession();
  const [data, setData] = useState<(Page<Listing> & { counts: Partial<Record<ListingStatus, number>> }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!session.signedIn) return;
    setError(null);
    usedApi
      .mine({ page: 1, limit: 4 })
      .then(setData)
      .catch((e) => setError(usedError(e, c.L("تعذّر التحميل", "Could not load"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.signedIn, attempt]);
  const gated = (e: React.MouseEvent) => {
    if (!session.requireSignIn()) e.preventDefault();
  };
  const create = (
    <Link href={usedRoutes.create} className={btn.primary} onClick={gated}>
      {c.L("اعرض قطعتك", "List your part")}
    </Link>
  );
  const total = data?.total ?? 0;
  return (
    <div className="space-y-4">
      <UsedLinks
        links={[
          { href: usedRoutes.mine, icon: "tags", title: total ? c.L(`إعلاناتي ${total}`, `My listings ${total}`) : c.L("إعلاناتي", "My listings"), onClick: gated },
          { href: `${usedRoutes.wanted}?tab=matching`, icon: "megaphone", title: c.L("طلبات المشترين", "Buyer requests"), hint: c.L("ردّ بقطعة تملكها", "Reply with a part you have"), onClick: gated },
        ]}
      />
      {error ? <UsedError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {session.signedIn && !data && !error ? <ListingSkeleton count={2} /> : null}
      {!session.signedIn || (data && !total) ? (
        <UsedEmpty
          title={c.L("اعرض قطعتك في دقيقة", "List your part in a minute")}
          body={c.L("صوّر القطعة وحدّد السعر، ويتواصل معك المشترون مباشرة.", "Take a photo, set the price, and buyers contact you directly.")}
          action={create}
        />
      ) : null}
      {data && total ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {SELL_STATUSES.filter((s) => data.counts[s]).map((s) => (
                <Link key={s} href={`${usedRoutes.mine}?status=${s}`} className="hit-44 inline-flex h-10 items-center rounded border-[1.5px] border-border-strong bg-card px-4 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {c.status(s)} <span dir="ltr" className="ms-1 tabular-nums">({data.counts[s]})</span>
                </Link>
              ))}
            </div>
            {create}
          </div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">{c.L("أحدث إعلاناتك", "Your latest listings")}</h2>
            <Link href={usedRoutes.mine} className={btn.link}>{c.L("كل إعلاناتي", "All my listings")}</Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {data.items.map((l) => (
              <ListingCard key={l.id} item={l} showStatus sellerView />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
