"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { arProducts } from "@/lib/i18n/plural";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Img } from "@/components/v2/Img";
import type { Category } from "@/lib/types";
import { shelfPicture } from "@/lib/media/shelf-picture";
import { categoryPath } from "@/lib/seo/site";
import { SHELF_GRID } from "./shelf-grid";
import { ShelfTile } from "./ShelfTile";

/**
 * The catalogue as the lift itself: its places, and under each one its parts. The categories are resolved on the
 * server and passed as `initialCategories`, so the crawled HTML already lists them; this component only adds the
 * retry when the server could not reach the API.
 */
export function CategoriesClient({ initialCategories }: { initialCategories: Category[] }) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const loadCategories = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load categories:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const name = (c: Category) => (ar ? c.nameAr || c.name : c.name);

  return (
    <PageContainer>
      <PageHeader
        title={ar ? "أقسام قطع غيار المصاعد" : "Elevator spare parts categories"}
        description={
          ar
            ? "مرتبة كما هي في المصعد: اختر المكان، ثم القطعة."
            : "Laid out as the lift itself: pick the place, then the part."
        }
        actions={
          <Button variant="outline" asChild className="gap-1.5">
            <Link href="/items">
              {ar ? "كل المنتجات" : "All products"}
              <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
            </Link>
          </Button>
        }
      />

      {loading ? (
        <div className={SHELF_GRID} aria-busy>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="skeleton aspect-[3/4] rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          className="mx-auto max-w-md"
          title={ar ? "تعذر تحميل الأقسام" : "Couldn't load categories"}
          description={ar ? "يرجى المحاولة مرة أخرى." : "Please try again."}
          onRetry={loadCategories}
        />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title={ar ? "لا توجد أقسام بعد" : "No categories yet"}
          description={ar ? "تحقق مرة أخرى قريبًا." : "Check back soon."}
          action={
            <Button variant="outline" onClick={loadCategories}>
              {ar ? "إعادة المحاولة" : "Try again"}
            </Button>
          }
        />
      ) : (
        <>
          <nav aria-label={ar ? "أماكن المصعد" : "Places of the lift"} className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <ul className="m-0 flex list-none gap-2 p-0 lg:grid lg:grid-cols-7 lg:gap-3">
              {categories.map((c) => {
                const picture = shelfPicture(c.image);
                return (
                  <li key={c.id} className="w-28 shrink-0 lg:w-auto">
                    <a href={`#${c.slug}`} className="focus-ring flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card text-center transition-shadow hover:shadow-2">
                      {picture ? <Img src={picture} frameClassName="aspect-square w-full bg-photo" className="object-contain p-1" /> : null}
                      <span className="line-clamp-2 px-2 py-2 text-[13px] font-semibold leading-snug sm:text-sm">{name(c)}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-8 space-y-10">
            {categories.map((c) => {
              const count = c._count?.items ?? 0;
              return (
                <section key={c.id} id={c.slug} aria-labelledby={`${c.slug}-title`} className="scroll-mt-[calc(var(--header-h)+1rem)]">
                  <div className="mb-3 flex items-baseline justify-between gap-4">
                    <h2 id={`${c.slug}-title`} className="text-xl font-bold md:text-2xl">
                      <Link href={categoryPath(c)} className="focus-ring rounded-sm hover:text-primary">
                        {name(c)}
                      </Link>
                      {count > 0 ? <span className="ms-2 text-sm font-normal text-muted-foreground tabular-nums">{ar ? arProducts(count) : `${count} products`}</span> : null}
                    </h2>
                    <Link href={categoryPath(c)} className="focus-ring shrink-0 rounded-sm text-sm font-semibold text-primary hover:underline">
                      {ar ? "عرض الكل" : "View all"}
                    </Link>
                  </div>
                  {c.children?.length ? (
                    <ul className={SHELF_GRID}>
                      {c.children.map((child) => (
                        <li key={child.id}>
                          <ShelfTile shelf={child} ar={ar} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              );
            })}
          </div>
        </>
      )}
    </PageContainer>
  );
}
