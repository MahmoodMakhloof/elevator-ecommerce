"use client";

/**
 * «تسوّق قطع غيار المصاعد»: the real catalogue, once. The categories (server
 * data, so tiles and names are in the first HTML for crawlers), the searches
 * customers type most, the featured products and the brands with the most
 * products. Every part links to its indexable page. A block with no data is
 * left out (never a fake tile). When the server could not reach the API (the
 * ISR render keeps that for up to five minutes) the categories are fetched
 * once in the browser, as the old home did.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { ProductGrid } from "@/components/product/ProductGrid";
import { Img } from "@/components/v2/Img";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { useHomeCopy } from "@/lib/i18n/home";
import { shelfPicture } from "@/lib/media/shelf-picture";
import { brandPath, categoryPath } from "@/lib/seo/site";
import type { Brand, Category, Item } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Band, SectionHead, TextLink, liftClass } from "./parts";

// The «popular searches» chips moved to the hero strip («الأكثر طلبًا»).

export function BrowseSection({ categories: initial, featuredItems, brands }: { categories: Category[]; featuredItems: Item[]; brands: Brand[] }) {
  const c = useHomeCopy();
  const [categories, setCategories] = useState<Category[]>(initial);
  useEffect(() => {
    if (initial.length) return;
    let alive = true;
    apiClient
      .getCategories()
      .then((list) => alive && Array.isArray(list) && setCategories(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [initial.length]);
  const name = (x: { name: string; nameAr?: string | null }) => (c.ar ? x.nameAr || x.name : x.name);
  // The lift's places: two rows of three on a phone, all of them in one row on a wide screen.
  const tiles = categories.slice(0, 7);
  const showBrands = brands.length >= 4;

  return (
    // Continues the services' ground, right under them: the catalogue is the second thing on the page.
    <Band labelledBy="browse-title" className="bg-background" inner="gap-6 pb-10 pt-8 lg:gap-8 lg:pb-12 lg:pt-12">
      <SectionHead id="browse-title" title={c.browse.title} lead={c.browse.lead} link={{ href: "/categories", label: c.browse.allCategories }} compact />

      {/* «كتالوج مونترا» (design canvas): the categories as light tiles, each
          its picture in a white frame and its name; three per row on phones,
          one row on desktop. */}
      {tiles.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:gap-3 lg:grid-cols-7 lg:gap-4 max-lg:[&>*:nth-child(n+7)]:hidden">
          {tiles.map((cat, i) => {
            const label = name(cat);
            const picture = shelfPicture(cat.image);
            return (
              <li key={cat.id} data-reveal style={{ ["--i" as string]: i }}>
                <Link
                  href={categoryPath(cat)}
                  className={cn("focus-ring flex h-full flex-col items-center gap-2 rounded-lg bg-card px-1 py-3 text-center shadow-1 lg:gap-3 lg:px-2 lg:py-5", liftClass)}
                >
                  <span className={cn("block size-20 overflow-hidden rounded-md lg:size-28", picture ? "bg-photo" : "bg-card")}>
                    {picture ? (
                      <Img src={picture} alt={c.ar ? `قطع غيار مصاعد: ${label}` : `Elevator ${label}`} frameClassName="size-full bg-photo" />
                    ) : (
                      <ProductImagePlaceholder className="bg-card" iconClassName="size-6" />
                    )}
                  </span>
                  <span className="line-clamp-2 text-[13px] font-semibold leading-snug lg:text-sm">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {featuredItems.length > 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="m-0 text-lg font-bold">{c.browse.products}</h3>
            <TextLink href="/items">{c.browse.allProducts}</TextLink>
          </div>
          <ProductGrid items={featuredItems.slice(0, 8)} columns="dense" />
        </div>
      ) : null}

      {showBrands ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="m-0 text-lg font-bold">{c.browse.brands}</h3>
            <TextLink href="/brands">{c.browse.allBrands}</TextLink>
          </div>
          {/* Each brand by its logo (its own, else the bundled one; initials when
              neither), the logo beside the name everywhere (owner 2026-12-21).
              Phones: one swipe row; desktop: one row of six. */}
          <ul className="-mx-5 m-0 flex list-none gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0 lg:pb-0 lg:[&>*:nth-child(n+7)]:hidden">
            {brands.map((b) => (
              <li key={b.id} className="shrink-0 lg:w-auto">
                <Link href={brandPath(b)} className={cn("focus-ring flex h-full items-center gap-2 rounded-lg bg-card py-2 pe-4 ps-2 shadow-1 lg:gap-3 lg:p-3", liftClass)}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-card lg:size-12">
                    {b.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- small logos from the API host or this site, already sized
                      <img src={b.logo} alt="" loading="lazy" className="max-h-8 w-auto max-w-full object-contain lg:max-h-10" />
                    ) : (
                      <span aria-hidden className="text-sm font-bold text-muted-foreground">{b.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="whitespace-nowrap text-[13px] font-semibold lg:line-clamp-1 lg:whitespace-normal lg:text-sm">{name(b)}</span>
                    <span className="hidden text-xs text-muted-foreground tabular-nums lg:block">{c.browse.items(b.productCount)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Band>
  );
}
