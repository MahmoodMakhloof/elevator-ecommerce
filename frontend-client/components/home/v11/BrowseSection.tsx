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
import { brandPath, categoryPath } from "@/lib/seo/site";
import type { Brand, Category, Item } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Band, SectionHead, TextLink, liftClass } from "./parts";

const CHIP =
  "focus-ring press inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-sm font-medium text-foreground hover:border-action hover:text-action-text";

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
  const tiles = categories.slice(0, 8);
  const showBrands = brands.length >= 4;

  return (
    <Band labelledBy="browse-title">
      <SectionHead id="browse-title" title={c.browse.title} />

      {tiles.length > 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="m-0 text-lg font-bold">{c.browse.categories}</h3>
            <TextLink href="/categories">{c.browse.allCategories}</TextLink>
          </div>
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
            {tiles.map((cat, i) => {
              const label = name(cat);
              const count = cat._count?.items ?? 0;
              return (
                // Phones show the top 6 (3 rows of 2); «كل الأقسام» above leads to the rest.
                <li key={cat.id} data-reveal style={{ ["--i" as string]: i }} className={cn(i >= 6 && "max-sm:hidden")}>
                  <Link
                    href={categoryPath(cat)}
                    className={cn("focus-ring flex h-full flex-col overflow-hidden rounded-lg bg-card shadow-1", liftClass)}
                  >
                    {cat.image ? (
                      <Img src={cat.image} alt={c.ar ? `قطع غيار مصاعد: ${label}` : `Elevator ${label}`} frameClassName="aspect-[4/3] w-full" />
                    ) : (
                      <span className="block aspect-[4/3] w-full">
                        <ProductImagePlaceholder className="bg-well" iconClassName="size-8" />
                      </span>
                    )}
                    <span className="flex flex-col gap-1 p-4">
                      <span className="line-clamp-1 text-[15px] font-semibold">{label}</span>
                      {count > 0 ? <span className="text-[13px] text-muted-foreground tabular-nums">{c.browse.items(count)}</span> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <h3 className="m-0 text-lg font-bold">{c.browse.popular}</h3>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {c.browse.searches.map(([label, q]) => (
            <li key={q}>
              <Link href={`/items?search=${encodeURIComponent(q)}`} className={CHIP}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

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
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {brands.map((b) => (
              <li key={b.id}>
                <Link href={brandPath(b)} className={CHIP}>
                  {name(b)}
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">{b.productCount.toLocaleString("en-US")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Band>
  );
}
