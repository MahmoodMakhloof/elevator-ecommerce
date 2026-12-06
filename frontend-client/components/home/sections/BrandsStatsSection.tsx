"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HomeStats } from "@/lib/home/home-data";
import { useI18n } from "@/lib/i18n";
import { brandPath } from "@/lib/seo/site";
import type { Brand } from "@/lib/types";
import { toArabicDigits } from "@/lib/utils";

/**
 * Trust by numbers and by names: the catalogue's real counts, then the
 * brands with the most products as chips (logo when the brand has one, its
 * name otherwise — most do not have a logo yet). Numbers that failed to load
 * are simply not shown; the brands row needs at least four brands.
 */
export function BrandsStatsSection({
  stats,
  brands,
  numbers: showNumbers = true,
}: {
  stats: HomeStats;
  brands: Brand[];
  /** false on the home: the counts now live in PowerNetworkSection (shown once). */
  numbers?: boolean;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const num = (n: number) => (locale === "ar" ? toArabicDigits(n) : n.toLocaleString("en-EG"));

  // "+" only where the count keeps growing; categories and governorates are exact.
  const numbers = [
    { value: stats.products, label: L("منتج في الكتالوج", "Products in the catalogue"), plus: true },
    { value: stats.categories, label: L("تصنيف رئيسي", "Main categories"), plus: false },
    { value: stats.brands, label: L("ماركة عالمية", "Global brands"), plus: true },
    { value: stats.governorates, label: L("محافظة نوصّلها", "Governorates we deliver to"), plus: false },
  ].filter((n): n is { value: number; label: string; plus: boolean } => showNumbers && typeof n.value === "number");

  const showBrands = brands.length >= 4;
  if (numbers.length === 0 && !showBrands) return null;

  return (
    <section aria-labelledby="brands-title" className="border-y border-border bg-surface py-9 md:py-14">
      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <h2 id="brands-title" className="sr-only">
          {L("أرقامنا وماركاتنا", "Our numbers and brands")}
        </h2>

        {numbers.length > 0 && (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
            {numbers.map((n) => (
              <div
                key={n.label}
                className="rounded-xl border border-border bg-card px-4 py-5 text-center shadow-xs sm:py-6"
              >
                <dd className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  {num(n.value)}
                  {n.plus && <span className="text-electric">+</span>}
                </dd>
                <dt className="mt-1 text-xs text-muted-foreground sm:text-sm">{n.label}</dt>
              </div>
            ))}
          </dl>
        )}

        {showBrands && (
          <div className={numbers.length > 0 ? "mt-6 md:mt-14" : ""}>
            <p className="mb-4 text-center text-sm font-semibold text-muted-foreground">
              {L("ماركات نورّدها", "Brands we supply")}
            </p>
            <ul className="flex flex-wrap justify-center gap-2 sm:gap-3">
              {brands.map((brand) => (
                <li key={brand.id}>
                  <Link
                    href={brandPath(brand)}
                    className="flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-electric/60 hover:text-electric"
                  >
                    {brand.logo ? (
                      <Image
                        src={brand.logo}
                        alt={brand.name}
                        width={80}
                        height={24}
                        className="h-6 w-auto max-w-20 object-contain"
                      />
                    ) : (
                      <span>{brand.name}</span>
                    )}
                    <span className="text-xs font-normal text-muted-foreground">{num(brand.productCount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="pt-8 text-center">
              <Button size="lg" variant="outline" asChild>
                <Link href="/brands">
                  {L("كل الماركات", "All brands")}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
